/** Sensors post here. docs/plugins.md has the format and a Home Assistant recipe. */
import { answer, json } from "@/lib/api";
import { findRental } from "@/lib/rentals";
import { SignalInputSchema } from "@/lib/schema";
import { bearer, SIGNATURE_HEADER, verify } from "@/lib/signature";
import { store } from "@/lib/store";

const MAX = 32_000;

export const POST = (req: Request, { params }: { params: Promise<{ rental: string }> }) => answer(async () => {
  const secret = process.env.GUESTPASS_SIGNAL_SECRET;
  if (Number(req.headers.get("content-length") ?? 0) > MAX) return json({ error: "Too big." }, 413);
  const body = await req.text();
  if (body.length > MAX) return json({ error: "Too big." }, 413);
  // A signature, or for senders that can't make one (Home Assistant), the secret itself.
  if (!secret || !(bearer(req.headers, secret) || verify(body, secret, req.headers.get(SIGNATURE_HEADER)))) return json({ error: "The signature or token is wrong." }, 401);
  const rental = findRental((await params).rental);
  if (!rental) return json({ error: "No rental with that id." }, 404);
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return json({ error: "The body is not JSON." }, 400);
  }
  const parsed = SignalInputSchema.safeParse(raw);
  if (!parsed.success) return json({ error: parsed.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ") }, 400);
  const added = await store().addSignal(rental.id, parsed.data);
  return json({ ok: true, repeat: !added }, added ? 201 : 200);
});
