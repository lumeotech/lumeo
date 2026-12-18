"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LuArrowUpRight, LuBell, LuCheck, LuCopy, LuEqual, LuGlobe, LuSearch, LuX } from "react-icons/lu";
import { SiX } from "react-icons/si";
import { writeClipboard } from "@/components/ContractAddress";

type Call = "copycat" | "lifted" | "official" | "unclear";
/** What a flagged launch copied: an earlier launch, a Hub brand, or an X account whose picture it borrowed. */
export type Original = { kind: "launch" | "brand" | "account"; logo: string | null; label: string; name: string; token: string | null; x: string | null; site: string | null; href: string; external: boolean };
/** A checked launch, read for the page by the server: everything the row and the comparison show. */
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
/** One shape for every control, tag and logo: a small corner, never a capsule. */
const R = "rounded-[5px]";
/** One marker per verdict, a color square beside the label and a color edge on the tag; the words carry the meaning, the color only helps. */
const EDGE: Record<Call, string> = { copycat: "border-l-rose-500", lifted: "border-l-amber-400", official: "border-l-emerald-400", unclear: "border-l-zinc-400" };
const SQUARE: Record<Call, string> = { copycat: "bg-rose-500", lifted: "bg-amber-400", official: "bg-emerald-400", unclear: "bg-zinc-400" };
const RING: Record<Call, string> = { copycat: "ring-rose-400/70", lifted: "ring-amber-300/70", official: "ring-emerald-400/70", unclear: "ring-white/15" };
const focus = "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
const PAGE = 60;

const ago = (iso: string, now: number) => {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  return m < 1 ? "now" : m < 60 ? `${m}m` : m < 2880 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};
const short = (t: string) => `${t.slice(0, 6)}…${t.slice(-4)}`;

/** A launch's picture; a missing or broken one leaves the first letters of the name on a quiet tile. */
function Logo({ src, name, size, className = "" }: { src: string | null; name: string; size: number; className?: string }) {
  const [bad, setBad] = useState(false), img = useRef<HTMLImageElement>(null);
  // A picture that already failed before the page woke up fires no error any more: look at it once.
  useEffect(() => { setBad(!!img.current?.complete && img.current.naturalWidth === 0); }, [src]);
  const box = `shrink-0 overflow-hidden ${R} bg-white/[0.06] object-cover ${className}`;
  // eslint-disable-next-line @next/next/no-img-element
  if (src && !bad) return <img ref={img} src={src} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} className={box} style={{ width: size, height: size }} />;
  return <span aria-hidden="true" className={`${box} grid place-items-center font-mono text-white/60`} style={{ width: size, height: size, fontSize: Math.max(10, size / 4) }}>{name.replace(/^[@$]/, "").slice(0, 2).toUpperCase()}</span>;
}
/** The call as a small tag: a square corner, a color edge, the word. */
const Tag = ({ call, label }: { call: Call; label: string }) => (
  <span className={`inline-flex h-6 shrink-0 items-center gap-1.5 ${R} border border-l-[3px] border-border bg-black/30 px-2 text-xs font-semibold whitespace-nowrap ${EDGE[call]}`}>{label}</span>
);

/** One launch in the list: picture, name, the call and the reason in a line. The whole row picks it. */
function Row({ i, on, now, onPick }: { i: Item; on: boolean; now: number; onPick: () => void }) {
  const fresh = now - Date.parse(i.at) < 10 * 60_000;
  return (
    <li>
      <button type="button" aria-pressed={on} onClick={onPick} className={`grid min-h-14 w-full grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 border-b border-l-2 border-b-border px-3 py-2 text-left transition-colors hover:bg-white/[0.05] ${focus} focus-visible:ring-inset ${on ? "border-l-foreground bg-white/[0.08]" : "border-l-transparent"}`}>
        <Logo src={i.logo} name={i.name || i.symbol} size={36} className={`row-span-2 ring-2 ${RING[i.call]}`} />
        <span className="flex min-w-0 items-baseline gap-1.5"><span className="truncate text-sm font-semibold tracking-tight">{i.name || i.symbol}</span><span className="truncate font-mono text-xs text-muted-foreground">{i.symbol}</span></span>
        <span className={`font-mono text-xs tabular-nums ${fresh ? "text-emerald-300" : "text-muted-foreground"}`}>{ago(i.at, now)}</span>
        <span className="col-span-2 flex min-w-0 items-center gap-2"><span className={`size-2 shrink-0 ${SQUARE[i.call]}`} aria-hidden="true" /><span className="shrink-0 text-xs font-semibold">{i.label}</span><span className="truncate text-xs text-muted-foreground">{i.reason}</span></span>
      </button>
    </li>
  );
}

const pill = `inline-flex min-h-11 items-center gap-1.5 ${R} border border-border bg-card px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-white/[0.08] hover:text-foreground ${focus}`;
const out = { rel: "noopener noreferrer nofollow", target: "_blank" } as const;
function CopyTag({ ca }: { ca: string }) {
  const [done, setDone] = useState<boolean | null>(null);
  return (
    <button type="button" aria-label={`Copy contract ${ca}`} onClick={async () => { setDone(await writeClipboard(ca)); setTimeout(() => setDone(null), 1800); }} className={`${pill} font-mono text-[13px]`}>
      {short(ca)}<span aria-live="polite" className="flex items-center gap-1 font-sans text-xs font-semibold text-[#ff6b35]">{done ? <><LuCheck aria-hidden="true" />Copied</> : done === false ? "Select to copy" : <LuCopy aria-label="Copy" />}</span>
    </button>
  );
}

/** One half of the comparison: a big picture, the name and every place to check it. */
function Side({ role, logo, name, sub, ring, children }: { role: string; logo: string | null; name: string; sub?: string; ring: string; children: React.ReactNode }) {
  return (
    <figure className="flex min-w-0 flex-col gap-3">
      <figcaption className="text-xs font-medium tracking-wider text-muted-foreground uppercase">{role}</figcaption>
      <Logo src={logo} name={name} size={112} className={`ring-2 ${ring}`} />
      <div className="min-w-0">
        <p className="line-clamp-2 font-heading text-xl leading-tight font-extrabold tracking-tight break-words">{name}</p>
        {sub && <p className="truncate font-mono text-xs text-muted-foreground">{sub}</p>}
      </div>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </figure>
  );
}

/** The comparison of one launch with what it copied: the object of the page. */
function Compare({ i, now, onClose }: { i: Item; now: number; onClose?: () => void }) {
  const o = i.original, flagged = i.call === "copycat" || i.call === "lifted";
  const shut = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (onClose) shut.current?.focus(); }, [i.token, onClose]);
  return (
    <div className="space-y-4">
      <div className="flex min-h-11 items-center gap-3">
        <Tag call={i.call} label={i.label} />
        <span className="font-mono text-xs text-muted-foreground">launched {ago(i.at, now)} ago</span>
        {flagged && <Link className={`${pill} ml-auto text-foreground max-[899px]:hidden`} href="/watch">Report it</Link>}
        {onClose && <button ref={shut} type="button" onClick={onClose} aria-label="Close" className={`ml-auto grid size-11 place-items-center ${R} bg-white/[0.08] hover:bg-white/[0.14] ${focus}`}><LuX aria-hidden="true" className="size-4" /></button>}
      </div>
      <div className={`grid items-start gap-3 ${o ? "grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]" : "grid-cols-2 gap-6"}`}>
        <Side role={o ? "This launch" : "Launch"} logo={i.logo} name={i.name || i.symbol} sub={i.symbol} ring={`${RING[i.call]}`}>
          {i.x && <a className={pill} href={`https://x.com/${i.x}`} {...out} aria-label={`@${i.x} on X`}><SiX aria-hidden="true" className="size-3.5" />@{i.x}</a>}
          {i.site && <a className={pill} href={i.site} {...out} aria-label={`${i.name || i.symbol} website`}><LuGlobe aria-hidden="true" className="size-4" />Site</a>}
          <a className={pill} href={i.pons} target="_blank" rel="noopener noreferrer">Pons<LuArrowUpRight aria-hidden="true" className="size-3.5" /></a>
          <CopyTag ca={i.token} />
        </Side>
        {o ? (
          <>
            <LuEqual aria-label="same as" className="mt-[4.5rem] size-6 self-start text-[#ff6b35]" />
            <Side role="Original" logo={o.logo} name={o.name} sub={o.kind === "launch" ? o.label : o.kind === "brand" ? "Hub brand" : "X account"} ring="ring-emerald-400/60">
              {o.x && <a className={pill} href={`https://x.com/${o.x}`} {...out} aria-label={`@${o.x} on X`}><SiX aria-hidden="true" className="size-3.5" />@{o.x}</a>}
              {o.site && <a className={pill} href={o.site} {...out} aria-label={`${o.name} website`}><LuGlobe aria-hidden="true" className="size-4" />Site</a>}
              {o.external ? <a className={pill} href={o.href} {...out}>{o.kind === "launch" ? "Pons" : "See it"}<LuArrowUpRight aria-hidden="true" className="size-3.5" /></a> : <Link className={pill} href={o.href}>Hub page</Link>}
              {o.token && o.kind === "launch" && <CopyTag ca={o.token} />}
            </Side>
          </>
        ) : (
          <div className="min-w-0 space-y-3 pt-7">
            {i.hub && <Link className={pill} href={i.hub}>Its Hub page</Link>}
          </div>
        )}
      </div>
      <p className="border-l-[3px] border-border pl-3 text-sm leading-relaxed text-foreground/90">{i.text}</p>
      {flagged && <Link className={`${pill} text-foreground min-[900px]:hidden`} href="/watch">Report it</Link>}
      <p className="text-xs leading-relaxed text-muted-foreground">A flag is not proof. A team can post its contract after launch, and Lumeo reads only the bio of the X account and the home page of the site a launch lists.</p>
    </div>
  );
}

/** One height, corner, border and type for every control. */
const ctl = `h-11 ${R} border border-border text-sm font-medium transition-colors`;
const tone = (on: boolean) => (on ? "bg-foreground text-background" : "bg-card text-muted-foreground hover:bg-white/[0.08] hover:text-foreground");

export default function RadarList({ items, stats, top, start, find, openToken, now: serverNow }: { items: Item[]; stats: Stat[]; top: Top[]; start: Show; find: string; openToken: string | null; now: number }) {
  const [view, setView] = useState<Show>(start), [q, setQ] = useState(find), [fresh, setFresh] = useState(false), [open, setOpen] = useState(openToken), [of, setOf] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE), [now, setNow] = useState(serverNow), opener = useRef<HTMLElement | null>(null), box = useRef<HTMLInputElement>(null);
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
    const key = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
      if (e.key === "/" && !typing) { e.preventDefault(); box.current?.focus(); }
      if (e.key === "Escape" && open) close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const close = () => { setOpen(null); opener.current?.focus(); };
  const pick = (v: Show) => { setView(v); setOf(null); setOpen(null); setLimit(PAGE); };

  const needle = q.trim().toLowerCase().replace(/^[$@]/, "");
  const rows = items.filter((i) => MATCH[view].includes(i.call) && (!of || i.of === of) && (!fresh || now - Date.parse(i.at) < 3_600_000)
    && (!needle || `${i.name} ${i.symbol} ${i.token} ${i.x ?? ""} ${i.site ?? ""}`.toLowerCase().includes(needle)));
  // The comparison shows the picked launch; before a pick, the first flagged launch in the list (else the first one).
  const picked = items.find((i) => i.token === open) ?? null, current = picked ?? rows.find((i) => i.call === "copycat" || i.call === "lifted") ?? rows[0] ?? null;
  const n = (c: Call[]) => (stats.some((s) => c.includes(s.call) && s.n === null) ? null : stats.filter((s) => c.includes(s.call)).reduce((t, s) => t + (s.n ?? 0), 0));
  const segs: { v: Show; label: string; n: number | null; call?: Call }[] = [{ v: "flagged", label: "Flagged", n: n(["copycat", "lifted"]) }, ...stats.map((s) => ({ v: s.call as Show, label: s.label, n: s.n, call: s.call })), { v: "all", label: "All", n: n(["copycat", "lifted", "official", "unclear"]) }];
  const filtered = view !== home || fresh || needle !== "" || of !== null;
  const copied = top.find((t) => t.key === of);

  return (
    <>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-2xl font-extrabold tracking-tight whitespace-nowrap">Copycat radar</h1>
            <span className={`inline-flex items-center gap-1.5 ${R} border border-l-[3px] border-border border-l-emerald-400 bg-black/30 px-2 py-0.5 text-xs font-semibold`}>Live</span>
            <span className="text-xs text-muted-foreground">Robinhood Chain · Pons · checked every 5 min</span>
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2 max-lg:basis-full max-lg:justify-start">
            <button type="button" aria-pressed={fresh} onClick={() => setFresh(!fresh)} className={`${ctl} ${tone(fresh)} px-4 ${focus}`}>Last hour</button>
            <form action="/radar" role="search" className={`relative flex h-11 flex-1 items-center gap-2 overflow-hidden ${R} bg-card pl-3 outline -outline-offset-1 outline-border focus-within:outline-white/40 min-w-56 sm:max-w-80 max-lg:max-w-none`}>
              <LuSearch aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <label htmlFor="radar-q" className="sr-only">Filter by name, ticker or contract. Press Enter to search older launches, an X account or a site.</label>
              <input ref={box} id="radar-q" name="q" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} maxLength={200} autoComplete="off" spellCheck={false} placeholder="Name or contract"
                className="h-full min-w-0 flex-1 bg-transparent text-base placeholder:text-muted-foreground focus:outline-none sm:text-sm" />
              <kbd aria-hidden="true" className="hidden rounded-[3px] border border-border px-1.5 font-mono text-xs text-muted-foreground sm:block">/</kbd>
              <button type="submit" className={`self-stretch bg-foreground px-4 text-sm font-medium text-background hover:opacity-90 ${focus}`}>Search</button>
            </form>
            <Link href="/hub/robinhood" className={`${ctl} ${tone(false)} inline-flex items-center gap-2 px-4 ${focus}`}><LuBell aria-hidden="true" className="size-4" />Alert me when I&apos;m copied</Link>
          </div>
        </div>

        {/* The last 24 hours as one thin bar; each part also filters the list. */}
        <div role="group" aria-label="Launches of the last 24 hours, by call" className={`grid grid-cols-2 gap-px sm:grid-cols-3 overflow-hidden ${R} bg-border outline -outline-offset-1 outline-border lg:grid-cols-6`}>
          {segs.map((s) => (
            <button key={s.v} type="button" aria-pressed={view === s.v} onClick={() => pick(s.v)} className={`flex h-11 min-w-0 items-center justify-between gap-2 px-3 text-sm font-medium transition-colors ${view === s.v ? "bg-foreground text-background" : "bg-card text-muted-foreground hover:bg-white/[0.08] hover:text-foreground"} ${focus} focus-visible:ring-inset`}>
              <span className="flex min-w-0 items-center gap-2 whitespace-nowrap">{s.call && <span aria-hidden="true" className={`size-2 shrink-0 ${SQUARE[s.call]}`} />}{s.label}</span>
              <span className="font-mono tabular-nums">{s.n ?? "–"}</span>
            </button>
          ))}
        </div>

        {top.length > 0 && (
          <section aria-labelledby="most-copied" className="scrollbar-thin relative flex min-w-0 items-center gap-2 overflow-x-auto py-0.5">
            <h2 id="most-copied" className="shrink-0 pr-1 text-sm text-muted-foreground">Originals copied most · 7d</h2>
            {top.map((c) => (
              <button key={c.key} type="button" aria-pressed={of === c.key} onClick={() => { setOf(of === c.key ? null : c.key); setView("flagged"); setOpen(null); setLimit(PAGE); }} className={`${ctl} ${tone(of === c.key)} inline-flex max-w-64 shrink-0 items-center gap-2 px-3 ${focus}`}>
                <Logo src={c.logo} name={c.name} size={24} /><span className="truncate">{c.name}</span><span className={`font-mono tabular-nums ${of === c.key ? "" : "text-rose-300"}`}>{c.copies}</span><span className="sr-only">copies</span>
              </button>
            ))}
          </section>
        )}

        <div className="grid items-start gap-3 min-[900px]:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
          <section aria-label="Launches" className={`overflow-hidden ${R} border border-border bg-card`}>
            <div className="flex min-h-11 items-center gap-3 border-b border-border px-3 text-xs text-muted-foreground">
              <span aria-live="polite" className="min-w-0 truncate font-mono tabular-nums">{rows.length} {rows.length === 1 ? "launch" : "launches"}{copied && <> copying {copied.name}</>}</span>
              {filtered && <button type="button" onClick={() => { setView(home); setFresh(false); setQ(""); setOf(null); }} className={`ml-auto min-h-11 shrink-0 ${R} px-2 hover:bg-white/[0.06] hover:text-foreground ${focus}`}>Clear filters</button>}
            </div>
            {rows.length ? (
              <ul>{rows.slice(0, limit).map((i) => <Row key={i.token} i={i} on={i.token === current?.token} now={now} onPick={() => { opener.current = document.activeElement as HTMLElement; setOpen(i.token); }} />)}</ul>
            ) : (
              <p className="px-3 py-8 text-sm text-muted-foreground">
                {items.length ? "No launch here matches these filters. " : "Nothing here yet. New launches are checked every 5 minutes. "}
                {needle && <>Press Search to look through older launches, or <Link className="text-foreground underline underline-offset-2" href={`/check?q=${encodeURIComponent(q.trim())}`}>run a brand check on it</Link>.</>}
              </p>
            )}
            {rows.length > limit && <button type="button" onClick={() => setLimit(limit + PAGE)} className={`min-h-11 w-full text-sm text-muted-foreground hover:bg-white/[0.05] hover:text-foreground ${focus}`}>Show {Math.min(PAGE, rows.length - limit)} more</button>}
          </section>

          {/* Wide screen: the comparison stays beside the list. */}
          {current && <aside aria-label="Comparison" className={`sticky top-4 hidden ${R} border border-border bg-card p-5 min-[900px]:block`}><Compare i={current} now={now} /></aside>}
        </div>
      </div>

      {/* Narrow screen: the picked launch opens as a sheet over the list. */}
      {picked && (
        <div className="min-[900px]:hidden">
          <button type="button" aria-label="Close" tabIndex={-1} onClick={close} className="fixed inset-0 z-40 bg-black/60" />
          <aside role="dialog" aria-label={`${picked.name || picked.symbol} compared with what it copied`} className="fixed inset-x-0 bottom-0 z-50 max-h-[88vh] overflow-y-auto rounded-t-[6px] border border-border bg-card p-4 shadow-2xl"><Compare i={picked} now={now} onClose={close} /></aside>
        </div>
      )}
    </>
  );
}
