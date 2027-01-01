/** Reads another Guest Pass over its /api/v1: a deployed starter or the builder kit. */
import * as z from "zod/v4";
import type { Source } from "../lib/read.ts";
import { GuideResponse, RentalsResponse, SignalsResponse, StaysResponse } from "../lib/schema.ts";

export function remoteSource(base: string, token: string, fetchFn: typeof fetch = fetch): Source {
  const url = new URL(base);
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error("GUESTPASS_URL must start with https://, or the token would travel in the open.");
  }
  async function get<T extends z.ZodType>(path: string, shape: T): Promise<z.infer<T> | null> {
    const res = await fetchFn(new URL(`/api/v1/${path}`, url), {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(20_000),
    }).catch(() => { throw new Error(`Guest Pass at ${url.host} did not answer. Check GUESTPASS_URL and that it is running.`); });
    if (res.status === 404) return null;
    if (res.status === 401) throw new Error("Guest Pass turned down the token. GUESTPASS_TOKEN must match GUESTPASS_API_TOKEN on the server.");
    if (!res.ok) throw new Error(`Guest Pass answered with error ${res.status}.`);
    const parsed = shape.safeParse(await res.json().catch(() => null));
    if (!parsed.success) throw new Error("Guest Pass sent an answer this version does not understand. Update one of the two.");
    return parsed.data;
  }
  return {
    rentals: async () => (await get("rentals", RentalsResponse))?.rentals ?? [],
    async stays(q) {
      const r = await get(`stays?${new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => !!e[1]))}`, StaysResponse);
      return { stays: r?.stays ?? [], problems: r?.problems ?? [] };
    },
    guide: async (id) => (await get(`rentals/${encodeURIComponent(id)}/guide`, GuideResponse))?.guide ?? null,
    signals: async (id, limit) => (await get(`rentals/${encodeURIComponent(id)}/signals?limit=${limit}`, SignalsResponse))?.signals ?? null,
  };
}
