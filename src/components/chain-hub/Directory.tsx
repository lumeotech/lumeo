"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { LuArrowDown, LuArrowRight, LuBadgeCheck, LuSearch } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BAR, projectPath, type ListItem } from "@/lib/chain-hub";
import { cn } from "@/lib/utils";
import LogoTile from "./LogoTile";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 3 });
const usd = (n: number) => `$${compact.format(n)}`;
const full = (n: number) => n.toLocaleString("en-US");
const PAGE = 25;
const HOUR = 3_600_000;

function age(ms: number) {
  const h = Math.max(0, Date.now() - ms) / HOUR;
  return h < 1 ? `${Math.max(1, Math.round(h * 60))}m` : h < 48 ? `${Math.round(h)}h` : `${Math.floor(h / 24)}d`;
}

type SortKey = "liquidityUsd" | "volume24hUsd" | "trades24h";
const COLUMNS: { key: SortKey; label: string; className?: string }[] = [
  { key: "volume24hUsd", label: "Volume 24h" },
  { key: "liquidityUsd", label: "Liquidity", className: "hidden sm:table-cell" },
  { key: "trades24h", label: "Trades 24h", className: "hidden md:table-cell" },
];
const FILTERS: { id: string; label: string; keep: (p: ListItem) => boolean }[] = [
  { id: "all", label: "All", keep: () => true },
  { id: "kit", label: "With a kit", keep: (p) => p.hasLogo },
  { id: "new", label: "New this week", keep: (p) => !!p.market?.pairCreatedAt && Date.now() - p.market.pairCreatedAt < 7 * 24 * HOUR },
  { id: "claimed", label: "Claimed", keep: (p) => p.claimed },
];

const STEPS = [
  { title: "Lumeo finds it", text: `A project is listed once its pool holds $${full(BAR.liquidityUsd)}, sees ${BAR.trades24h} trades in a day, is a day old, and has a website or X account on DEX Screener.` },
  { title: "Its own site fills the kit", text: "Logo, colors and fonts are read from the project's website and labeled with where each one was found. Figures link to their source." },
  { title: "The team takes over", text: "A DNS record, an X post or the launch wallet proves the brand is yours. Then you set the kit, lock it and run the page." },
];

/** The hero's pixel field. Every cell is a color one of the listed projects uses on its own site. */
function PixelField({ list }: { list: ListItem[] }) {
  const cells = useMemo(() => {
    const colors = list.flatMap((p) => p.colors);
    if (colors.length < 6) return [];
    // A fixed scatter: the same list always draws the same field.
    const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
    return Array.from({ length: 16 * 9 }, (_, i) => {
      const x = i % 16, y = Math.floor(i / 16);
      return rnd(i) < 0.25 + (x / 16) * 0.65 ? { x, y, fill: colors[Math.floor(rnd(i + 999) * colors.length)], o: 0.35 + rnd(i + 500) * 0.65 } : null;
    }).filter((c) => !!c);
  }, [list]);
  return (
    <svg aria-hidden="true" viewBox="0 0 640 360" preserveAspectRatio="xMaxYMin slice"
      className={cn("pointer-events-none absolute top-0 right-0 h-3/5 w-full transition-opacity duration-1000 [mask-composite:intersect] [mask-image:linear-gradient(to_left,black,transparent_85%),linear-gradient(to_bottom,black_55%,transparent)] md:h-3/4 md:w-3/5", cells.length ? "opacity-25 md:opacity-80" : "opacity-0")}>
      {cells.map((c) => <rect key={`${c.x}-${c.y}`} x={c.x * 40 + 1.5} y={c.y * 40 + 1.5} width={37} height={37} rx={3} fill={c.fill} opacity={c.o} />)}
    </svg>
  );
}

function Swatches({ colors, className }: { colors: string[]; className?: string }) {
  return (
    <span className={cn("flex overflow-hidden rounded-[3px] ring-1 ring-white/15", className)}>
      {colors.map((c) => <span key={c} title={c} className="flex-1" style={{ background: c }} />)}
    </span>
  );
}

function Status({ claimed }: { claimed: boolean }) {
  return claimed
    ? <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300"><LuBadgeCheck aria-hidden="true" className="size-3.5" />Claimed</span>
    : <span className="text-xs text-amber-200/80">Unclaimed</span>;
}

/** /hub/robinhood: the chain's listed projects, with totals, the most traded, and a table to sort and search. */
export default function Directory() {
  const [list, setList] = useState<ListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState<SortKey>("volume24hUsd");
  const [count, setCount] = useState(PAGE);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const read = () => fetch("/api/chain-hub");
    // The server can be too busy for one request and fine a second later.
    read().then((r) => (r.status < 500 ? r : new Promise((go) => setTimeout(go, 1200)).then(read))).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (r.ok) setList(j.projects as ListItem[]); else setError(j.error ?? "The directory could not be read.");
    }).catch(() => setError("The directory could not be read. Check your connection and reload."));
  }, []);

  const all = useMemo(() => list ?? [], [list]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/^\$/, "");
    const keep = FILTERS.find((f) => f.id === filter)!.keep;
    return all.filter((p) => keep(p) && (!s || p.name.toLowerCase().includes(s) || p.symbol.toLowerCase().includes(s) || p.token.includes(s)))
      .sort((a, b) => (b.market?.[sort] ?? 0) - (a.market?.[sort] ?? 0));
  }, [all, q, filter, sort]);
  const top = useMemo(() => all.filter((p) => p.hasLogo && p.market).sort((a, b) => b.market!.volume24hUsd - a.market!.volume24hUsd).slice(0, 6), [all]);
  const latest = useMemo(() => [...all].sort((a, b) => b.listedAt.localeCompare(a.listedAt)).slice(0, 6), [all]);
  const total = (k: SortKey) => all.reduce((n, p) => n + (p.market?.[k] ?? 0), 0);
  const oldest = Math.min(...all.flatMap((p) => (p.market ? [Date.parse(p.market.checkedAt)] : [])));

  const find = () => {
    search.current?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    search.current?.focus({ preventScroll: true });
  };

  const figures = [
    { label: "Projects", value: full(all.length), note: `${all.filter((p) => p.claimed).length} claimed by their team` },
    { label: "Volume, 24 hours", value: usd(total("volume24hUsd")), note: `${full(total("trades24h"))} trades` },
    { label: "Liquidity", value: usd(total("liquidityUsd")), note: "main pool of each" },
    { label: "Brand kits", value: full(all.filter((p) => p.hasLogo).length), note: "read from sites or set by the team" },
  ];

  return (
    <>
      <section className="relative overflow-hidden border-b border-white/[0.08]">
        <PixelField list={all} />
        <div className="relative mx-auto max-w-6xl px-4 pt-16 pb-10 sm:px-6 sm:pt-24">
          <h1 className="max-w-3xl font-heading text-5xl leading-[0.95] font-extrabold tracking-[-0.04em] text-balance sm:text-7xl">Every brand on <span className="text-sunset">Robinhood Chain</span></h1>
          <p className="mt-6 max-w-xl text-lg text-pretty text-foreground/75">A page for each active project, with a brand kit read from its own site and live figures from the chain. Free for the team to claim.</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Button className="h-11 rounded-lg px-5" onClick={find}>Find your project</Button>
            <a href="#how" className="inline-flex min-h-11 items-center text-sm font-medium underline decoration-white/30 underline-offset-4 hover:decoration-white">How claiming works</a>
          </div>
          <dl className="mt-14 grid grid-cols-2 gap-x-6 gap-y-8 border-t border-white/10 pt-6 lg:grid-cols-4">
            {figures.map((f) => (
              <div key={f.label}>
                <dt className="text-sm text-muted-foreground">{f.label}</dt>
                <dd className="mt-1 font-heading text-4xl font-extrabold tracking-[-0.03em] tabular-nums">{list ? f.value : <span className="block h-10 w-28 animate-pulse rounded bg-white/[0.07]" />}</dd>
                <dd className="mt-1 text-xs text-muted-foreground">{list ? f.note : <>&nbsp;</>}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 min-h-4 text-xs text-muted-foreground">{Number.isFinite(oldest) && `Each project's main pool on DEX Screener, added up. Oldest reading ${age(oldest)} ago.`}</p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-20 px-4 pt-14 pb-24 sm:px-6">
        {error && <p role="alert" className="rounded-lg border border-white/10 p-8 text-center text-muted-foreground">{error}</p>}

        {top.length >= 4 && (
          <section aria-labelledby="top">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="top" className="font-heading text-2xl font-extrabold tracking-tight">Most traded today</h2>
              <p className="text-sm text-muted-foreground">24-hour volume, main pool</p>
            </div>
            <ol className="-mx-4 mt-5 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:scroll-px-0 sm:px-0 lg:grid lg:grid-cols-6 lg:overflow-visible">
              {top.map((p, i) => (
                <li key={p.token} className="w-40 shrink-0 snap-start lg:w-auto">
                  <Link href={projectPath(p.token)} className="group block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <LogoTile token={p.token} name={p.name} hasLogo={p.hasLogo} className="aspect-square w-full text-4xl group-hover:ring-white/30" />
                    <Swatches colors={p.colors} className={cn("mt-2 h-1.5", !p.colors.length && "invisible")} />
                    <span className="mt-3 flex items-baseline gap-2 text-sm"><span className="text-muted-foreground tabular-nums">{i + 1}</span><span className="truncate font-medium">{p.name}</span></span>
                    <span className="block font-heading text-xl font-extrabold tracking-tight tabular-nums">{usd(p.market!.volume24hUsd)}</span>
                    <Status claimed={p.claimed} />
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        )}

        <div className="grid gap-x-12 gap-y-14 lg:grid-cols-[minmax(0,1fr)_260px]">
          <section aria-labelledby="projects" className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 id="projects" className="font-heading text-2xl font-extrabold tracking-tight">Projects</h2>
              <label className="relative w-full sm:w-72">
                <span className="sr-only">Search projects</span>
                <LuSearch aria-hidden="true" className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input ref={search} type="search" value={q} onChange={(e) => { setQ(e.target.value); setCount(PAGE); }} placeholder="Name, ticker or contract" className="h-11 pl-9" />
              </label>
            </div>
            <div role="group" aria-label="Filter projects" className="mt-4 flex gap-6 overflow-x-auto border-b border-white/10">
              {FILTERS.map((f) => (
                <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => { setFilter(f.id); setCount(PAGE); }}
                  className={cn("-mb-px min-h-11 shrink-0 border-b-2 text-sm whitespace-nowrap transition-colors", filter === f.id ? "border-foreground font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
                  {f.label} {list && <span className="ml-0.5 text-xs text-muted-foreground tabular-nums">{all.filter(f.keep).length}</span>}
                </button>
              ))}
            </div>

            <Table className="table-fixed">
              <caption className="sr-only">Robinhood Chain projects with a page on Lumeo</caption>
              <TableHeader>
                <TableRow className="border-white/10 hover:bg-transparent">
                  <TableHead scope="col" className="h-11 pl-0 text-xs text-muted-foreground">Project</TableHead>
                  <TableHead scope="col" className="hidden w-24 text-xs text-muted-foreground md:table-cell">Site colors</TableHead>
                  {COLUMNS.map((c) => (
                    <TableHead key={c.key} scope="col" aria-sort={sort === c.key ? "descending" : "none"} className={cn("w-28 px-0 text-right", c.className)}>
                      <button type="button" onClick={() => setSort(c.key)} className={cn("inline-flex min-h-11 items-center gap-1 text-xs transition-colors hover:text-foreground", sort === c.key ? "text-foreground" : "text-muted-foreground")}>
                        {sort === c.key && <LuArrowDown aria-hidden="true" className="size-3" />}{c.label}
                      </button>
                    </TableHead>
                  ))}
                  <TableHead scope="col" className="hidden w-28 pr-0 text-right text-xs text-muted-foreground sm:table-cell">Page</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!list && !error && Array.from({ length: 10 }, (_, i) => (
                  <TableRow key={i} className="border-white/[0.06]"><TableCell colSpan={6} className="px-0"><span className="block h-11 animate-pulse rounded bg-white/[0.04]" /></TableCell></TableRow>
                ))}
                {shown.slice(0, count).map((p) => (
                  <TableRow key={p.token} className="relative border-white/[0.06] hover:bg-white/[0.03]">
                    <TableCell className="py-2.5 pl-px">
                      <Link href={projectPath(p.token)} className="flex items-center gap-3 outline-none after:absolute after:inset-0 after:rounded focus-visible:after:ring-2 focus-visible:after:ring-ring">
                        <LogoTile token={p.token} name={p.name} hasLogo={p.hasLogo} className="size-11" />
                        <span className="min-w-0">
                          <span className="flex items-baseline gap-2"><span className="truncate font-medium">{p.name}</span><span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{p.symbol}</span></span>
                          <span className="block truncate text-xs text-muted-foreground"><span className="sm:hidden"><Status claimed={p.claimed} /> · </span>{p.market?.pairCreatedAt ? `pool ${age(p.market.pairCreatedAt)} old` : p.symbol}</span>
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{p.colors.length ? <Swatches colors={p.colors} className="h-5 w-16" /> : <span className="text-xs text-muted-foreground">Not read</span>}</TableCell>
                    {COLUMNS.map((c) => (
                      <TableCell key={c.key} className={cn("px-0 text-right tabular-nums", sort === c.key ? "font-medium" : "text-foreground/75", c.className)}>
                        {p.market ? (c.key === "trades24h" ? full(p.market.trades24h) : usd(p.market[c.key])) : "No data"}
                      </TableCell>
                    ))}
                    <TableCell className="hidden pr-0 text-right sm:table-cell"><Status claimed={p.claimed} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {list && !shown.length && (
              <p className="py-14 text-center text-sm text-muted-foreground">
                {!list.length ? "No project has cleared the bar yet. Lumeo checks new pools every few minutes."
                  : q ? <>Nothing matches &ldquo;{q}&rdquo;. A project shows up here once it clears <a href="#how" className="underline underline-offset-4 hover:text-foreground">the bar</a>.</>
                    : filter === "claimed" ? "No team has claimed its page yet." : "No project fits this filter right now."}
              </p>
            )}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground" aria-live="polite">{list && shown.length > 0 && `Showing ${Math.min(count, shown.length)} of ${shown.length}`}</p>
              {shown.length > count && <Button variant="outline" className="h-10 rounded-lg px-4" onClick={() => setCount(count + PAGE)}>Show more</Button>}
            </div>
          </section>

          <aside className="space-y-10 lg:pt-1">
            <div className="rounded-xl border border-white/10 bg-card p-5">
              <h2 className="font-heading text-lg leading-tight font-extrabold tracking-tight">Is one of these yours?</h2>
              <p className="mt-2 text-sm text-muted-foreground">Unclaimed pages are made by Lumeo from public data. The teams have not approved them. Claim yours to set the kit, or ask for it to be removed.</p>
              <Button variant="secondary" className="mt-4 h-10 w-full rounded-lg" onClick={find}>Find your page</Button>
            </div>
            {latest.length > 0 && (
              <section aria-labelledby="latest">
                <h2 id="latest" className="text-sm font-medium">Just listed</h2>
                <ul className="mt-2 divide-y divide-white/[0.06]">
                  {latest.map((p) => (
                    <li key={p.token}>
                      <Link href={projectPath(p.token)} className="flex items-center gap-3 rounded py-2.5 text-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                        <LogoTile token={p.token} name={p.name} hasLogo={p.hasLogo} className="size-9" />
                        <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                        <span className="text-xs text-muted-foreground tabular-nums">{age(Date.parse(p.listedAt))} ago</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>

        <section id="how" aria-labelledby="how-title" className="scroll-mt-24">
          <h2 id="how-title" className="max-w-xl font-heading text-3xl leading-tight font-extrabold tracking-tight text-balance sm:text-4xl">From a new pool to a page its team controls</h2>
          <ol className="mt-8 grid overflow-hidden rounded-xl border border-white/10 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="border-white/10 p-6 not-first:border-t md:not-first:border-t-0 md:not-first:border-l">
                <span className="font-heading text-3xl font-extrabold text-muted-foreground/60 tabular-nums">{i + 1}</span>
                <h3 className="mt-6 font-medium">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
          <Link href="/hub" className="mt-6 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium hover:underline">See the brand pages teams publish themselves<LuArrowRight aria-hidden="true" className="size-4" /></Link>
        </section>
      </div>
    </>
  );
}
