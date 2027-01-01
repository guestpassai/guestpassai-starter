/** Sends stay events to any web address, signed when the rental file gives a secret. */
import { sign, SIGNATURE_HEADER } from "../lib/signature.ts";
import { PluginError, type EventPlugin } from "./types.ts";

export async function post(url: string, body: string, headers: Record<string, string> = {}): Promise<void> {
  const res = await fetch(url, {
    method: "POST", body, redirect: "error", signal: AbortSignal.timeout(10_000),
    headers: { "Content-Type": "application/json", ...headers },
  }).catch(() => null);
  if (!res) throw new PluginError("No answer.");
  if (!res.ok) throw new PluginError(`It answered with error ${res.status}.`);
}

export const webhook: EventPlugin = {
  async send(target, event) {
    const body = JSON.stringify(event);
    await post(target.url, body, target.secret ? { [SIGNATURE_HEADER]: sign(body, target.secret) } : {});
  },
};
