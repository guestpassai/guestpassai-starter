---
name: guest-pass
description: Set up or change a short-term rental in this Guest Pass folder - add a rental, connect an Airbnb or Vrbo calendar, write the house guide, rules or guest texts, translate them to Spanish, or connect Home Assistant and sensors.
---

# Guest Pass

Read `AGENTS.md` first for the rules. Then follow the part that fits.

## Add a rental

1. Ask for the rental's name and city. Run `npm run add-rental -- "Name" <time zone>`.
2. Tell the owner which three lines to fill in in `.env.local`: calendar link, Wi-Fi password, door code. They type them. Don't ask for secrets in the chat.
   - Airbnb: the listing, Availability, Connect calendars, Export calendar.
   - Vrbo: Calendar, Import/Export, Export calendar.
   - Booking.com: Rates & Availability, Sync calendars, Export.
3. Set `type` on the calendar to match the site: `airbnb`, `vrbo`, `booking` or `other`.
4. Run `npm run check` and fix what it lists.

## Write the guide

Ask what guests message about most, then write one section for each in `rentals/<id>.json`. Keep each to two or three short sentences: where it is, what to press, what not to do. Use only what the owner told you. Never guess a safety step, a brand or a setting. If the folder came with "Say where..." placeholders, replace every one.

Add the same section ids under `es.guide` for Spanish, and tell the owner to have a Spanish speaker read it.

## Change the guest texts

`texts.en` and `texts.es` take `before`, `arrival` and `checkout`. They can use {guest}, {host}, {home}, {dates}, {checkin}, {checkout} and {link}. Keep the door code out: it is on the page.

## Connect the house

Home Assistant: `docs/home-assistant.md`. Anything else: `docs/plugins.md`. Leave the sandbox on, call `/api/tick` once, and show the owner what it would send before they turn it off.

## Answer questions about stays

Use the `guestpass` MCP tools. If an answer comes back with `problems`, say the list may be incomplete.
