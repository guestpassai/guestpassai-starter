/**
 * Signatures on webhooks, both ways:
 *   x-guestpass-signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">
 * Refused after five minutes.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SIGNATURE_HEADER = "x-guestpass-signature";

export function safeEqual(a: string, b: string): boolean {
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(a), h(b));
}

const mac = (body: string, secret: string, t: number) => createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");

export const sign = (body: string, secret: string, now = Date.now()) => {
  const t = Math.floor(now / 1000);
  return `t=${t},v1=${mac(body, secret, t)}`;
};

export function verify(body: string, secret: string, header: string | null, now = Date.now()): boolean {
  const m = header?.match(/^t=(\d{1,12}),v1=([0-9a-f]{64})$/);
  if (!m || Math.abs(now / 1000 - Number(m[1])) > 300) return false;
  return safeEqual(m[2], mac(body, secret, Number(m[1])));
}

/** `Authorization: Bearer <secret>`. Never passes when the secret is not set. */
export function bearer(headers: Headers, secret: string | undefined): boolean {
  const h = headers.get("authorization");
  return !!secret && !!h && safeEqual(h, `Bearer ${secret}`);
}
