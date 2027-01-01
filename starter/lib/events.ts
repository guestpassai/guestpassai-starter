/** Stay events, and the tick that sends them. Anything that can call /api/tick every 15 minutes will do. */
import { homeAssistant } from "../plugins/home-assistant.ts";
import { PluginError, type EventPlugin } from "../plugins/types.ts";
import { webhook } from "../plugins/webhook.ts";
import { codeWindow } from "./pass.ts";
import { loadRentals } from "./rentals.ts";
import type { RentalConfig, Stay, StayEvent } from "./schema.ts";
import { staysFor } from "./stays.ts";
import { store as defaultStore, type Store } from "./store.ts";

const PLUGINS: Record<RentalConfig["send"][number]["plug"], EventPlugin> = { home_assistant: homeAssistant, webhook };
/** A missed tick is caught up for this long. Older than that, turning the heat on would be wrong. */
const LOOK_BACK = 6 * 3_600_000;

export const sandbox = () => process.env.GUESTPASS_SANDBOX?.trim().toLowerCase() !== "off";

export function dueEvents(rental: RentalConfig, stays: Stay[], now: Date): StayEvent[] {
  return stays.flatMap(({ rentalId, ...stay }) => {
    const moments: [StayEvent["type"], Date][] = [
      ["stay.arrival_day", codeWindow({ rentalId, ...stay }, rental.timezone).from],
      ["stay.started", new Date(stay.startsAt)],
      ["stay.ended", new Date(stay.endsAt)],
    ];
    return moments
      .filter(([, at]) => at <= now && now.getTime() - at.getTime() < LOOK_BACK)
      .map(([type, at]): StayEvent => ({ id: `${type}:${stay.id}`, type, at: at.toISOString(), rental: { id: rental.id, name: rental.name }, stay }));
  }).sort((a, b) => a.at.localeCompare(b.at));
}

export interface TickResult { sandbox: boolean; sent: string[]; wouldSend: string[]; failed: string[]; problems: string[] }

export async function tick(now = new Date(), store: Store = defaultStore()): Promise<TickResult> {
  const out: TickResult = { sandbox: sandbox(), sent: [], wouldSend: [], failed: [], problems: [] };
  for (const rental of loadRentals()) {
    if (!rental.send.length) continue;
    const { stays, problems } = await staysFor(rental, now);
    out.problems.push(...problems);
    for (const event of dueEvents(rental, stays, now)) {
      for (const [i, target] of rental.send.entries()) {
        const key = `${event.id}:${target.plug}:${i}`;
        if (out.sandbox) {
          out.wouldSend.push(key);
          continue;
        }
        if (!(await store.claimEvent(key))) continue;
        try {
          await PLUGINS[target.plug].send(target, event);
          out.sent.push(key);
        } catch (e) {
          await store.releaseEvent(key);
          out.failed.push(`${key}: ${e instanceof PluginError ? e.message : "could not be sent."}`);
        }
      }
    }
  }
  return out;
}
