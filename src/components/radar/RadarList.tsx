"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LuArrowUpRight, LuBell, LuEqual, LuGlobe, LuSearch, LuX } from "react-icons/lu";
import { SiX } from "react-icons/si";
import CopyCa from "@/components/chain-hub/CopyCa";

type Call = "copycat" | "lifted" | "official" | "unclear";
/** What a flagged launch copied: an earlier launch's logo, a brand's X picture, or a Hub brand's name. */
export type Original = { logo: string | null; label: string; href: string; external: boolean };
/** A checked launch, read for the page by the server: everything the row and the panel show. */
export type Item = {
  token: string; name: string; symbol: string; logo: string | null; x: string | null; site: string | null; at: string;
  call: Call; label: string; text: string; reason: string; original: Original | null; hub: string | null; pons: string;
};
export type Stat = { call: Call; label: string; n: number | null };
export type Top = { name: string; copies: number; href: string; external: boolean };
export type Show = "flagged" | "all" | Call;

const MATCH: Record<Show, Call[]> = { flagged: ["copycat", "lifted"], copycat: ["copycat"], lifted: ["lifted"], official: ["official"], unclear: ["unclear"], all: ["copycat", "lifted", "official", "unclear"] };
const TABS: [Show, string][] = [["flagged", "Flagged"], ["official", "Official"], ["all", "All"]];
/** One color per verdict: the badge, the ring round the logo, the dot in the count. */
const BADGE: Record<Call, string> = { copycat: "bg-rose-600 text-white", lifted: "bg-amber-400 text-black", official: "bg-emerald-950 text-emerald-300 ring-1 ring-emerald-500/50", unclear: "text-muted-foreground ring-1 ring-white/20" };
const RING: Record<Call, string> = { copycat: "ring-rose-400/70", lifted: "ring-amber-300/70", official: "ring-emerald-400/70", unclear: "ring-white/15" };
const DOT: Record<Call, string> = { copycat: "bg-rose-400", lifted: "bg-amber-300", official: "bg-emerald-400", unclear: "bg-white/45" };
/** The badge carries its own color, so its dot only shows on the quiet calls. */
const BADGE_DOT: Record<Call, string> = { copycat: "bg-white", lifted: "bg-black", official: "bg-emerald-400", unclear: "bg-white/45" };
const focus = "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
const GRID = "grid-cols-[40px_minmax(0,1fr)_auto] @2xl:grid-cols-[44px_minmax(0,1fr)_48px_132px_minmax(0,1.6fr)_104px]";
const PAGE = 60;

const ago = (iso: string, now: number) => {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  return m < 1 ? "now" : m < 60 ? `${m}m` : m < 2880 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};

function Logo({ src, alt, size, className = "" }: { src: string | null; alt: string; size: number; className?: string }) {
  const box = `shrink-0 overflow-hidden rounded-md bg-white/[0.06] object-cover text-[0px] ${className}`; // text-[0px]: a broken picture shows no alt text spilling out
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt={alt} width={size} height={size} loading="lazy" referrerPolicy="no-referrer" className={box} style={{ width: size, height: size }} /> : <span aria-hidden="true" className={box} style={{ width: size, height: size }} />;
}
function Mark({ o, size }: { o: Original; size: number }) {
  return o.logo ? <Logo src={o.logo} alt={`${o.label} logo`} size={size} className="ring-1 ring-emerald-400/60" />
    : <span className="grid shrink-0 place-items-center rounded-md bg-emerald-500/10 font-mono text-[10px] text-emerald-300 ring-1 ring-emerald-400/50" style={{ width: size, height: size }}>{o.label.replace(/^[@$]/, "").slice(0, 3)}</span>;
}
const Badge = ({ call, label, className = "" }: { call: Call; label: string; className?: string }) => (
  <span className={`inline-flex h-6 shrink-0 items-center gap-1.5 rounded-sm px-2 text-xs font-semibold whitespace-nowrap ${BADGE[call]} ${className}`}><span aria-hidden="true" className={`size-1.5 rounded-full ${BADGE_DOT[call]}`} />{label}</span>
);

const iconLink = "relative z-10 grid size-8 place-items-center rounded-md text-muted-foreground transition hover:bg-white/[0.08] hover:text-foreground " + focus;
/** One launch: the whole row opens the panel; the small links on a wide row go out. */
function Row({ i, open, now, onOpen }: { i: Item; open: boolean; now: number; onOpen: (e: HTMLElement) => void }) {
  const fresh = now - Date.parse(i.at) < 10 * 60_000, o = i.original;
  return (
    <li className={`relative grid ${GRID} items-center gap-x-3 gap-y-1 border-b border-l-2 border-b-border px-3 py-2.5 transition-colors hover:bg-white/[0.04] @2xl:py-2 ${open ? "border-l-foreground bg-white/[0.06]" : "border-l-transparent"}`}>
      <Logo src={i.logo} alt="" size={40} className={`row-span-2 ring-2 @2xl:row-span-1 ${RING[i.call]}`} />
      <p className="flex min-w-0 items-baseline gap-1.5">
        <button type="button" aria-expanded={open} onClick={(e) => onOpen(e.currentTarget)} className={`min-w-0 truncate text-left text-sm font-semibold tracking-tight after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring focus-visible:outline-none`}>{i.name || i.symbol}</button>
        <span className="truncate font-mono text-xs text-muted-foreground">{i.symbol}</span>
      </p>
      <span className={`font-mono text-xs tabular-nums @2xl:text-right ${fresh ? "text-emerald-300" : "text-muted-foreground"}`}>{ago(i.at, now)}</span>
      <div className="col-span-2 col-start-2 flex min-w-0 items-center gap-2 @2xl:contents">
        <Badge call={i.call} label={i.label} />
        <span className="flex min-w-0 items-center gap-2 text-[13px] text-muted-foreground">
          {o && <Mark o={o} size={20} />}
          <span className="truncate">{i.reason}</span>
        </span>
      </div>
      <span className="hidden items-center justify-end @2xl:flex">
        {i.x && <a className={iconLink} href={`https://x.com/${i.x}`} rel="noopener noreferrer nofollow" target="_blank" aria-label={`@${i.x} on X`}><SiX aria-hidden="true" className="size-3.5" /></a>}
        {i.site && <a className={iconLink} href={i.site} rel="noopener noreferrer nofollow" target="_blank" aria-label={`${i.name || i.symbol} website`}><LuGlobe aria-hidden="true" className="size-4" /></a>}
        <a className={iconLink} href={i.pons} rel="noopener noreferrer" target="_blank" aria-label={`${i.name || i.symbol} on Pons`}><LuArrowUpRight aria-hidden="true" className="size-4" /></a>
      </span>
    </li>
  );
}

/** The open launch: both logos large, the reason, and where to go next. */
function Panel({ i, now, close }: { i: Item; now: number; close: () => void }) {
  const o = i.original, a = "inline-flex min-h-11 items-center gap-1.5 rounded-sm bg-white/[0.08] px-3 text-sm font-medium transition hover:bg-white/[0.14] " + focus, shut = useRef<HTMLButtonElement>(null);
  useEffect(() => shut.current?.focus(), [i.token]);
  return (
    <>
      <button type="button" aria-label="Close" tabIndex={-1} onClick={close} className="fixed inset-0 z-40 bg-black/60 lg:hidden" />
      <aside aria-labelledby="panel-title" className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-lg border border-border bg-card p-5 shadow-2xl lg:inset-x-auto lg:top-20 lg:right-4 lg:bottom-4 lg:w-[400px] lg:rounded-lg">
        <div className="flex items-start gap-3">
          <Logo src={i.logo} alt="" size={44} className={`ring-2 ${RING[i.call]}`} />
          <div className="min-w-0 flex-1">
            <p id="panel-title" className="truncate font-heading text-xl font-extrabold tracking-tight">{i.name || i.symbol}</p>
            <p className="font-mono text-xs text-muted-foreground">{i.symbol} · {ago(i.at, now)} ago</p>
          </div>
          <button ref={shut} type="button" onClick={close} aria-label="Close" className={`grid size-11 shrink-0 place-items-center rounded-sm bg-white/[0.08] hover:bg-white/[0.14] ${focus}`}><LuX aria-hidden="true" className="size-4" /></button>
        </div>
        {o && (
          <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-md bg-black/40 p-4">
            <figure className="flex flex-col items-center gap-2">
              <Logo src={i.logo} alt={`${i.name || i.symbol} logo`} size={112} className="ring-2 ring-rose-400/70" />
              <figcaption className="text-xs text-muted-foreground">This launch</figcaption>
            </figure>
            <LuEqual aria-label="same as" className="size-6 text-[#ff6b35]" />
            <figure className="flex flex-col items-center gap-2">
              <Mark o={o} size={112} />
              <figcaption className="text-xs text-muted-foreground">{o.label}</figcaption>
            </figure>
          </div>
        )}
        <p className="mt-5"><Badge call={i.call} label={i.label} /></p>
        <p className="mt-2 text-sm leading-relaxed text-foreground/90">{i.text}</p>
        <div className="mt-4"><CopyCa ca={i.token} accent="#ff6b35" /></div>
        <div className="mt-3 flex flex-wrap gap-2">
          {o && (o.external ? <a className={a} href={o.href} rel="noopener noreferrer nofollow" target="_blank">See {o.label}<LuArrowUpRight aria-hidden="true" className="size-3.5" /></a> : <Link className={a} href={o.href}>{o.label}&apos;s Hub page</Link>)}
          {i.hub && <Link className={a} href={i.hub}>Its Hub page</Link>}
          <a className={a} href={i.pons} rel="noopener noreferrer" target="_blank">On Pons<LuArrowUpRight aria-hidden="true" className="size-3.5" /></a>
          {i.x && <a className={a} href={`https://x.com/${i.x}`} rel="noopener noreferrer nofollow" target="_blank">@{i.x}<LuArrowUpRight aria-hidden="true" className="size-3.5" /></a>}
          {(i.call === "copycat" || i.call === "lifted") && <Link className={a} href="/watch">Report it</Link>}
        </div>
        <p className="mt-5 text-xs leading-relaxed text-muted-foreground">A flag is not proof. A team can post its contract after launch, and Lumeo reads only the bio of the X account and the home page of the site a launch lists.</p>
      </aside>
    </>
  );
}

/** One height, radius, border and type for every control: tabs, switch, search, link and chips. */
const ctl = "h-11 rounded-sm border border-border text-sm font-medium transition-colors";
const tone = (on: boolean) => (on ? "bg-foreground text-background" : "bg-card text-muted-foreground hover:bg-white/[0.08] hover:text-foreground");

export default function RadarList({ items, stats, top, start, find, openToken, now: serverNow }: { items: Item[]; stats: Stat[]; top: Top[]; start: Show; find: string; openToken: string | null; now: number }) {
  const [view, setView] = useState<Show>(start), [q, setQ] = useState(find), [fresh, setFresh] = useState(false), [open, setOpen] = useState(openToken);
  const [limit, setLimit] = useState(PAGE), [now, setNow] = useState(serverNow), opener = useRef<HTMLElement | null>(null), box = useRef<HTMLInputElement>(null);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  // The view and the open launch live in the address, so a link shares them; the search box stays out of it (a reload would send it to the server).
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    view === "all" ? p.delete("show") : p.set("show", view);
    open ? p.set("t", open) : p.delete("t");
    window.history.replaceState(null, "", p.size ? `?${p}` : window.location.pathname);
  }, [view, open]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
      if (e.key === "/" && !typing) { e.preventDefault(); box.current?.focus(); }
      if (e.key === "Escape" && open) close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const close = () => { setOpen(null); opener.current?.focus(); };
  const pick = (v: Show) => { setView(v); setLimit(PAGE); };

  const needle = q.trim().toLowerCase().replace(/^[$@]/, "");
  const rows = items.filter((i) => MATCH[view].includes(i.call) && (!fresh || now - Date.parse(i.at) < 3_600_000)
    && (!needle || `${i.name} ${i.symbol} ${i.token} ${i.x ?? ""} ${i.site ?? ""}`.toLowerCase().includes(needle)));
  const current = items.find((i) => i.token === open) ?? null;
  const flagged = stats.filter((s) => s.call === "copycat" || s.call === "lifted").reduce((n, s) => n + (s.n ?? 0), 0);
  const filtered = view !== "all" || fresh || needle !== "";

  return (
    <>
      {/* An open panel sits on the right of a wide screen: the page leaves it room instead of hiding behind it. */}
      <div className={`space-y-3 ${current ? "lg:pr-104" : ""}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-heading text-2xl font-extrabold tracking-tight whitespace-nowrap">Copycat radar</h1>
          <span className="inline-flex items-center gap-1.5 rounded-sm bg-emerald-950 px-2 py-0.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/50"><span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />Live</span>
          <span className="text-xs text-muted-foreground">Robinhood Chain · Pons · checked every 5 min</span>
        </div>
        <Link href="/hub/robinhood" className={`${ctl} ${tone(false)} inline-flex items-center gap-2 px-4 sm:ml-auto ${focus}`}><LuBell aria-hidden="true" className="size-4" />Alert me when I&apos;m copied</Link>
      </div>

      <div role="group" aria-label="Launches of the last 24 hours, by verdict" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map((s) => (
          <button key={s.call} type="button" aria-pressed={view === s.call} onClick={() => pick(view === s.call ? "all" : s.call)}
            className={`flex min-h-20 flex-col justify-center gap-1 rounded-sm border px-4 py-3 text-left transition-colors ${view === s.call ? "border-foreground bg-white/[0.08]" : "border-border bg-card hover:bg-white/[0.06]"} ${focus}`}>
            <span className="flex items-center gap-2 text-xs font-medium tracking-wider text-muted-foreground uppercase"><span aria-hidden="true" className={`size-2 shrink-0 ${DOT[s.call]}`} />{s.label}</span>
            <span className="font-heading text-3xl leading-none font-extrabold tracking-tight tabular-nums">{s.n ?? "–"}</span>
          </button>
        ))}
      </div>
      <p className="-mt-1.5 hidden text-xs text-muted-foreground sm:block">Counts are the last 24 hours. Tap one to filter.</p>

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Show" className="flex h-11 divide-x divide-border overflow-hidden rounded-sm bg-card outline -outline-offset-1 outline-border">
          {TABS.map(([v, label]) => <button key={v} type="button" aria-pressed={view === v} onClick={() => pick(v)} className={`inline-flex h-full items-center gap-2 px-4 text-sm font-medium transition-colors ${tone(view === v)} ${focus} focus-visible:ring-inset`}>{label}{v === "flagged" && <span className={`font-mono tabular-nums ${view === "flagged" ? "text-background/70" : "text-muted-foreground"}`}>{flagged}</span>}</button>)}
        </div>
        <button type="button" aria-pressed={fresh} onClick={() => setFresh(!fresh)} className={`${ctl} ${tone(fresh)} px-4 ${focus}`}>Last hour</button>
        <form action="/radar" role="search" className="flex h-11 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-sm bg-card pl-3 outline -outline-offset-1 outline-border focus-within:outline-white/40 max-sm:basis-full sm:min-w-64">
          <LuSearch aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <label htmlFor="radar-q" className="sr-only">Filter by name, ticker or contract. Press Enter to search older launches, an X account or a site.</label>
          <input ref={box} id="radar-q" name="q" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} maxLength={200} autoComplete="off" spellCheck={false} placeholder="Name or contract"
            className="h-full min-w-0 flex-1 bg-transparent text-base placeholder:text-muted-foreground focus:outline-none sm:text-sm" />
          <kbd aria-hidden="true" className="hidden rounded border border-border px-1.5 font-mono text-xs text-muted-foreground sm:block">/</kbd>
          <button type="submit" className={`self-stretch bg-foreground px-4 text-sm font-medium text-background hover:opacity-90 ${focus}`}>Search</button>
        </form>
      </div>

      {top.length > 0 && (
        <section aria-labelledby="most-copied" className="scrollbar-thin flex min-w-0 items-center gap-2 overflow-x-auto py-1">
          <h2 id="most-copied" className="shrink-0 pr-1 text-sm text-muted-foreground">Most copied · 7d</h2>
          {top.map((c) => {
            const inner = <><span className="truncate">{c.name}</span><span className="font-mono text-rose-300 tabular-nums">{c.copies}</span></>, cls = `${ctl} ${tone(false)} inline-flex max-w-64 shrink-0 items-center gap-2 px-4 ${focus}`;
            return c.external ? <a key={c.href} className={cls} href={c.href} rel="noopener noreferrer nofollow" target="_blank">{inner}</a> : <Link key={c.href} className={cls} href={c.href}>{inner}</Link>;
          })}
        </section>
      )}

      <section aria-label="Launches" className="@container overflow-hidden rounded-sm border border-border bg-card">
        <div className="flex min-h-11 items-center gap-3 border-b border-border px-3 text-xs text-muted-foreground">
          <span aria-live="polite" className="font-mono tabular-nums">{rows.length} {rows.length === 1 ? "launch" : "launches"}</span>
          {filtered && <button type="button" onClick={() => { setView("all"); setFresh(false); setQ(""); }} className={`ml-auto min-h-11 rounded px-2 hover:bg-white/[0.06] hover:text-foreground ${focus}`}>Clear filters</button>}
        </div>
        <div aria-hidden="true" className={`hidden ${GRID} gap-x-3 border-b border-border px-3 py-2 text-xs font-medium tracking-wider text-muted-foreground uppercase @2xl:grid`}>
          <span /><span>Launch</span><span className="text-right">Age</span><span>Call</span><span>Reason</span><span />
        </div>
        {rows.length ? (
          <ul>{rows.slice(0, limit).map((i) => <Row key={i.token} i={i} open={i.token === open} now={now} onOpen={(el) => { opener.current = el; setOpen(i.token); }} />)}</ul>
        ) : (
          <p className="px-3 py-8 text-sm text-muted-foreground">
            {items.length ? "No launch here matches these filters. " : "Nothing here yet. New launches are checked every 5 minutes. "}
            {needle && <>Press Search to look through older launches, or <Link className="text-foreground underline underline-offset-2" href={`/check?q=${encodeURIComponent(q.trim())}`}>run a brand check on it</Link>.</>}
          </p>
        )}
        {rows.length > limit && <button type="button" onClick={() => setLimit(limit + PAGE)} className={`min-h-11 w-full text-sm text-muted-foreground hover:bg-white/[0.05] hover:text-foreground ${focus}`}>Show {Math.min(PAGE, rows.length - limit)} more</button>}
      </section>
      </div>
      {current && <Panel i={current} now={now} close={close} />}
    </>
  );
}
