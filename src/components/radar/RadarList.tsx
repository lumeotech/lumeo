"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { LuArrowUpRight, LuBell, LuCheck, LuCopy, LuEqual, LuSearch, LuX } from "react-icons/lu";
import { writeClipboard } from "@/components/ContractAddress";
import { CRON_MINUTES } from "@/lib/cron";

type Call = "copycat" | "lifted" | "official" | "unclear";
/** What a flagged launch copied: an earlier launch, a Hub brand, or an X account whose picture it borrowed. */
export type Original = { kind: "launch" | "brand" | "account"; logo: string | null; label: string; name: string; token: string | null; x: string | null; site: string | null; href: string; external: boolean };
/** A checked launch, read for the page by the server: everything the card and the case file show. */
export type Item = {
  token: string; name: string; symbol: string; logo: string | null; x: string | null; site: string | null; at: string;
  call: Call; label: string; text: string; reason: string; original: Original | null; hub: string | null; pons: string;
  /** The key of what it copied in the most-copied list (a Hub brand's contract or "@account"), or null. */
  of: string | null;
};
export type Stat = { call: Call; label: string; n: number | null };
export type Top = { key: string; name: string; copies: number; logo: string | null };
export type Show = "flagged" | "all" | Call;

const MATCH: Record<Show, Call[]> = { flagged: ["copycat", "lifted"], copycat: ["copycat"], lifted: ["lifted"], official: ["official"], unclear: ["unclear"], all: ["copycat", "lifted", "official", "unclear"] };
/** One small corner for every control and picture, never a capsule. Surfaces are told apart by tone and space, not by boxes. */
const R = "rounded-[5px]";
/** One marker per call: a color square beside the words (the words carry the meaning, the color only helps). */
const SQUARE: Record<Call, string> = { copycat: "bg-rose-500", lifted: "bg-amber-400", official: "bg-emerald-400", unclear: "bg-zinc-400" };
/** The call as a very faint fill under a flagged card (a tint, never a line); quiet calls keep the plain surface. */
const TINT: Record<Call, string> = { copycat: "bg-rose-500/[0.07] group-hover:bg-rose-500/[0.11]", lifted: "bg-amber-400/[0.06] group-hover:bg-amber-400/[0.1]", official: "bg-white/[0.035] group-hover:bg-white/[0.06]", unclear: "bg-white/[0.035] group-hover:bg-white/[0.06]" };
const RING: Record<Call, string> = { copycat: "ring-rose-400/70", lifted: "ring-amber-300/70", official: "ring-emerald-400/70", unclear: "ring-white/15" };
const focus = "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
const PAGE = 24;

const ago = (iso: string, now: number) => {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  return m < 1 ? "now" : m < 60 ? `${m}m` : m < 2880 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};
const short = (t: string) => `${t.slice(0, 6)}…${t.slice(-4)}`;
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

/** A launch's picture; a missing or broken one leaves the first letters of the name on a quiet tile. `fluid` sizes it by its class. */
function Logo({ src, name, size, fluid, className = "", onFail }: { src: string | null; name: string; size: number; fluid?: boolean; className?: string; onFail?: () => void }) {
  const [bad, setBad] = useState(false), img = useRef<HTMLImageElement>(null);
  useEffect(() => { if (bad) onFail?.(); }, [bad, onFail]);
  // A picture that already failed before the page woke up fires no error any more: look at it once.
  useEffect(() => { setBad(!!img.current?.complete && img.current.naturalWidth === 0); }, [src]);
  const box = `shrink-0 overflow-hidden ${R} bg-white/[0.06] object-cover ${className}`, st = fluid ? undefined : { width: size, height: size };
  // eslint-disable-next-line @next/next/no-img-element
  if (src && !bad) return <img ref={img} src={src} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} className={box} style={st} />;
  return <span aria-hidden="true" className={`${box} grid place-items-center font-heading font-bold text-white/45`} style={{ ...st, fontSize: Math.max(12, size / 4) }}>{name.replace(/^[@$]/, "").slice(0, 2).toUpperCase()}</span>;
}

/** One launch as a picture first: the copy and what it copied side by side, then its name and the reason. */
function Card({ i, now, onPick }: { i: Item; now: number; onPick: (e: HTMLElement) => void }) {
  const o = i.original, fresh = now - Date.parse(i.at) < 10 * 60_000, tile = "aspect-square w-full transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100";
  return (
    <li>
      <button type="button" onClick={(e) => onPick(e.currentTarget)} className={`group block w-full text-left ${R} ${focus} focus-visible:ring-offset-4 focus-visible:ring-offset-background`}>
        <span className={`grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 ${R} ${TINT[i.call]} p-3 transition-colors`}>
          <Logo src={i.logo} name={i.name || i.symbol} size={200} fluid className={tile} />
          <LuEqual aria-hidden="true" className={`size-4 ${o ? "text-[#ff6b35]" : "invisible"}`} />
          {o ? <Logo src={o.logo} name={o.name} size={200} fluid className={tile} />
            : <span className={`grid aspect-square w-full place-items-center ${R} bg-white/[0.04] p-3 text-center text-sm leading-snug text-muted-foreground`}>{i.reason}</span>}
        </span>
        <span className="mt-4 flex items-baseline gap-2 px-1">
          <span className="min-w-0 truncate font-heading text-lg leading-tight font-bold tracking-tight">{i.name || i.symbol}</span>
          <span className="truncate font-mono text-xs text-muted-foreground">{i.symbol}</span>
          <span className={`ml-auto shrink-0 font-mono text-xs tabular-nums ${fresh ? "text-emerald-300" : "text-muted-foreground"}`}>{ago(i.at, now)}</span>
        </span>
        <span className="mt-1 flex items-center gap-2 px-1 text-sm text-muted-foreground"><span aria-hidden="true" className={`size-2 shrink-0 ${SQUARE[i.call]}`} /><span className="sr-only">{i.label}: </span><span className="truncate">{o ? i.reason : i.label}</span></span>
      </button>
    </li>
  );
}

/** A label and its value on one quiet line; the whole line is the link or the copy button. */
const line = `flex min-h-11 w-full items-center gap-3 ${R} px-3 text-left text-sm transition-colors hover:bg-white/[0.06] ${focus}`;
const key = "w-16 shrink-0 text-xs text-muted-foreground max-sm:hidden";
const out = { rel: "noopener noreferrer nofollow", target: "_blank" } as const;
function Prop({ k, v, href, ext }: { k: string; v: string; href: string; ext?: boolean }) {
  const inner = <><span className={key}>{k}</span><span className="min-w-0 flex-1 truncate">{v}</span><LuArrowUpRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" /></>;
  return ext ? <a className={line} href={href} {...out}>{inner}</a> : href.startsWith("/") ? <Link className={line} href={href}>{inner}</Link> : <a className={line} href={href} target="_blank" rel="noopener noreferrer">{inner}</a>;
}
function Contract({ ca }: { ca: string }) {
  const [done, setDone] = useState<boolean | null>(null);
  return (
    <button type="button" aria-label={`Copy contract ${ca}`} onClick={async () => { setDone(await writeClipboard(ca)); setTimeout(() => setDone(null), 1800); }} className={line}>
      <span className={key}>Contract</span><span className="min-w-0 flex-1 truncate font-mono text-[13px]">{short(ca)}</span>
      <span aria-live="polite" className="flex shrink-0 items-center gap-1 text-xs font-semibold text-[#ff6b35]">{done ? <><LuCheck aria-hidden="true" />Copied</> : done === false ? "Select to copy" : <LuCopy aria-label="Copy" />}</span>
    </button>
  );
}

/** One half of the pair: the role, a big picture, the name and the places to check it. */
function Side({ role, logo, name, sub, ring, children }: { role: string; logo: string | null; name: string; sub?: string; ring: string; children: React.ReactNode }) {
  return (
    <figure className="flex min-w-0 flex-col gap-3">
      <figcaption className="text-xs font-medium tracking-wider text-muted-foreground uppercase">{role}</figcaption>
      <Logo src={logo} name={name} size={240} fluid className={`aspect-square w-full ring-2 ${ring}`} />
      <div className="min-w-0">
        <p className="line-clamp-2 font-heading text-lg leading-tight font-extrabold tracking-tight break-words">{name}</p>
        {sub && <p className="truncate font-mono text-xs text-muted-foreground">{sub}</p>}
      </div>
      <div className="-mx-3 flex flex-col">{children}</div>
    </figure>
  );
}

const headline = (i: Item) => {
  const o = i.original;
  if (i.call === "copycat") return o?.kind === "brand" ? <>Uses <em>{o.name}</em>&rsquo;s name</> : <>Copy of <em>{o?.name ?? "an earlier launch"}</em></>;
  if (i.call === "lifted") return <>Borrows <em>{o?.name ?? "an account"}</em>&rsquo;s logo</>;
  return i.call === "official" ? <>An <em>official</em> launch</> : <>Not <em>confirmed</em> yet</>;
};

/** The case file of one launch: the verdict as a headline, the pair side by side, then the facts. */
function CaseFile({ i, now, onClose }: { i: Item; now: number; onClose: () => void }) {
  const o = i.original, flagged = i.call === "copycat" || i.call === "lifted";
  const shut = useRef<HTMLButtonElement>(null);
  useEffect(() => shut.current?.focus(), [i.token]);
  const mine = <>
    {i.x && <Prop k="X" v={`@${i.x}`} href={`https://x.com/${i.x}`} ext />}
    {i.site && <Prop k="Site" v={host(i.site)} href={i.site} ext />}
    <Prop k="Pons" v="Open launch" href={i.pons} />
    <Contract ca={i.token} />
    {i.hub && <Prop k="Hub" v="Its page" href={i.hub} />}
  </>;
  return (
    <div className="space-y-6">
      <div className="flex min-h-11 items-center gap-3 text-xs text-muted-foreground">
        <span aria-hidden="true" className={`size-2 ${SQUARE[i.call]}`} /><span className="font-semibold text-foreground">{i.label}</span><span className="min-w-0 truncate font-mono">{ago(i.at, now)} ago</span>
        {flagged && <Link className={`${line} !w-auto ml-auto shrink-0 whitespace-nowrap bg-white/[0.08] font-medium`} href="/watch">Report it</Link>}
        <button ref={shut} type="button" onClick={onClose} aria-label="Close" className={`${flagged ? "" : "ml-auto "}grid size-11 place-items-center ${R} bg-white/[0.08] hover:bg-white/[0.14] ${focus}`}><LuX aria-hidden="true" className="size-4" /></button>
      </div>
      <div className="space-y-3">
        <h2 id="case-title" className="font-heading text-4xl leading-[1.05] font-extrabold tracking-tight break-words [&_em]:text-sunset [&_em]:not-italic">{headline(i)}</h2>
        <p className="text-[15px] leading-relaxed text-muted-foreground">{i.text}</p>
      </div>
      {o ? (
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-x-3">
          <Side role="This launch" logo={i.logo} name={i.name || i.symbol} sub={i.symbol} ring={RING[i.call]}>{mine}</Side>
          <LuEqual aria-label="same as" className="mt-24 size-6 text-[#ff6b35]" />
          <Side role="Original" logo={o.logo} name={o.name} sub={o.kind === "launch" ? o.label : o.kind === "brand" ? "Hub brand" : "X account"} ring="ring-emerald-400/60">
            {o.x && <Prop k="X" v={`@${o.x}`} href={`https://x.com/${o.x}`} ext />}
            {o.site && <Prop k="Site" v={host(o.site)} href={o.site} ext />}
            {o.kind === "launch" ? <Prop k="Pons" v="Open launch" href={o.href} ext /> : o.kind === "brand" ? <Prop k="Hub" v="Its page" href={o.href} /> : null}
            {o.token && o.kind === "launch" && <Contract ca={o.token} />}
          </Side>
        </div>
      ) : (
        <Side role="Launch" logo={i.logo} name={i.name || i.symbol} sub={i.symbol} ring={RING[i.call]}>{mine}</Side>
      )}
    </div>
  );
}

/** The radar runs on the worker's cron, on the clock: the time left to the next run. */
const ROUND = CRON_MINUTES * 60_000;
function NextCheck() {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => { const tick = () => setLeft(ROUND - (Date.now() % ROUND)); tick(); const t = setInterval(tick, 1000); return () => clearInterval(t); }, []);
  if (left === null) return <span>every {CRON_MINUTES} min</span>;
  const sec = Math.ceil(left / 1000);
  return <span>next check <span className="tabular-nums text-foreground">{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}</span></span>;
}

/** The newest flagged launch the page loaded, big: its verdict and the pair. The whole block opens its case file. A pair
 *  that does not show (a picture fails to load) calls onBroken, and the page moves on to the next one. */
function LatestCatch({ i, now, onPick, onBroken }: { i: Item; now: number; onPick: (el: HTMLElement) => void; onBroken: () => void }) {
  const o = i.original, tile = "aspect-square w-full max-w-44 transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100";
  return (
    <section aria-label="Latest catch">
      <button type="button" onClick={(e) => onPick(e.currentTarget)} className={`group grid w-full items-center gap-6 ${R} ${TINT[i.call]} p-5 text-left transition-colors sm:p-7 md:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] ${focus}`}>
        <span className="min-w-0 space-y-3">
          <span className="flex items-center gap-2 text-xs font-medium tracking-wider text-muted-foreground uppercase"><span aria-hidden="true" className={`size-2 ${SQUARE[i.call]}`} />Latest catch<span className="font-mono tracking-normal normal-case">· {i.label} · {ago(i.at, now)} ago</span></span>
          <span className="block font-heading text-3xl leading-[1.05] font-extrabold tracking-tight break-words sm:text-4xl [&_em]:text-sunset [&_em]:not-italic">{headline(i)}</span>
          <span className="block max-w-xl text-[15px] leading-relaxed text-muted-foreground">{i.text}</span>
          <span className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-foreground underline decoration-white/30 underline-offset-4 group-hover:decoration-foreground">Open the case file<LuArrowUpRight aria-hidden="true" className="size-4" /></span>
        </span>
        {o && (
          <span className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
            <span className="flex flex-col items-center gap-2"><Logo src={i.logo} name={i.name || i.symbol} size={176} fluid className={tile} onFail={onBroken} /><span className="w-full truncate text-center text-xs text-muted-foreground">{i.name || i.symbol}</span></span>
            <LuEqual aria-hidden="true" className="size-5 text-[#ff6b35]" />
            <span className="flex flex-col items-center gap-2"><Logo src={o.logo} name={o.name} size={176} fluid className={tile} onFail={onBroken} /><span className="w-full truncate text-center text-xs text-muted-foreground">{o.name} · original</span></span>
          </span>
        )}
      </button>
    </section>
  );
}

/** The live trace: every launch the radar saw, newest first, whatever the filters say. The ones that came in since the page opened are marked. */
function Trace({ items, seen, now, onPick, max, className }: { items: Item[]; seen: Set<string>; now: number; onPick: (i: Item, el: HTMLElement) => void; max: number; className: string }) {
  const list = [...items].sort((a, b) => b.at.localeCompare(a.at)).slice(0, max), fresh = list.filter((i) => !seen.has(i.token)).length;
  return (
    <aside aria-label="Live trace" className={`flex-col ${className}`}>
      <div className="flex min-h-14 items-center gap-3 px-4">
        <span aria-hidden="true" className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping bg-emerald-400 opacity-60 motion-reduce:hidden" /><span className="relative inline-flex size-2 bg-emerald-400" /></span>
        <h2 className="font-heading text-base font-extrabold tracking-tight">Live trace</h2>
        <span aria-live="polite" className="ml-auto font-mono text-xs text-muted-foreground">{fresh ? <><span className="text-emerald-300">{fresh} new</span> · </> : null}<NextCheck /></span>
      </div>
      <ol className="scrollbar-thin relative min-h-0 flex-1 overflow-y-auto pb-2">
        {list.map((i) => {
          const isNew = !seen.has(i.token);
          return (
            <li key={i.token} className={`${isNew ? "animate-in fade-in slide-in-from-top-2 duration-500 motion-reduce:animate-none" : ""}`}>
              <button type="button" onClick={(e) => onPick(i, e.currentTarget)} className={`grid min-h-14 w-full grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2 text-left transition-colors hover:bg-white/[0.05] ${focus} focus-visible:ring-inset ${isNew ? "bg-emerald-400/[0.06]" : ""}`}>
                <Logo src={i.logo} name={i.name || i.symbol} size={32} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold tracking-tight">{i.name || i.symbol}</span>
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><span aria-hidden="true" className={`size-1.5 shrink-0 ${SQUARE[i.call]}`} /><span className="truncate">{i.label}</span></span>
                </span>
                <span className={`font-mono text-xs tabular-nums ${isNew ? "text-emerald-300" : "text-muted-foreground"}`}>{ago(i.at, now)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}

const tab = (on: boolean) => `inline-flex h-11 shrink-0 items-center gap-2 border-b-2 px-0.5 text-sm font-medium whitespace-nowrap transition-colors ${on ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"} ${focus} ${R}`;
const quiet = `inline-flex h-11 shrink-0 items-center ${R} px-3 text-sm font-medium whitespace-nowrap transition-colors ${focus}`;

export default function RadarList({ items, stats, top, start, find, openToken, now: serverNow, note }: { items: Item[]; stats: Stat[]; top: Top[]; start: Show; find: string; openToken: string | null; now: number; note?: React.ReactNode }) {
  const [view, setView] = useState<Show>(start), [q, setQ] = useState(find), [fresh, setFresh] = useState(false), [open, setOpen] = useState(openToken), [byOriginal, setBy] = useState(false);
  const [seen] = useState(() => new Set(items.map((i) => i.token))), [limit, setLimit] = useState(PAGE), [now, setNow] = useState(serverNow), opener = useRef<HTMLElement | null>(null), box = useRef<HTMLInputElement>(null);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  const home: Show = find ? "all" : "flagged";
  // The view and the open launch live in the address, so a link shares them; the search box stays out of it (a reload would send it to the server).
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    view === home ? p.delete("show") : p.set("show", view);
    open ? p.set("t", open) : p.delete("t");
    window.history.replaceState(null, "", p.size ? `?${p}` : window.location.pathname);
  }, [view, open, home]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
      if (e.key === "/" && !typing) { e.preventDefault(); box.current?.focus(); }
      if (e.key === "Escape" && open) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const close = () => { setOpen(null); opener.current?.focus(); };
  const pick = (v: Show) => { setView(v); setLimit(PAGE); };
  const group = (on: boolean) => { setBy(on); if (on && (view === "official" || view === "unclear")) setView("flagged"); setLimit(PAGE); };

  const needle = q.trim().toLowerCase().replace(/^[$@]/, "");
  const rows = items.filter((i) => MATCH[view].includes(i.call) && (!fresh || now - Date.parse(i.at) < 3_600_000) && (!byOriginal || i.original)
    && (!needle || `${i.name} ${i.symbol} ${i.token} ${i.x ?? ""} ${i.site ?? ""}`.toLowerCase().includes(needle)));
  // Copies under the original they copied, the most copied first.
  const groups = byOriginal ? [...Map.groupBy(rows, (i) => i.original!.href).values()].sort((a, b) => b.length - a.length || b[0].at.localeCompare(a[0].at)) : [];
  const current = items.find((i) => i.token === open) ?? null;
  // Latest catch shows a pair only when both pictures are there: one with no picture, or one that fails to load, gives way to the next.
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set());
  const latest = items.filter((i) => (i.call === "copycat" || i.call === "lifted") && i.logo && i.original?.logo && !broken.has(i.token)).sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;
  const dropLatest = useCallback(() => { if (latest) setBroken((b) => new Set(b).add(latest.token)); }, [latest]);
  const n = (c: Call[]) => (stats.some((s) => c.includes(s.call) && s.n === null) ? null : stats.filter((s) => c.includes(s.call)).reduce((t, s) => t + (s.n ?? 0), 0));
  const tabs: { v: Show; label: string; n: number | null; call?: Call }[] = [{ v: "flagged", label: "Flagged", n: n(["copycat", "lifted"]) }, ...stats.map((s) => ({ v: s.call as Show, label: s.label, n: s.n, call: s.call })), { v: "all", label: "All", n: n(["copycat", "lifted", "official", "unclear"]) }];
  const filtered = view !== home || fresh || needle !== "" || byOriginal;
  const pickCard = (i: Item) => (el: HTMLElement) => { opener.current = el; setOpen(i.token); };
  const pickTrace = (i: Item, el: HTMLElement) => pickCard(i)(el), traceProps = { items, seen, now, onPick: pickTrace };
  const cards = (list: Item[]) => <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{list.map((i) => <Card key={i.token} i={i} now={now} onPick={pickCard(i)} />)}</ul>;

  return (
    <div className="relative flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden">
      {/* relative here, on main and on the trace list: screen-reader-only text is placed absolutely and must stay inside the columns that scroll, not stretch the page. */}
      {/* An app bar of its own: the mark, the radar's name, the search and the alert. No site menu and no footer here. */}
      <header className="sticky top-0 z-30 flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 bg-[#0c0b0a]/95 px-4 py-2 backdrop-blur sm:px-6 lg:static">
        <Link href="/" aria-label="Lumeo home" className={`group flex min-h-11 shrink-0 items-center gap-2 ${R} ${focus}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/lumeo-icon.svg" alt="" className="size-6 transition duration-500 motion-safe:group-hover:rotate-90" />
          <span className="font-heading text-xl font-extrabold tracking-[-0.04em]">lumeo</span>
        </Link>
        <span className="flex shrink-0 items-center gap-2 text-sm font-semibold"><span className="text-muted-foreground/60">/</span>Copycat radar<span className="ml-1 inline-flex items-center gap-1.5 text-xs text-emerald-300"><span aria-hidden="true" className="size-1.5 bg-emerald-400" />Live</span></span>
        <form action="/radar" role="search" className={`relative order-last flex h-11 w-full basis-full items-center gap-2 overflow-hidden ${R} bg-white/[0.05] pl-3 focus-within:bg-white/[0.09] focus-within:ring-2 focus-within:ring-ring sm:order-none sm:mx-auto sm:max-w-md sm:basis-auto sm:flex-1`}>
          <LuSearch aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <label htmlFor="radar-q" className="sr-only">Filter by name, ticker or contract. Press Enter to search older launches, an X account or a site.</label>
          <input ref={box} id="radar-q" name="q" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} maxLength={200} autoComplete="off" spellCheck={false} placeholder="Name or contract"
            className="h-full min-w-0 flex-1 bg-transparent text-base placeholder:text-muted-foreground focus:outline-none sm:text-sm" />
          <kbd aria-hidden="true" className="hidden rounded-[3px] bg-white/[0.08] px-1.5 font-mono text-xs text-muted-foreground sm:block">/</kbd>
          <button type="submit" className={`self-stretch bg-white/[0.1] px-4 text-sm font-medium text-foreground transition-colors hover:bg-white/[0.16] ${focus}`}>Search</button>
        </form>
        <Link href="/hub/robinhood" className={`relative ml-auto inline-flex min-h-11 shrink-0 items-center gap-2 ${R} bg-white/[0.06] px-3 text-sm font-medium transition-colors hover:bg-white/[0.1] sm:ml-0 ${focus}`}><LuBell aria-hidden="true" className="size-4" /><span className="max-sm:sr-only">Alert me when I&apos;m copied</span></Link>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_340px]">
        <main className="scrollbar-thin relative min-w-0 space-y-8 px-4 pt-6 pb-16 sm:px-6 lg:overflow-y-auto">
          <div className="space-y-2">
            <h1 className="font-heading text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl">Who copied <span className="text-sunset">whom.</span></h1>
            <p className="max-w-2xl text-[15px] leading-snug text-muted-foreground">Every new launch on Robinhood Chain (Pons), checked every {CRON_MINUTES} minutes against the logos and names it might be copying.</p>
          </div>

          {/* Phone and tablet: the newest few right under the title. */}
          <Trace {...traceProps} max={5} className={`flex ${R} bg-white/[0.035] lg:hidden`} />

          {latest && !needle && <LatestCatch key={latest.token} i={latest} now={now} onPick={pickCard(latest)} onBroken={dropLatest} />}

          <div className="space-y-3">
            <div className="flex items-center border-b border-white/10">
              <div role="group" aria-label="Launches of the last 24 hours, by call" className="scrollbar-thin flex max-w-full items-center gap-5 overflow-x-auto">
                {tabs.map((t) => (
                  <button key={t.v} type="button" aria-pressed={view === t.v} onClick={() => pick(t.v)} className={tab(view === t.v)}>
                    {t.call && <span aria-hidden="true" className={`size-2 ${SQUARE[t.call]}`} />}{t.label}<span className="font-mono text-xs tabular-nums text-muted-foreground">{t.n ?? "–"}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span aria-live="polite" className="mr-auto font-mono tabular-nums">{byOriginal ? `${groups.length} ${groups.length === 1 ? "original" : "originals"} · ${rows.length} ${rows.length === 1 ? "copy" : "copies"}` : `${rows.length} ${rows.length === 1 ? "launch" : "launches"}`}</span>
              {filtered && <button type="button" onClick={() => { setView(home); setFresh(false); setQ(""); setBy(false); }} className={`${quiet} text-muted-foreground hover:text-foreground`}>Clear filters</button>}
              <button type="button" aria-pressed={fresh} onClick={() => setFresh(!fresh)} className={`${quiet} ${fresh ? "bg-white/[0.12] text-foreground" : "hover:text-foreground"}`}>Last hour</button>
              <div role="group" aria-label="Order" className="flex">
                {([[false, "Newest"], [true, "By original"]] as const).map(([on, label]) => <button key={label} type="button" aria-pressed={byOriginal === on} onClick={() => group(on)} className={`${quiet} ${byOriginal === on ? "bg-white/[0.12] text-foreground" : "hover:text-foreground"}`}>{label}</button>)}
              </div>
            </div>
          </div>

          <section aria-label="Launches">
            {rows.length ? byOriginal ? (
              <div className="space-y-14">
                {groups.map((g) => {
                  const o = g[0].original!, t = top.find((x) => x.key === g[0].of);
                  return (
                    <div key={o.href} className="space-y-5">
                      <div className="flex items-center gap-4">
                        <Logo src={o.logo} name={o.name} size={48} className="ring-1 ring-emerald-400/50" />
                        <h2 className="min-w-0 flex-1 truncate font-heading text-2xl leading-tight font-extrabold tracking-tight">{o.name}</h2>
                        <span className="shrink-0 font-mono text-xs text-muted-foreground">{t ? `${t.copies} copies in 7d` : `${g.length} ${g.length === 1 ? "copy" : "copies"}`}</span>
                      </div>
                      {cards(g)}
                    </div>
                  );
                })}
              </div>
            ) : (
              <>
                {cards(rows.slice(0, limit))}
                {rows.length > limit && <button type="button" onClick={() => setLimit(limit + PAGE)} className={`mt-10 min-h-11 w-full ${R} bg-white/[0.05] text-sm text-muted-foreground transition-colors hover:bg-white/[0.09] hover:text-foreground ${focus}`}>Show {Math.min(PAGE, rows.length - limit)} more</button>}
              </>
            ) : (
              <p className="py-12 text-sm text-muted-foreground">
                {items.length ? "No launch here matches these filters. " : `Nothing here yet. New launches are checked every ${CRON_MINUTES} minutes. `}
                {needle && <>Press Search to look through older launches, or <Link className="text-foreground underline underline-offset-2" href={`/check?q=${encodeURIComponent(q.trim())}`}>run a brand check on it</Link>.</>}
              </p>
            )}
          </section>

          {note}
        </main>

        {/* Desktop: the trace is a column of its own, as tall as the window, with its own scroll. */}
        <Trace {...traceProps} max={60} className="hidden min-h-0 bg-white/[0.03] lg:flex" />
      </div>

      {/* The picked launch opens as a case file: a drawer on the right of a wide screen, a sheet over the list on a narrow one. */}
      {current && (
        <>
          <button type="button" aria-label="Close" tabIndex={-1} onClick={close} className="fixed inset-0 z-40 cursor-default bg-black/65" />
          <aside role="dialog" aria-labelledby="case-title" className="fixed inset-x-0 bottom-0 z-50 max-h-[88vh] overflow-y-auto rounded-t-[6px] bg-[#141211] p-5 shadow-2xl min-[900px]:inset-y-0 min-[900px]:right-0 min-[900px]:left-auto min-[900px]:max-h-none min-[900px]:w-[560px] min-[900px]:rounded-none min-[900px]:p-8"><CaseFile i={current} now={now} onClose={close} /></aside>
        </>
      )}
    </div>
  );
}
