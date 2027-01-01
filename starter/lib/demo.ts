/**
 * The demo house's stays and sensors. Everything is made up, and dated from
 * today so the demo always has guests in the house. The stays are written as
 * a real calendar file, so the demo runs the same code your calendar will.
 */
import type { RentalConfig, Signal } from "./schema.ts";
import { addDays, localDate } from "./time.ts";

const STAYS: Record<string, [id: string, from: number, to: number, title: string][]> = {
  "lakeside-cabin": [
    ["last", -6, -3, "Alex, 2 guests"],
    ["now", -1, 1, "Sam, 4 guests"],
    ["next", 1, 4, "Priya, 2 guests"],
    ["block", 5, 7, "Blocked for maintenance"],
    ["later", 9, 12, "Jordan family, 5 guests"],
  ],
  default: [
    ["soon", 0, 2, "Morgan, 2 guests"],
    ["later", 6, 11, "Lee, 3 guests"],
  ],
};

export function demoCalendar(rental: RentalConfig, now: Date): string {
  const today = localDate(now, rental.timezone);
  const day = (n: number) => addDays(today, n).replaceAll("-", "");
  const events = (STAYS[rental.id] ?? STAYS.default).map(([id, from, to, title]) =>
    `BEGIN:VEVENT\r\nUID:demo-${id}@example.com\r\nDTSTART;VALUE=DATE:${day(from)}\r\nDTEND;VALUE=DATE:${day(to)}\r\nSUMMARY:${title}\r\nEND:VEVENT\r\n`);
  return `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Guest Pass AI//Demo//EN\r\n${events.join("")}END:VCALENDAR\r\n`;
}

export function demoSignals(rental: string, now: Date): Signal[] {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  const all: Signal[] = [
    { id: "demo-door-2", kind: "door_closed", at: ago(38), device: "Front door", value: null },
    { id: "demo-door-1", kind: "door_opened", at: ago(39), device: "Front door", value: null },
    { id: "demo-noise", kind: "noise", at: ago(55), device: "Living room", value: 52 },
    { id: "demo-tub", kind: "temperature", at: ago(70), device: "Hot tub", value: 102 },
    { id: "demo-shed", kind: "device_offline", at: ago(300), device: "Shed sensor", value: null },
  ];
  return rental === "lakeside-cabin" ? all : all.slice(0, 3); // The loft has no hot tub or shed.
}
