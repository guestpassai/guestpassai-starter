/**
 * Sends stay events to a Home Assistant webhook trigger, so the house can
 * warm up before check-in and lock up after checkout. Your automation decides
 * what happens; Guest Pass never touches a device. Recipe: docs/home-assistant.md.
 */
import { PluginError, type EventPlugin } from "./types.ts";
import { post } from "./webhook.ts";

export const homeAssistant: EventPlugin = {
  async send(target, event) {
    if (!/\/api\/webhook\/[^/]+$/.test(target.url)) throw new PluginError("The Home Assistant link should end in /api/webhook/<your webhook id>.");
    // Flat fields read more easily in a template: {{ trigger.json.type }}
    await post(target.url, JSON.stringify({
      id: event.id,
      type: event.type,
      at: event.at,
      rental: event.rental.id,
      guests: event.stay.guestCount,
      check_in: event.stay.startsAt,
      check_out: event.stay.endsAt,
    }));
  },
};
