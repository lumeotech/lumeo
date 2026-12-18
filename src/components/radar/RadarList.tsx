"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LuArrowUpRight, LuBell, LuCheck, LuCopy, LuEqual, LuSearch, LuX } from "react-icons/lu";
import { writeClipboard } from "@/components/ContractAddress";

type Call = "copycat" | "lifted" | "official" | "unclear";
/** What a flagged launch copied: an earlier launch, a Hub brand, or an X account whose picture it borrowed. */
export type Original = { kind: "launch" | "brand" | "account"; logo: string | null; label: string; name: string; token: string | null; x: string | null; site: string | null; href: string; external: boolean };
/** A checked launch, read for the page by the server: everything the row and the case file show. */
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
/** One small corner for every control and logo, never a capsule. Surfaces are told apart by tone and space, not by lines. */
const R = "rounded-[5px]";
/** One marker per call: a color square beside the words (the words carry the meaning, the color only helps). */
const SQUARE: Record<Call, string> = { copycat: "bg-rose-500", lifted: "bg-amber-400", official: "bg-emerald-400", unclear: "bg-zinc-400" };
const RING: Record<Call, string> = { copycat: "ring-rose-400/70", lifted: "ring-amber-300/70", official: "ring-emerald-400/70", unclear: "ring-white/15" };
const focus = "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
const PAGE = 60;

const ago = (iso: string, now: number) => {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  return m < 1 ? "now" : m < 60 ? `${m}m` : m < 2880 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};
const short = (t: string) => `${t.slice(0, 6)}…${t.slice(-4)}`;
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

/** A launch's picture; a missing or broken one leaves the first letters of the name on a quiet tile. `fluid` sizes it by its class. */
function Logo({ src, name, size, fluid, className = "" }: { src: string | null; name: string; size: number; fluid?: boolean; className?: string }) {
  const [bad, setBad] = useState(false), img = useRef<HTMLImageElement>(null);
  // A picture that already failed before the page woke up fires no error any more: look at it once.
  useEffect(() => { setBad(!!img.current?.complete && img.current.naturalWidth === 0); }, [src]);
  const box = `shrink-0 overflow-hidden ${R} bg-white/[0.06] object-cover ${className}`, st = fluid ? undefined : { width: size, height: size };
  // eslint-disable-next-line @next/next/no-img-element
  if (src && !bad) return <img ref={img} src={src} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} className={box} style={st} />;
  return <span aria-hidden="true" className={`${box} grid place-items-center font-mono text-white/60`} style={{ ...st, fontSize: Math.max(10, size / 4) }}>{name.replace(/^[@$]/, "").slice(0, 2).toUpperCase()}</span>;
}

/** One launch in the list: picture, name, and the reason in a line, led by the call's color. The whole row picks it. */
function Row({ i, on, now, onPick }: { i: Item; on: boolean; now: number; onPick: () => void }) {
  const fresh = now - Date.parse(i.at) < 10 * 60_000;
  return (
    <li>
      <button type="button" aria-pressed={on} onClick={onPick} className={`grid min-h-14 w-full grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-3 py-2 text-left transition-colors hover:bg-white/[0.05] ${focus} focus-visible:ring-inset ${on ? "bg-white/[0.09]" : ""}`}>
        <Logo src={i.logo} name={i.name || i.symbol} size={36} className="row-span-2" />
        <span className="flex min-w-0 items-baseline gap-1.5"><span className="truncate text-sm font-semibold tracking-tight">{i.name || i.symbol}</span><span className="truncate font-mono text-xs text-muted-foreground">{i.symbol}</span></span>
        <span className={`font-mono text-xs tabular-nums ${fresh ? "text-emerald-300" : "text-muted-foreground"}`}>{ago(i.at, now)}</span>
        <span className="col-span-2 flex min-w-0 items-center gap-2 text-xs text-muted-foreground"><span aria-hidden="true" className={`size-2 shrink-0 ${SQUARE[i.call]}`} /><span className="sr-only">{i.label}: </span><span className="truncate">{i.reason}</span></span>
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
      <Logo src={logo} name={name} size={144} fluid className={`aspect-square w-full max-w-36 ring-2 ${ring}`} />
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
  if (i.call === "copycat") return o?.kind === "brand" ? `Uses ${o.name}'s name` : `Copy of ${o?.name ?? "an earlier launch"}`;
  if (i.call === "lifted") return `Borrows ${o?.name ?? "an account"}'s logo`;
  return i.call === "official" ? "Official launch" : "Not confirmed yet";
};

/** The case file of one launch: the verdict as a headline, the pair side by side, then the facts. */
function CaseFile({ i, now, onClose }: { i: Item; now: number; onClose?: () => void }) {
  const o = i.original, flagged = i.call === "copycat" || i.call === "lifted";
  const shut = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (onClose) shut.current?.focus(); }, [i.token, onClose]);
  const mine = <>
    {i.x && <Prop k="X" v={`@${i.x}`} href={`https://x.com/${i.x}`} ext />}
    {i.site && <Prop k="Site" v={host(i.site)} href={i.site} ext />}
    <Prop k="Pons" v="Open launch" href={i.pons} />
    <Contract ca={i.token} />
    {i.hub && <Prop k="Hub" v="Its page" href={i.hub} />}
  </>;
  return (
    <div className="space-y-5">
      <div className="flex min-h-11 items-center gap-3 text-xs text-muted-foreground">
        <span aria-hidden="true" className={`size-2 ${SQUARE[i.call]}`} /><span className="font-semibold text-foreground">{i.label}</span><span className="font-mono">launched {ago(i.at, now)} ago</span>
        {flagged && <Link className={`${line} !w-auto ml-auto bg-white/[0.06] font-medium max-[899px]:hidden`} href="/watch">Report it</Link>}
        {onClose && <button ref={shut} type="button" onClick={onClose} aria-label="Close" className={`ml-auto grid size-11 place-items-center ${R} bg-white/[0.08] hover:bg-white/[0.14] ${focus}`}><LuX aria-hidden="true" className="size-4" /></button>}
      </div>
      <div className="space-y-2">
        <h2 className="font-heading text-3xl leading-tight font-extrabold tracking-tight break-words text-foreground">{headline(i)}</h2>
        <p className="max-w-prose text-[15px] leading-relaxed text-muted-foreground">{i.text}</p>
      </div>
      {o ? (
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-x-4">
          <Side role="This launch" logo={i.logo} name={i.name || i.symbol} sub={i.symbol} ring={RING[i.call]}>{mine}</Side>
          <LuEqual aria-label="same as" className="mt-20 size-6 text-[#ff6b35]" />
          <Side role="Original" logo={o.logo} name={o.name} sub={o.kind === "launch" ? o.label : o.kind === "brand" ? "Hub brand" : "X account"} ring="ring-emerald-400/60">
            {o.x && <Prop k="X" v={`@${o.x}`} href={`https://x.com/${o.x}`} ext />}
            {o.site && <Prop k="Site" v={host(o.site)} href={o.site} ext />}
            {o.kind === "launch" ? <Prop k="Pons" v="Open launch" href={o.href} ext /> : o.kind === "brand" ? <Prop k="Hub" v="Its page" href={o.href} /> : null}
            {o.token && o.kind === "launch" && <Contract ca={o.token} />}
          </Side>
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] items-start gap-x-6">
          <Logo src={i.logo} name={i.name || i.symbol} size={144} fluid className={`aspect-square w-full ring-2 ${RING[i.call]}`} />
          <div className="min-w-0"><p className="line-clamp-2 font-heading text-lg leading-tight font-extrabold tracking-tight break-words">{i.name || i.symbol}</p><p className="mb-2 truncate font-mono text-xs text-muted-foreground">{i.symbol}</p><div className="-mx-3 flex flex-col">{mine}</div></div>
        </div>
      )}
      {flagged && <Link className={`${line} !w-auto inline-flex bg-white/[0.06] font-medium min-[900px]:hidden`} href="/watch">Report it</Link>}
    </div>
  );
}

const tab = (on: boolean) => `inline-flex h-11 shrink-0 items-center gap-2 ${R} px-3 text-sm font-medium whitespace-nowrap transition-colors ${on ? "bg-foreground text-background" : "text-muted-foreground hover:bg-white/[0.07] hover:text-foreground"} ${focus}`;

export default function RadarList({ items, stats, top, start, find, openToken, now: serverNow }: { items: Item[]; stats: Stat[]; top: Top[]; start: Show; find: string; openToken: string | null; now: number }) {
  const [view, setView] = useState<Show>(start), [q, setQ] = useState(find), [fresh, setFresh] = useState(false), [open, setOpen] = useState(openToken), [byOriginal, setBy] = useState(false);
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
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
      if (e.key === "/" && !typing) { e.preventDefault(); box.current?.focus(); }
      if (e.key === "Escape" && open) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const close = () => { setOpen(null); opener.current?.focus(); };
  const pick = (v: Show) => { setView(v); setOpen(null); setLimit(PAGE); };
  const group = (on: boolean) => { setBy(on); if (on && (view === "official" || view === "unclear")) setView("flagged"); setOpen(null); };

  const needle = q.trim().toLowerCase().replace(/^[$@]/, "");
  const rows = items.filter((i) => MATCH[view].includes(i.call) && (!fresh || now - Date.parse(i.at) < 3_600_000) && (!byOriginal || i.original)
    && (!needle || `${i.name} ${i.symbol} ${i.token} ${i.x ?? ""} ${i.site ?? ""}`.toLowerCase().includes(needle)));
  // Copies under the original they copied, the most copied first.
  const groups = byOriginal ? [...Map.groupBy(rows, (i) => i.original!.href).values()].sort((a, b) => b.length - a.length || b[0].at.localeCompare(a[0].at)) : [];
  // The case file shows the picked launch; before a pick, the first flagged launch in the list (else the first one).
  const picked = items.find((i) => i.token === open) ?? null, current = picked ?? rows.find((i) => i.call === "copycat" || i.call === "lifted") ?? rows[0] ?? null;
  const n = (c: Call[]) => (stats.some((s) => c.includes(s.call) && s.n === null) ? null : stats.filter((s) => c.includes(s.call)).reduce((t, s) => t + (s.n ?? 0), 0));
  const tabs: { v: Show; label: string; n: number | null; call?: Call }[] = [{ v: "flagged", label: "Flagged", n: n(["copycat", "lifted"]) }, ...stats.map((s) => ({ v: s.call as Show, label: s.label, n: s.n, call: s.call })), { v: "all", label: "All", n: n(["copycat", "lifted", "official", "unclear"]) }];
  const filtered = view !== home || fresh || needle !== "" || byOriginal;
  const pickRow = (i: Item) => () => { opener.current = document.activeElement as HTMLElement; setOpen(i.token); };

  return (
    <>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="font-heading text-3xl font-extrabold tracking-tight whitespace-nowrap">Copycat radar</h1>
            <span className="inline-flex items-center gap-2 text-xs font-semibold"><span aria-hidden="true" className="size-2 bg-emerald-400" />Live</span>
            <span className="text-xs text-muted-foreground">Robinhood Chain · Pons · checked every 5 min</span>
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2 max-lg:basis-full max-lg:justify-start">
            <form action="/radar" role="search" className={`relative flex h-11 flex-1 items-center gap-2 overflow-hidden ${R} bg-white/[0.05] pl-3 focus-within:bg-white/[0.09] focus-within:ring-2 focus-within:ring-ring min-w-56 sm:max-w-80 max-lg:max-w-none`}>
              <LuSearch aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <label htmlFor="radar-q" className="sr-only">Filter by name, ticker or contract. Press Enter to search older launches, an X account or a site.</label>
              <input ref={box} id="radar-q" name="q" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} maxLength={200} autoComplete="off" spellCheck={false} placeholder="Name or contract"
                className="h-full min-w-0 flex-1 bg-transparent text-base placeholder:text-muted-foreground focus:outline-none sm:text-sm" />
              <kbd aria-hidden="true" className="hidden rounded-[3px] bg-white/[0.08] px-1.5 font-mono text-xs text-muted-foreground sm:block">/</kbd>
              <button type="submit" className={`self-stretch bg-white/[0.1] px-4 text-sm font-medium text-foreground transition-colors hover:bg-white/[0.16] ${focus}`}>Search</button>
            </form>
            <Link href="/hub/robinhood" className={`inline-flex h-11 items-center gap-2 ${R} bg-white/[0.05] px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-white/[0.1] hover:text-foreground ${focus}`}><LuBell aria-hidden="true" className="size-4" />Alert me when I&apos;m copied</Link>
          </div>
        </div>

        {/* The last 24 hours as quiet tabs with their counts; each one filters the list. */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div role="group" aria-label="Launches of the last 24 hours, by call" className="scrollbar-thin -mx-1 flex max-w-full items-center gap-0.5 overflow-x-auto sm:flex-wrap sm:overflow-visible">
            {tabs.map((t) => (
              <button key={t.v} type="button" aria-pressed={view === t.v} onClick={() => pick(t.v)} className={tab(view === t.v)}>
                {t.call && <span aria-hidden="true" className={`size-2 ${SQUARE[t.call]}`} />}{t.label}<span className={`font-mono tabular-nums ${view === t.v ? "text-background/70" : ""}`}>{t.n ?? "–"}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <button type="button" aria-pressed={fresh} onClick={() => setFresh(!fresh)} className={tab(fresh)}>Last hour</button>
            <div role="group" aria-label="Order" className={`flex gap-0.5 ${R} bg-white/[0.05] p-0.5`}>
              {([[false, "Newest"], [true, "By original"]] as const).map(([on, label]) => <button key={label} type="button" aria-pressed={byOriginal === on} onClick={() => group(on)} className={`inline-flex h-10 items-center ${R} px-3 text-sm font-medium whitespace-nowrap transition-colors ${byOriginal === on ? "bg-white/[0.14] text-foreground" : "text-muted-foreground hover:text-foreground"} ${focus}`}>{label}</button>)}
            </div>
          </div>
        </div>

        <div className="grid items-start gap-4 min-[900px]:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
          <section aria-label="Launches" className={`overflow-hidden ${R} bg-white/[0.035]`}>
            <div className="flex min-h-11 items-center gap-3 px-3 text-xs text-muted-foreground">
              <span aria-live="polite" className="min-w-0 truncate font-mono tabular-nums">{byOriginal ? `${groups.length} ${groups.length === 1 ? "original" : "originals"} · ${rows.length} ${rows.length === 1 ? "copy" : "copies"}` : `${rows.length} ${rows.length === 1 ? "launch" : "launches"}`}</span>
              {filtered && <button type="button" onClick={() => { setView(home); setFresh(false); setQ(""); setBy(false); }} className={`ml-auto min-h-11 shrink-0 ${R} px-2 hover:bg-white/[0.06] hover:text-foreground ${focus}`}>Clear filters</button>}
            </div>
            {rows.length ? byOriginal ? (
              groups.map((g) => {
                const o = g[0].original!, t = top.find((x) => x.key === g[0].of);
                return (
                  <div key={o.href} className="pb-1">
                    <div className="flex items-center gap-3 px-3 pt-3 pb-1">
                      <Logo src={o.logo} name={o.name} size={28} className="ring-1 ring-emerald-400/60" />
                      <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{o.name}</h3>
                      <span className="shrink-0 font-mono text-xs text-muted-foreground">{t ? `${t.copies} in 7d` : `${g.length} ${g.length === 1 ? "copy" : "copies"}`}</span>
                    </div>
                    <ul>{g.map((i) => <Row key={i.token} i={i} on={i.token === current?.token} now={now} onPick={pickRow(i)} />)}</ul>
                  </div>
                );
              })
            ) : (
              <ul>{rows.slice(0, limit).map((i) => <Row key={i.token} i={i} on={i.token === current?.token} now={now} onPick={pickRow(i)} />)}</ul>
            ) : (
              <p className="px-3 py-8 text-sm text-muted-foreground">
                {items.length ? "No launch here matches these filters. " : "Nothing here yet. New launches are checked every 5 minutes. "}
                {needle && <>Press Search to look through older launches, or <Link className="text-foreground underline underline-offset-2" href={`/check?q=${encodeURIComponent(q.trim())}`}>run a brand check on it</Link>.</>}
              </p>
            )}
            {!byOriginal && rows.length > limit && <button type="button" onClick={() => setLimit(limit + PAGE)} className={`min-h-11 w-full text-sm text-muted-foreground hover:bg-white/[0.05] hover:text-foreground ${focus}`}>Show {Math.min(PAGE, rows.length - limit)} more</button>}
          </section>

          {/* Wide screen: the case file stays beside the list. */}
          {current && <aside aria-label="Case file" className={`sticky top-4 hidden ${R} bg-white/[0.035] p-6 min-[900px]:block`}><CaseFile i={current} now={now} /></aside>}
        </div>
      </div>

      {/* Narrow screen: the picked launch opens as a sheet over the list. */}
      {picked && (
        <div className="min-[900px]:hidden">
          <button type="button" aria-label="Close" tabIndex={-1} onClick={close} className="fixed inset-0 z-40 bg-black/60" />
          <aside role="dialog" aria-label={`${picked.name || picked.symbol}: case file`} className="fixed inset-x-0 bottom-0 z-50 max-h-[88vh] overflow-y-auto rounded-t-[6px] bg-[#161413] p-4 shadow-2xl"><CaseFile i={picked} now={now} onClose={close} /></aside>
        </div>
      )}
    </>
  );
}
