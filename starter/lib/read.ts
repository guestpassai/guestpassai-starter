/**
 * The read-only view of a Guest Pass: rentals, stays, the house guide and
 * sensor history. /api/v1 and the MCP server both go through here, so what
 * leaves is decided in this one file. Nothing here writes, sends or unlocks.
 */
import { demoSignals } from "./demo.ts";
import { isDemo, loadRentals } from "./rentals.ts";
import type { Guide, Rental, RentalConfig, Signal, Stay } from "./schema.ts";
import { overlapping, staysFor } from "./stays.ts";
import { store } from "./store.ts";

export interface Source {
  rentals(): Promise<Rental[]>;
  /** `from` and `to` are YYYY-MM-DD at the rental. */
  stays(q: { from: string; to: string; rental?: string }): Promise<{ stays: Stay[]; problems: string[] }>;
  guide(rental: string): Promise<Guide | null>;
  signals(rental: string, limit: number): Promise<Signal[] | null>;
}

const publicRental = (r: RentalConfig): Rental => ({
  id: r.id, name: r.name, timezone: r.timezone, checkIn: r.checkIn, checkOut: r.checkOut, maxGuests: r.maxGuests ?? null,
});

export const localSource: Source = {
  rentals: async () => loadRentals().map(publicRental),
  async stays({ from, to, rental }) {
    const wanted = loadRentals().filter((r) => !rental || r.id === rental);
    const all = await Promise.all(wanted.map(async (r) => {
      const { stays, problems } = await staysFor(r);
      return { stays: overlapping(stays, from, to, r.timezone), problems };
    }));
    return { stays: all.flatMap((a) => a.stays).sort((a, b) => a.startsAt.localeCompare(b.startsAt)), problems: all.flatMap((a) => a.problems) };
  },
  async guide(id) {
    const r = loadRentals().find((x) => x.id === id);
    return r ? { rentalId: r.id, rules: r.rules, checkoutSteps: r.checkoutSteps, sections: r.guide } : null;
  },
  async signals(id, limit) {
    const r = loadRentals().find((x) => x.id === id);
    if (!r) return null;
    const saved = await store().signals(id, limit);
    return saved.length || !isDemo([r]) ? saved : demoSignals(id, new Date()).slice(0, limit);
  },
};
