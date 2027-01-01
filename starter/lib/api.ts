import { SetupError } from "./rentals.ts";
import { bearer } from "./signature.ts";
import { StoreError } from "./store.ts";

export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Turns setup mistakes into words, and anything else into a plain 500 with the details only in the log. */
export async function answer(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof SetupError || e instanceof StoreError ? e.message : "Something went wrong." }, e instanceof StoreError ? 503 : 500);
  }
}

/** The read-only API. GET, a token, and no secrets in the answer. */
export const readApi = (req: Request, fn: () => Promise<Response>) =>
  bearer(req.headers, process.env.GUESTPASS_API_TOKEN) ? answer(fn) : Promise.resolve(json({ error: "Send Authorization: Bearer with your GUESTPASS_API_TOKEN." }, 401));
