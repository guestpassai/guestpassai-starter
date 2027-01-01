/** npm run check: reads every rental file and calendar, and says what still needs you. */
import { existsSync } from "node:fs";
import path from "node:path";
import { sandbox } from "../lib/events.ts";
import { isDemo, loadRentals } from "../lib/rentals.ts";
import { staysFor } from "../lib/stays.ts";
import { fullTime } from "../lib/time.ts";

const here = path.join(import.meta.dirname, "..");
process.env.GUESTPASS_DIR ||= here;
if (existsSync(path.join(here, ".env.local"))) process.loadEnvFile(path.join(here, ".env.local"));

let todo = 0;
const need = (s: string) => { todo++; console.log(`  TO DO  ${s}`); };
const ok = (s: string) => console.log(`  ok     ${s}`);
try {
  const rentals = loadRentals();
  if (!rentals.length) need('No rentals yet. Run npm run add-rental -- "My place"');
  for (const r of rentals) {
    console.log(`\n${r.name} (rentals/${r.id}.json)`);
    const { stays, problems } = await staysFor(r);
    for (const p of problems) need(p.replace(`${r.name}, `, "").replace(`${r.name}: `, ""));
    if (!r.calendars.length && !r.missing.length) need("No calendar. Add your Airbnb or Vrbo export link.");
    const next = stays.find((s) => Date.parse(s.endsAt) > Date.now());
    if (!problems.length && r.calendars.length) ok(next ? `${stays.filter((s) => Date.parse(s.endsAt) > Date.now()).length} stays ahead. Next or current check-in: ${fullTime(next.startsAt, r.timezone)}` : "Calendar reads fine. No stays ahead.");
    if (!r.rules.length) need("No house rules.");
    if (!r.checkoutSteps.length) need("No checkout steps.");
    if (!r.guide.length) need("No guide sections. Start with what guests ask about most.");
    const blank = r.guide.filter((g) => /\bsay where\b/i.test(g.body));
    if (blank.length) need(`The guide still has our placeholder words in: ${blank.map((g) => g.title).join(", ")}.`);
    const text = JSON.stringify([r.rules, r.checkoutSteps, r.guide, r.es ?? {}]);
    if (r.doorCode && text.includes(r.doorCode)) need("Your door code is written in the rules, steps or guide. Guests could see it at any time, and so could an AI app. Keep it in doorCode only.");
    if (r.wifi && text.includes(r.wifi.password)) need("Your Wi-Fi password is written in the rules, steps or guide. Keep it in wifi only.");
  }
  console.log("\nSettings");
  if (!isDemo(rentals)) {
    if ((process.env.GUESTPASS_SECRET ?? "").length < 16) need("Set GUESTPASS_SECRET in .env.local to at least 16 random characters.");
    if (!process.env.OWNER_PASSWORD) need("Set OWNER_PASSWORD in .env.local. The owner page stays closed without it.");
  }
  ok(sandbox() ? "Sandbox is on. Stay events are listed, not sent." : "Sandbox is off. Stay events are sent for real.");
} catch (e) {
  need((e as Error).message);
}
console.log(todo ? `\n${todo} to do.` : "\nAll good.");
process.exit(todo ? 1 : 0);
