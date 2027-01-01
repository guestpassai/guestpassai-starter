import { Activity, KeyRound, TriangleAlert } from "lucide-react";
import { headers } from "next/headers";
import CopyButton from "./CopyButton";
import Footer from "./Footer";
import { sandbox } from "@/lib/events";
import { passState, passToken } from "@/lib/pass";
import { localSource } from "@/lib/read";
import { isDemo, loadRentals, SetupError } from "@/lib/rentals";
import { TEXT_KINDS, type RentalConfig, type Signal } from "@/lib/schema";
import { staysFor } from "@/lib/stays";
import { StoreError } from "@/lib/store";
import { guestText } from "@/lib/texts";
import { fullTime } from "@/lib/time";

export const dynamic = "force-dynamic";

const TEXT_LABEL = { before: "Welcome", arrival: "Arrival", checkout: "Checkout" };
const STATE = { before: "Coming up", open: "Page is live", over: "Over" };
const says = (s: Signal) => `${s.device}: ${s.kind.replace(/^(door|device)_/, "").replaceAll("_", " ")}${s.value === null ? "" : ` ${s.value}`}`;

function Notice({ children }: { children: React.ReactNode }) {
  return <section className="card notice"><p className="line"><TriangleAlert size={20} color="#fea644" style={{ flex: "none" }} aria-hidden="true" /><span>{children}</span></p></section>;
}

async function RentalCard({ rental, all, origin }: { rental: RentalConfig; all: RentalConfig[]; origin: string }) {
  const [{ stays, problems }, signals] = await Promise.all([
    staysFor(rental),
    localSource.signals(rental.id, 5).catch((e) => { if (e instanceof StoreError) return null; throw e; }),
  ]);
  const ahead = stays.filter((s) => passState(s, rental.timezone) !== "over").slice(0, 6);
  return (
    <section className="card">
      <h2><span className="icon" aria-hidden="true"><KeyRound size={20} /></span>{rental.name}</h2>
      {problems.map((p) => <p key={p} className="line" style={{ marginBottom: 12 }}><TriangleAlert size={18} color="#fea644" style={{ flex: "none" }} aria-hidden="true" />{p}</p>)}
      {!ahead.length && <p className="mute">{problems.length ? "No stays to show until that is fixed." : rental.calendars.length ? "No stays ahead." : "Add a calendar link to see stays here."}</p>}
      {ahead.map((s) => {
        const link = `${origin}/g/${passToken(s, all)}`;
        return (
          <article className="stay" key={s.id}>
            <h3>{s.guestFirstName ?? "Guest"}{s.guestCount ? `, ${s.guestCount} guests` : ""}<span>{STATE[passState(s, rental.timezone)]}</span></h3>
            <p className="mute">{fullTime(s.startsAt, rental.timezone)} to {fullTime(s.endsAt, rental.timezone)}</p>
            <div className="row">
              <a className="btn" href={link}>Open guest page</a>
              <CopyButton text={link} label="Copy link" done="Copied" failed="Could not copy" />
            </div>
            <div className="row">
              <span className="mute">Copy a text:</span>
              {TEXT_KINDS.map((k) => <CopyButton key={k} text={guestText(k, rental, s, link)} label={TEXT_LABEL[k]} done="Copied" failed="Could not copy" />)}
            </div>
          </article>
        );
      })}
      {!!signals?.length && (
        <div className="stay">
          <h3 style={{ justifyContent: "flex-start" }}><Activity size={18} aria-hidden="true" />At the house</h3>
          <ul className="signals">{signals.map((s) => <li key={s.id}>{says(s)}<time className="mute" dateTime={s.at}>{fullTime(s.at, rental.timezone)}</time></li>)}</ul>
        </div>
      )}
    </section>
  );
}

export default async function OwnerPage() {
  let rentals: RentalConfig[] = [];
  let problem: string | null = null;
  try {
    rentals = loadRentals();
    if (rentals.length && !isDemo(rentals)) {
      if (!process.env.OWNER_PASSWORD) problem = "This page is closed until you set OWNER_PASSWORD, because it holds your guest links.";
      else passToken({ id: "x", rentalId: "x" } as Parameters<typeof passToken>[0], rentals); // Says so now if GUESTPASS_SECRET is missing.
    }
  } catch (e) {
    if (!(e instanceof SetupError)) throw e;
    problem = e.message;
  }
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${host}`;
  return (
    <main className="wrap wide">
      <header className="hero" style={{ paddingBottom: 12, gap: 20 }}>
        <p className="brand"><KeyRound size={22} aria-hidden="true" />Guest Pass</p>
        <div>
          <h1>Your rentals</h1>
          {!problem && rentals.length > 0 && isDemo(rentals) && <p className="home">This is the demo. The homes, guests and sensors are made up.</p>}
        </div>
      </header>
      {problem ? <Notice>{problem}</Notice>
        : !rentals.length ? <Notice>No rentals yet. Run npm run add-rental -- &quot;My place&quot;</Notice>
        : <div className="grid">{rentals.map((r) => <RentalCard key={r.id} rental={r} all={rentals} origin={origin} />)}</div>}
      <Footer>{!problem && sandbox() && <p>Sandbox is on: nothing is sent to your house or your webhooks.</p>}</Footer>
    </main>
  );
}
