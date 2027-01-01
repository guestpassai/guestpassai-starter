# Put it online

## Vercel

1. Put this folder in a **private** GitHub repository. `.env.local` stays behind on purpose.
2. In Vercel, import the repository. The defaults are right.
3. Copy each filled-in line of `.env.local` into the project's environment variables, including `OWNER_PASSWORD` and everything your rental files name with `env:`.
4. Deploy. Open the address, type any user name and your owner password, and open a guest page.

Rental files are part of the build, so a change to one goes live when you push it.

## Supabase (only for sensors and stay events)

Vercel has no disk to write to, so those two need a database. Skip this if you only want guest pages.

1. Make a Supabase project and run `supabase/migrations/20270101000000_guestpass.sql` in its SQL editor.
2. Set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (the secret or service_role key, never the public one).

Two tables are made, with row level security on and no public access. Sensor history is not trimmed in Supabase, so delete old rows when you no longer need them.

## The tick

Stay events go out when something calls `/api/tick` with `Authorization: Bearer <CRON_SECRET>`. Every 15 minutes is about right. Vercel Cron sends that header for you. In `vercel.json`:

```json
{ "crons": [{ "path": "/api/tick", "schedule": "*/15 * * * *" }] }
```

Some Vercel plans only run a cron once a day, which is too slow for this. Any other scheduler works too:

```
*/15 * * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://your-guest-pass.example.com/api/tick
```

## On your own machine

`npm run build && npm start`. Sensor history goes in `data/store.json`. Put https in front of it before guests use it.

## Good to know

- Anyone with a guest link can open that page until an hour after checkout, so send it only to the guest.
- To turn every link off at once, change `GUESTPASS_SECRET`.
- The door code is one standing code from your rental file. Change it between guests if your lock allows it.
