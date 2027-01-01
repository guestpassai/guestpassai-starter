/**
 * The only two things the starter remembers: what sensors sent, and which
 * stay events already went out. A file in data/ by default; Supabase when
 * SUPABASE_URL and SUPABASE_SECRET_KEY are set (Vercel has no disk to write).
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { root } from "./rentals.ts";
import type { Signal, SignalInput } from "./schema.ts";

export interface Store {
  /** False when this id was already saved. */
  addSignal(rental: string, signal: SignalInput): Promise<boolean>;
  /** Newest first. */
  signals(rental: string, limit: number): Promise<Signal[]>;
  /** False when someone already claimed it. */
  claimEvent(id: string): Promise<boolean>;
  /** Gives a claim back after a failed send, so the next tick tries again. */
  releaseEvent(id: string): Promise<void>;
}

export class StoreError extends Error {}

const KEEP = 1000;
type Saved = { signals: Record<string, SignalInput[]>; sent: string[] };
const view = (s: SignalInput): Signal => ({ id: s.id, kind: s.kind, at: new Date(s.at).toISOString(), device: s.device, value: s.value ?? null });

export function fileStore(file = path.join(/* turbopackIgnore: true */ root(), "data", "store.json")): Store {
  const load = async (): Promise<Saved> => {
    try {
      return JSON.parse(await readFile(file, "utf8")) as Saved;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return { signals: {}, sent: [] };
      throw new StoreError("data/store.json could not be read.");
    }
  };
  const save = async (s: Saved) => {
    try {
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(`${file}.tmp`, JSON.stringify(s));
      await rename(`${file}.tmp`, file);
    } catch {
      throw new StoreError("There is no disk to write to here. Set SUPABASE_URL and SUPABASE_SECRET_KEY (docs/deploy.md).");
    }
  };
  // One change at a time, so two sensors can't overwrite each other.
  const change = <T>(fn: (s: Saved) => T): Promise<T> => {
    const next = queue.then(async () => {
      const s = await load();
      const out = fn(s);
      await save(s);
      return out;
    });
    queue = next.catch(() => undefined);
    return next;
  };
  return {
    addSignal: (rental, signal) => change((s) => {
      const list = (s.signals[rental] ??= []);
      if (list.some((x) => x.id === signal.id)) return false;
      list.push(signal);
      list.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).splice(KEEP);
      return true;
    }),
    signals: async (rental, limit) => ((await load()).signals[rental] ?? []).slice(0, limit).map(view),
    claimEvent: (id) => change((s) => {
      if (s.sent.includes(id)) return false;
      s.sent = [...s.sent, id].slice(-KEEP);
      return true;
    }),
    releaseEvent: (id) => change((s) => void (s.sent = s.sent.filter((x) => x !== id))),
  };
}
let queue: Promise<unknown> = Promise.resolve();

/** Supabase over its REST API, so there is no client library to keep up to date. */
export function supabaseStore(url: string, key: string, fetchFn: typeof fetch = fetch): Store {
  const call = async (pathAndQuery: string, init: RequestInit = {}): Promise<unknown[]> => {
    const res = await fetchFn(`${url.replace(/\/$/, "")}/rest/v1/${pathAndQuery}`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
      headers: {
        apikey: key,
        // Older service_role keys are JWTs and go here too. The newer sb_secret_ keys must not.
        ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}),
        "Content-Type": "application/json",
        ...(init.headers as Record<string, string>),
      },
    }).catch(() => null);
    if (!res?.ok) throw new StoreError(`Supabase did not take that (${res ? `error ${res.status}` : "no answer"}). Check the keys and that the migration ran.`);
    const text = await res.text();
    return text ? (JSON.parse(text) as unknown[]) : [];
  };
  // ignore-duplicates returns no row for a repeat, which is how we know.
  const insert = async (table: string, conflict: string, row: object) =>
    (await call(`${table}?on_conflict=${conflict}`, { method: "POST", body: JSON.stringify(row), headers: { Prefer: "resolution=ignore-duplicates,return=representation" } })).length > 0;
  return {
    addSignal: (rental, s) => insert("guestpass_signals", "rental_id,id", { rental_id: rental, id: s.id, kind: s.kind, at: s.at, device: s.device, value: s.value ?? null, detail: s.detail ?? null }),
    signals: async (rental, limit) =>
      ((await call(`guestpass_signals?rental_id=eq.${encodeURIComponent(rental)}&select=id,kind,at,device,value&order=at.desc&limit=${limit}`)) as Signal[])
        .map((s) => ({ ...s, at: new Date(s.at).toISOString() })),
    claimEvent: (id) => insert("guestpass_sent_events", "id", { id }),
    releaseEvent: async (id) => void (await call(`guestpass_sent_events?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" })),
  };
}

export function store(): Store {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env;
  return url && key ? supabaseStore(url, key) : fileStore();
}
