import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { IconType } from "react-icons";
import { LuArrowUpRight, LuBell, LuEqual, LuGlobe, LuSearch, LuShieldAlert, LuShieldCheck, LuSparkles, LuX } from "react-icons/lu";
import { SiX } from "react-icons/si";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import RefreshEvery from "@/components/RefreshEvery";
import CopyCa from "@/components/chain-hub/CopyCa";
import { short } from "@/lib/brand-check";
import { projectPath } from "@/lib/chain-hub";
import { CALL_LABEL, mostCopied, radarAsk, type Call, type Checked, type Copied, type Launch } from "@/lib/radar";
import { radarStore } from "@/server/radar/store";

export const metadata: Metadata = {
  title: "Copycat radar · Lumeo",
  description: "Every new launch on Robinhood Chain, checked as it comes in: does its own X account or site show the contract, is its logo someone else's profile picture, or the logo of an earlier launch.",
};
export const dynamic = "force-dynamic";

const SHOW = { flagged: ["copycat", "lifted"], copycat: ["copycat"], lifted: ["lifted"], official: ["official"], unclear: ["unclear"], all: ["copycat", "lifted", "official", "unclear"] } as const satisfies Record<string, Call[]>;
type Show = keyof typeof SHOW;
const TITLE: Record<Show, string> = { flagged: "Flagged", all: "Every launch", ...CALL_LABEL };
/** One color per verdict: the pill, the ring round the logo, the dot in the filter. */
const PILL: Record<Call, string> = { copycat: "bg-rose-500/12 text-rose-300", lifted: "bg-amber-400/12 text-amber-200", official: "bg-emerald-500/12 text-emerald-300", unclear: "bg-white/[0.06] text-white/55" };
const RING: Record<Call, string> = { copycat: "ring-rose-400/70", lifted: "ring-amber-300/70", official: "ring-emerald-400/70", unclear: "ring-white/12" };
const DOT: Record<Call, string> = { copycat: "bg-rose-400", lifted: "bg-amber-300", official: "bg-emerald-400", unclear: "bg-white/40" };
const focus = "focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none";
const panel = "rounded-xl border border-white/[0.07] bg-[#0e0e10]";
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  return m < 1 ? "now" : m < 60 ? `${m}m` : m < 2880 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};
const pons = (token: string) => `https://ponsfamily.com/launchpad/${token}`;

/** What a flagged launch copied: an earlier launch's logo, a brand's X picture, or a Hub brand's name. */
type Original = { logo: string | null; label: string; href: string; external: boolean };
function originalOf(l: Checked, twins: Map<string, Launch>): Original | null {
  const v = l.verdict;
  if (!v || (v.call !== "copycat" && v.call !== "lifted")) return null;
  const twin = v.twin ? twins.get(v.twin) : undefined;
  if (twin) return { logo: twin.logo, label: `$${twin.symbol}`, href: pons(twin.token), external: true };
  if (v.brand) return { logo: null, label: v.brand.name, href: projectPath(v.brand.token), external: false };
  if (v.handle) return { logo: null, label: `@${v.handle}`, href: `https://x.com/${v.handle}`, external: true };
  return null;
}
/** The verdict in a few words, for a dense row; the full sentence is in the panel. */
function reason(l: Checked, o: Original | null): string {
  const v = l.verdict!;
  if (v.call === "official") return v.handle ? `@${v.handle} posts this contract` : "Its site shows this contract";
  if (v.call === "lifted") return `Logo is ${o?.label ?? "an X account"}'s picture`;
  if (v.call === "copycat") return v.brand ? `Uses ${v.brand.name}'s name` : `Same logo as ${o?.label ?? "an earlier launch"}`;
  return v.text;
}

function Logo({ src, alt, size, className = "" }: { src: string | null; alt: string; size: number; className?: string }) {
  const box = `shrink-0 overflow-hidden rounded-lg bg-white/[0.06] object-cover text-[0px] ${className}`; // text-[0px]: a broken picture shows no alt text spilling out
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt={alt} width={size} height={size} loading="lazy" referrerPolicy="no-referrer" className={box} style={{ width: size, height: size }} /> : <span aria-hidden="true" className={box} style={{ width: size, height: size }} />;
}
function Mark({ o, size }: { o: Original; size: number }) {
  return o.logo ? <Logo src={o.logo} alt={`${o.label} logo`} size={size} className="ring-1 ring-emerald-400/60" />
    : <span className="grid shrink-0 place-items-center rounded-lg bg-emerald-500/10 font-mono text-[10px] text-emerald-300 ring-1 ring-emerald-400/50" style={{ width: size, height: size }}>{o.label.replace(/^[@$]/, "").slice(0, 3)}</span>;
}

const icon = "relative z-10 grid size-6 place-items-center rounded text-white/40 transition hover:bg-white/[0.08] hover:text-white " + focus;
/** A launch as a dense card: the whole card opens the panel; the small links on it go out. */
function Row({ l, o, href, open }: { l: Checked; o: Original | null; href: string; open: boolean }) {
  const v = l.verdict!, fresh = Date.now() - Date.parse(l.at) < 10 * 60_000;
  return (
    <li className={`relative flex gap-3 border-b border-white/[0.05] px-3 py-3 transition hover:bg-white/[0.03] ${open ? "bg-white/[0.05]" : ""}`}>
      <Logo src={l.logo} alt={`${l.name || l.symbol} logo`} size={56} className={`ring-2 ${RING[v.call]}`} />
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-1.5">
          <Link href={href} scroll={false} aria-current={open ? "true" : undefined} className={`truncate text-[14px] font-semibold after:absolute after:inset-0 ${focus}`}>{l.name || l.symbol}</Link>
          <span className="truncate text-[12px] text-white/45">{l.symbol}</span>
        </p>
        <p className="mt-1 flex items-center gap-1">
          <span className={`mr-1 font-mono text-[12px] tabular-nums ${fresh ? "text-emerald-300" : "text-white/50"}`}>{ago(l.at)}</span>
          {l.x && <a className={icon} href={`https://x.com/${l.x}`} rel="noopener noreferrer nofollow" target="_blank" aria-label={`@${l.x} on X`}><SiX aria-hidden="true" className="size-3" /></a>}
          {l.site && <a className={icon} href={l.site} rel="noopener noreferrer nofollow" target="_blank" aria-label="Its website"><LuGlobe aria-hidden="true" className="size-3.5" /></a>}
          <a className={icon} href={pons(l.token)} rel="noopener noreferrer" target="_blank" aria-label="On Pons"><LuArrowUpRight aria-hidden="true" className="size-3.5" /></a>
          <span className="ml-1 truncate font-mono text-[11px] text-white/30">{short(l.token)}</span>
        </p>
        <p className="mt-1.5 flex items-center gap-1.5">
          <span className={`shrink-0 rounded px-1.5 py-px text-[11px] font-medium ${PILL[v.call]}`}>{CALL_LABEL[v.call]}</span>
          <span className="truncate text-[12px] text-white/55">{reason(l, o)}</span>
        </p>
      </div>
      {o && (
        <div className="flex shrink-0 flex-col items-center gap-1 self-center">
          <span className="text-[10px] tracking-wide text-white/35 uppercase">copies</span>
          <Mark o={o} size={36} />
        </div>
      )}
    </li>
  );
}

function Column({ title, Icon, n, rows, more, link, className = "" }: { title: string; Icon: IconType; n: number | null; className?: string; rows: Checked[]; more: string; link: (l: Checked) => { href: string; o: Original | null; open: boolean } }) {
  return (
    <section aria-label={title} className={`${panel} flex min-w-0 flex-col overflow-hidden ${className}`}>
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-white/[0.07] px-3">
        <Icon aria-hidden="true" className="size-4 text-white/60" />
        <h2 className="text-[14px] font-semibold">{title}</h2>
        {n !== null && <span className="rounded bg-white/[0.06] px-1.5 font-mono text-[11px] text-white/60 tabular-nums">{n}</span>}
        <Link href={more} className={`ml-auto inline-flex min-h-9 items-center gap-1 rounded px-2 text-[12px] text-white/50 hover:bg-white/[0.06] hover:text-white ${focus}`}>See all<LuArrowUpRight aria-hidden="true" className="size-3" /></Link>
      </div>
      {rows.length ? <ul className="scrollbar-thin overflow-y-auto lg:h-[calc(100vh-230px)] lg:min-h-[520px]">{rows.map((l) => <Row key={l.token} l={l} {...link(l)} />)}</ul>
        : <p className="px-3 py-6 text-[13px] text-white/50">Nothing in the last checks.</p>}
    </section>
  );
}

/** The open launch: both logos large, the reason, and where to go next. */
function Panel({ l, o, close }: { l: Checked; o: Original | null; close: string }) {
  const v = l.verdict!;
  const a = "inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-white/[0.05] px-3 text-[13px] transition hover:bg-white/[0.1] " + focus;
  return (
    <>
      <Link href={close} scroll={false} aria-hidden="true" tabIndex={-1} className="fixed inset-0 z-40 bg-black/60 lg:hidden" />
      <aside aria-labelledby="panel-title" className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-2xl border border-white/[0.08] bg-[#0e0e10] p-5 shadow-2xl lg:inset-x-auto lg:top-20 lg:right-4 lg:bottom-4 lg:w-[400px] lg:rounded-xl">
        <div className="flex items-start gap-3">
          <Logo src={l.logo} alt="" size={44} className={`ring-2 ${RING[v.call]}`} />
          <div className="min-w-0 flex-1">
            <p id="panel-title" className="truncate text-lg font-semibold">{l.name || l.symbol}</p>
            <p className="font-mono text-[12px] text-white/50">{l.symbol} · {ago(l.at)} ago</p>
          </div>
          <Link href={close} scroll={false} aria-label="Close" className={`grid size-10 shrink-0 place-items-center rounded-lg bg-white/[0.05] hover:bg-white/[0.1] ${focus}`}><LuX aria-hidden="true" className="size-4" /></Link>
        </div>
        {o && (
          <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-xl bg-black/40 p-4">
            <figure className="flex flex-col items-center gap-2">
              <Logo src={l.logo} alt={`${l.name || l.symbol} logo`} size={112} className="ring-2 ring-rose-400/70" />
              <figcaption className="text-[12px] text-white/50">This launch</figcaption>
            </figure>
            <LuEqual aria-label="same as" className="size-6 text-[#ff6b35]" />
            <figure className="flex flex-col items-center gap-2">
              <Mark o={o} size={112} />
              <figcaption className="text-[12px] text-white/50">{o.label}</figcaption>
            </figure>
          </div>
        )}
        <p className="mt-5"><span className={`rounded px-2 py-0.5 text-[12px] font-medium ${PILL[v.call]}`}>{CALL_LABEL[v.call]}</span></p>
        <p className="mt-2 text-[14px] leading-relaxed text-white/85">{v.text}</p>
        <div className="mt-4"><CopyCa ca={l.token} accent="#ff6b35" /></div>
        <div className="mt-3 flex flex-wrap gap-2">
          {o && (o.external ? <a className={a} href={o.href} rel="noopener noreferrer nofollow" target="_blank">See {o.label}<LuArrowUpRight aria-hidden="true" className="size-3.5" /></a> : <Link className={a} href={o.href}>{o.label}&apos;s Hub page</Link>)}
          {v.call === "official" && <Link className={a} href={projectPath(l.token)}>Its Hub page</Link>}
          <a className={a} href={pons(l.token)} rel="noopener noreferrer" target="_blank">On Pons<LuArrowUpRight aria-hidden="true" className="size-3.5" /></a>
          {l.x && <a className={a} href={`https://x.com/${l.x}`} rel="noopener noreferrer nofollow" target="_blank">@{l.x}<LuArrowUpRight aria-hidden="true" className="size-3.5" /></a>}
          {(v.call === "copycat" || v.call === "lifted") && <Link className={a} href="/watch">Report it</Link>}
        </div>
        <p className="mt-5 text-[12px] leading-relaxed text-white/40">A flag is not proof. A team can post its contract after launch, and Lumeo reads only the bio of the X account and the home page of the site a launch lists.</p>
      </aside>
    </>
  );
}

function MostCopied({ top }: { top: Copied[] }) {
  return (
    <section aria-labelledby="most-copied" className="scrollbar-thin flex min-w-0 items-center gap-1.5 overflow-x-auto">
      <h2 id="most-copied" className="shrink-0 pr-1 text-[12px] text-white/45">Most copied · 7d</h2>
      {top.map((c) => {
        const inner = <><span className="truncate">{c.name}</span><span className="font-mono text-rose-300 tabular-nums">{c.copies}</span></>, cls = `inline-flex h-7 max-w-52 shrink-0 items-center gap-1.5 rounded-md bg-white/[0.05] px-2 text-[12px] hover:bg-white/[0.1] ${focus}`;
        return c.token ? <Link key={c.token} className={cls} href={projectPath(c.token)}>{inner}</Link>
          : <a key={c.handle} className={cls} href={`https://x.com/${c.handle}`} rel="noopener noreferrer nofollow" target="_blank">{inner}</a>;
      })}
    </section>
  );
}

export default async function RadarPage({ searchParams }: { searchParams: Promise<{ show?: string; q?: string; t?: string }> }) {
  const sp = await searchParams, find = (sp.q ?? "").trim().slice(0, 200);
  // One box for every question: accounts, sites and posts are the brand check's.
  if (find && radarAsk(find) === "check") redirect(`/check?q=${encodeURIComponent(find)}`);
  const show: Show | null = sp.show && sp.show in SHOW ? (sp.show as Show) : null, open = /^0x[0-9a-f]{40}$/i.test(sp.t ?? "") ? sp.t!.toLowerCase() : null;
  const store = radarStore(), none = () => null;
  const list = find ? store?.find(find.slice(0, 60), 30).catch(none) : show ? store?.recent(60, [...SHOW[show]]).catch(none) : null;
  const [rows, latest, flagged, official, counts, week, picked] = store ? await Promise.all([
    list ?? null,
    list ? null : store.recent(30).catch(none),
    list ? null : store.recent(30, ["copycat", "lifted"]).catch(none),
    list ? null : store.recent(30, ["official"]).catch(none),
    store.counts(new Date(Date.now() - 86_400_000)).catch(none),
    store.recent(1000, ["copycat", "lifted"]).catch(none),
    open ? store.find(open, 1).catch(none) : null,
  ]) : [null, null, null, null, null, null, null];
  const shown = [...(rows ?? []), ...(latest ?? []), ...(flagged ?? []), ...(official ?? []), ...(picked ?? [])];
  const twinIds = [...new Set(shown.flatMap((l) => (l.verdict?.twin ? [l.verdict.twin] : [])))];
  const twins = new Map(((store && twinIds.length ? await store.byTokens(twinIds).catch(() => []) : []) as Launch[]).map((l) => [l.token, l]));
  const top = week ? mostCopied(week, new Date(Date.now() - 7 * 86_400_000).toISOString()) : [];

  const base = Object.fromEntries(Object.entries({ show: show ?? "", q: find }).filter(([, v]) => v));
  const url = (p: Record<string, string>) => { const s = new URLSearchParams({ ...base, ...p }).toString(); return s ? `/radar?${s}` : "/radar"; };
  const link = (l: Checked) => ({ href: url({ t: l.token }), o: originalOf(l, twins), open: l.token === open });
  const current = picked?.[0]?.verdict ? picked[0] : null;
  const total = counts ? counts.copycat + counts.lifted + counts.official + counts.unclear : null;

  return (
    <div className="relative min-h-screen">
      <SiteHeader here="radar" />
      <main className="mx-auto max-w-[1600px] space-y-3 px-3 pt-4 pb-16 sm:px-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight whitespace-nowrap">Copycat radar</h1>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300"><span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />Live</span>
            <span className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[11px] whitespace-nowrap text-white/60">Robinhood Chain · Pons · every 5 min</span>
          </div>
          <form action="/radar" role="search" className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg max-sm:basis-full border border-white/[0.08] bg-[#0e0e10] pl-3 focus-within:border-white/25 sm:min-w-[320px] lg:max-w-xl">
            <LuSearch aria-hidden="true" className="size-4 shrink-0 text-white/40" />
            <label htmlFor="radar-q" className="sr-only">Contract, name, ticker, X account, site or post</label>
            <input id="radar-q" name="q" defaultValue={find} maxLength={200} autoComplete="off" spellCheck={false} placeholder="Search a CA, name, ticker, @handle or site"
              className="h-full min-w-0 flex-1 bg-transparent text-base placeholder:text-white/35 focus:outline-none sm:text-[13px]" />
            <button type="submit" className={`mr-1 h-8 rounded-md bg-white px-3 text-[12px] font-semibold text-black hover:bg-white/90 ${focus}`}>Check</button>
          </form>
          <Link href="/hub/robinhood" className={`inline-flex h-10 items-center gap-2 rounded-lg border border-white/[0.08] px-3 text-[13px] text-white/70 hover:bg-white/[0.05] hover:text-white ${focus}`}><LuBell aria-hidden="true" className="size-4" />Alert me when I&apos;m copied</Link>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <nav aria-label="Filter by verdict, last 24 hours" className="scrollbar-thin flex gap-1 rounded-lg border border-white/[0.07] bg-[#0e0e10] p-1 max-sm:w-full max-sm:overflow-x-auto sm:flex-wrap">
            <Link href="/radar" aria-current={!show && !find ? "page" : undefined} className={`inline-flex h-8 shrink-0 items-center gap-2 rounded-md px-3 text-[13px] ${!show && !find ? "bg-white/[0.09] text-white" : "text-white/55 hover:text-white"} ${focus}`}>Live<span className="font-mono text-[12px] text-white/45 tabular-nums">{total ?? ""}</span></Link>
            {(["copycat", "lifted", "official", "unclear"] as const).map((c) => (
              <Link key={c} href={show === c ? "/radar" : `/radar?show=${c}`} aria-current={show === c ? "page" : undefined}
                className={`inline-flex h-8 shrink-0 items-center gap-2 rounded-md px-3 text-[13px] whitespace-nowrap ${show === c ? "bg-white/[0.09] text-white" : "text-white/55 hover:text-white"} ${focus}`}>
                <span className={`size-1.5 rounded-full ${DOT[c]}`} />{CALL_LABEL[c]}<span className="font-mono text-[12px] text-white/45 tabular-nums">{counts?.[c] ?? "–"}</span>
              </Link>
            ))}
          </nav>
          <span className="text-[12px] text-white/35">last 24 hours</span>
          {top.length > 0 && !list && <div className="min-w-0 flex-1 lg:flex lg:justify-end"><MostCopied top={top} /></div>}
        </div>

        {!store ? <p className="text-sm text-muted-foreground">The radar is not running here.</p> : list ? (
          <section aria-labelledby="results" className={`${panel} overflow-hidden`}>
            <div className="flex h-11 items-center gap-3 border-b border-white/[0.07] px-3">
              <h2 id="results" className="text-[14px] font-semibold">{find ? <>Results for &ldquo;{find}&rdquo;</> : TITLE[show!]}</h2>
              {rows && <span className="rounded bg-white/[0.06] px-1.5 font-mono text-[11px] text-white/60 tabular-nums">{rows.length}</span>}
              <Link href="/radar" className={`ml-auto inline-flex min-h-9 items-center rounded px-2 text-[12px] text-white/50 hover:bg-white/[0.06] hover:text-white ${focus}`}>Back to live</Link>
            </div>
            {rows?.length ? <ul className="grid md:grid-cols-2 xl:grid-cols-3">{rows.map((l) => <Row key={l.token} l={l} {...link(l)} />)}</ul>
              : <p className="px-3 py-6 text-[13px] text-white/50">{find ? <>No launch the radar checked matches that. It reads Pons launches of the last two days. <Link className="underline underline-offset-2 hover:text-white" href={`/check?q=${encodeURIComponent(find)}`}>Run a brand check on it</Link>.</> : "Nothing here yet. New launches are checked every 5 minutes."}</p>}
          </section>
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            <Column title="Just launched" Icon={LuSparkles} n={total} rows={latest ?? []} more="/radar?show=all" link={link} />
            <Column title="Flagged" Icon={LuShieldAlert} n={counts ? counts.copycat + counts.lifted : null} rows={flagged ?? []} more="/radar?show=flagged" link={link} className="max-md:order-first" />
            <Column title="Official" Icon={LuShieldCheck} n={counts?.official ?? null} rows={official ?? []} more="/radar?show=official" link={link} />
          </div>
        )}

        <p className="max-w-3xl pt-2 text-[12px] text-white/40">
          A flag is not proof. An Official launch gets its page on the <Link className="underline underline-offset-2 hover:text-white" href="/hub/robinhood">Official Hub</Link> right away, for the team to claim; it joins the directory once it clears the activity bar. Every brand on the Hub is compared with each new launch, by name and by its X profile picture.
        </p>
      </main>
      <SiteFooter />
      {current && <Panel l={current} o={originalOf(current, twins)} close={url({})} />}
      <RefreshEvery seconds={60} />
    </div>
  );
}
