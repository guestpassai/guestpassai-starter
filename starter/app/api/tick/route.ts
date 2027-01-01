/** Sends stay events that are due. Call it every 15 minutes (docs/deploy.md). */
import { answer, json } from "@/lib/api";
import { tick } from "@/lib/events";
import { bearer } from "@/lib/signature";

const run = (req: Request) => bearer(req.headers, process.env.CRON_SECRET)
  ? answer(async () => json(await tick()))
  : Promise.resolve(json({ error: "Send Authorization: Bearer with your CRON_SECRET." }, 401));

export const GET = run; // Vercel Cron uses GET.
export const POST = run;
