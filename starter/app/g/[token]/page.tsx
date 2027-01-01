import { BookOpen, CalendarDays, ChevronDown, KeyRound, ListChecks, MessageCircle, Wifi } from "lucide-react";
import { notFound } from "next/navigation";
import CopyButton from "../../CopyButton";
import Footer from "../../Footer";
import { codeWindow, openPass } from "@/lib/pass";
import { localDate, nightsBetween, shortDate, shortTime, weekday, type Lang } from "@/lib/time";
import { WORDS } from "@/lib/words";

export const dynamic = "force-dynamic";

const Card = ({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) => (
  <section className="card"><h2><span className="icon" aria-hidden="true">{icon}</span>{title}</h2>{children}</section>
);

export default async function GuestPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ lang?: string }> }) {
  const pass = await openPass((await params).token);
  if (!pass) notFound();
  const { rental, stay, state } = pass;
  const lang: Lang = (await searchParams).lang === "es" ? "es" : "en";
  const t = WORDS[lang];
  const tz = rental.timezone;
  const es = lang === "es" ? rental.es : undefined;
  const rules = es?.rules ?? rental.rules;
  const steps = es?.checkoutSteps ?? rental.checkoutSteps;
  // A section with no Spanish yet still shows, in English.
  const guide = rental.guide.map((s) => es?.guide?.find((x) => x.id === s.id) ?? s);

  const window = codeWindow(stay, tz);
  const opens = `${shortDate(window.from, tz, lang)}, ${shortTime(window.from, tz, lang)}`;
  const [today, first, last] = [localDate(new Date(), tz), localDate(stay.startsAt, tz), localDate(stay.endsAt, tz)];
  const inHouse = today >= first && today < last;
  const night = inHouse && today > first ? nightsBetween(first, today) + 1 : 1;
  const progress = today < first ? t.toGo(nightsBetween(today, first)) : today === first ? t.arriveToday : today >= last ? t.leaveToday : t.night(night, stay.nights);

  return (
    <main className="wrap" lang={lang}>
      <header className={rental.photo ? "hero photo" : "hero"}>
        {rental.photo && <div className="hero-bg" style={{ backgroundImage: `url("${rental.photo}")` }} />}
        <div className="top">
          <p className="brand"><KeyRound size={22} aria-hidden="true" />Guest Pass</p>
          <nav className="langs" aria-label="Language / Idioma">
            <a href="?lang=en" hrefLang="en" aria-label="English" aria-current={lang === "en" ? "true" : undefined}>EN</a>
            <a href="?lang=es" hrefLang="es" aria-label="Español" aria-current={lang === "es" ? "true" : undefined}>ES</a>
          </nav>
        </div>
        <div>
          <h1>{t.welcome(stay.guestFirstName)}</h1>
          <p className="home">{rental.name}</p>
        </div>
      </header>

      {state === "over" ? <section className="card"><p>{t.over}</p></section> : (
        <>
          <Card icon={<KeyRound size={20} />} title={t.doorCode}>
            {!rental.doorCode ? <p>{t.codeHost}</p> : state === "before" ? <p>{t.codeLater(opens)}</p> : (
              <>
                <p className="code" role="img" aria-label={rental.doorCode.split("").join(" ")}>{rental.doorCode.split("").map((d, i) => <i key={i}>{d}</i>)}</p>
                <p className="mute">{t.works(`${shortDate(stay.startsAt, tz, lang)}, ${shortTime(stay.startsAt, tz, lang)}`, `${shortDate(stay.endsAt, tz, lang)}, ${shortTime(stay.endsAt, tz, lang)}`)}</p>
              </>
            )}
          </Card>

          {rental.wifi && (
            <Card icon={<Wifi size={20} />} title={t.wifi}>
              <dl>
                <div className="pair"><div><dt className="mute">{t.network}</dt><dd>{rental.wifi.name}</dd></div><CopyButton text={rental.wifi.name} name={t.network} label={t.copy} done={t.copied} failed={t.notCopied} /></div>
                {state === "open"
                  ? <div className="pair"><div><dt className="mute">{t.password}</dt><dd>{rental.wifi.password}</dd></div><CopyButton text={rental.wifi.password} name={t.password} label={t.copy} done={t.copied} failed={t.notCopied} /></div>
                  : <div className="pair"><div><dt className="mute">{t.password}</dt><dd className="mute">{t.wifiLater(opens)}</dd></div></div>}
              </dl>
            </Card>
          )}

          <Card icon={<CalendarDays size={20} />} title={t.times}>
            <p className="big">{progress}</p>
            {stay.nights <= 31 && <div className="days" aria-hidden="true">{Array.from({ length: stay.nights }, (_, i) => <i key={i} className={today >= last || (inHouse && i < night) ? "on" : ""} />)}</div>}
            <dl className="ends">
              <div><dt className="mute">{t.checkIn}</dt><dd>{weekday(stay.startsAt, tz, lang)}<br />{shortTime(stay.startsAt, tz, lang)}</dd></div>
              <div><dt className="mute">{t.checkOut}</dt><dd>{weekday(stay.endsAt, tz, lang)}<br />{shortTime(stay.endsAt, tz, lang)}</dd></div>
            </dl>
            {steps.length > 0 && <><h3 className="sub">{t.before}</h3><ol className="steps">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol></>}
          </Card>

          {rules.length > 0 && <Card icon={<ListChecks size={20} />} title={t.rules}><ul className="rules">{rules.map((r, i) => <li key={i}>{r}</li>)}</ul></Card>}

          {guide.length > 0 && (
            <Card icon={<BookOpen size={20} />} title={t.guide}>
              {guide.map((s) => (
                <details key={s.id}><summary>{s.title}<ChevronDown size={20} aria-hidden="true" /></summary>{s.body.split("\n").filter(Boolean).map((l, i) => <p key={i}>{l}</p>)}</details>
              ))}
            </Card>
          )}

          {rental.host.phone && <a className="btn main" href={`sms:${rental.host.phone.replace(/[^\d+]/g, "")}`}><MessageCircle size={20} aria-hidden="true" />{t.textHost}</a>}
        </>
      )}
      <Footer />
    </main>
  );
}
