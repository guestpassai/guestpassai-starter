import * as z from "zod/v4";
import { json, readApi } from "@/lib/api";
import { localSource } from "@/lib/read";
import { addDays } from "@/lib/time";

const Query = z.object({ from: z.iso.date().optional(), to: z.iso.date().optional(), rental: z.string().optional() });

export const GET = (req: Request) => readApi(req, async () => {
  const q = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return json({ error: "from and to are dates like 2027-01-08." }, 400);
  const from = q.data.from ?? new Date().toISOString().slice(0, 10);
  const to = q.data.to ?? addDays(from, 30);
  return json(await localSource.stays({ from, to, rental: q.data.rental }));
});
