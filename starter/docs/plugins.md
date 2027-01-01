# Plugins

A plugin connects one outside system. There are three ways in and out.

## Calendars in

Any iCal export link works. In the rental file:

```json
"calendars": [
  { "type": "airbnb", "url": "env:CABIN_CALENDAR" },
  { "type": "other", "url": "env:FAMILY_CALENDAR", "match": "cabin" }
]
```

`type` matters, because each site writes blocked days differently. Use `other` for Google, Outlook and iCloud. With `other`, a title like "Jane, 4 guests" gives the guest's name and count. `match` reads only events that mention that word, for one calendar that covers several rentals.

Airbnb and Booking.com don't put names in their calendars, so those pages say "Welcome". Repeating events are not expanded. Calendars are read at most every 10 minutes, and booking sites can take hours to update their own export.

## Sensors in

Post to `/api/signals/<rental id>`:

```json
{ "id": "evt-1029", "kind": "door_opened", "at": "2027-01-08T16:04:00-08:00", "device": "Front door" }
```

`kind` is one of person, vehicle, doorbell, package, animal, motion, door_opened, door_closed, lock_code_used, noise, smoke, air_quality, water_leak, freeze, temperature, thermostat_changed, tamper, device_offline, device_online. Add `value` for a reading. Sending the same `id` twice is fine.

Prove it's you in one of two ways, using `GUESTPASS_SIGNAL_SECRET`:

- **Signature (better).** `x-guestpass-signature: t=<unix seconds>,v1=<hex>`, where the hex is HMAC-SHA256 of `<t>.<raw body>`. Refused after five minutes.
- **Token.** `Authorization: Bearer <secret>`, for senders that can't sign. Only over https, or inside your own network.

Use sensors outside and on things, and tell guests about every one. Booking sites have their own rules on cameras and noise monitors, so check them first.

## Stay events out

```json
"send": [
  { "plug": "webhook", "url": "env:MY_WEBHOOK", "secret": "env:MY_WEBHOOK_SECRET" },
  { "plug": "home_assistant", "url": "env:HA_WEBHOOK" }
]
```

| Event | When |
| --- | --- |
| `stay.arrival_day` | 9 AM on arrival day |
| `stay.started` | Check-in time, whether or not the guest has arrived |
| `stay.ended` | Checkout time |

The setting is still spelled `plug` in the rental file, so files you already have keep working.

Events go out when something calls `/api/tick` (see [deploy.md](deploy.md)). Webhooks carry the same signature as above when `secret` is set. A failed send is tried again for six hours. An event can very rarely arrive twice, so drop repeats by `id`.

**Nothing is sent while `GUESTPASS_SANDBOX` is on.** The tick answers with `wouldSend` instead. Set it to `off` when that list looks right.

## Write your own

`plugins/types.ts` has the two interfaces. An event plugin is one function:

```ts
import { post } from "./webhook.ts";
import type { EventPlugin } from "./types.ts";

export const chat: EventPlugin = {
  send: (target, event) => post(target.url, JSON.stringify({ text: `${event.rental.name}: ${event.type}` })),
};
```

Add its name to `send.plug` in `lib/schema.ts` and to `PLUGINS` in `lib/events.ts`, then run `npm run schemas`.

## Read-only API

Send `Authorization: Bearer <GUESTPASS_API_TOKEN>`.

- `GET /api/v1/rentals`
- `GET /api/v1/stays?from=2027-01-08&to=2027-01-10&rental=cabin`
- `GET /api/v1/rentals/<id>/guide`
- `GET /api/v1/rentals/<id>/signals?limit=50`

The shapes are in `schemas/`. None of them has a door code, Wi-Fi password, phone or email.
