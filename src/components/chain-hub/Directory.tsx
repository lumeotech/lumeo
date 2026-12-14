"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { LuArrowDown, LuArrowRight, LuBadgeCheck, LuLayoutGrid, LuSearch, LuSlidersHorizontal, LuTable2 } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BAR, projectPath, type ListItem } from "@/lib/chain-hub";
import { ALL, BACK_KEY, choose, FAMILIES, familyOf, LIQUIDITY, PAGE, readQuery, SORTS, writeQuery, type Family, type Query, type Sort, type View } from "@/lib/chain-list";
import { cn } from "@/lib/utils";
import BrandTile from "./BrandTile";
import LogoTile from "./LogoTile";
import Reach from "./Reach";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 3 });
const usd = (n: number) => `$${compact.format(n)}`;
const full = (n: number) => n.toLocaleString("en-US");
const HOUR = 3_600_000;
const VIEW_KEY = "lumeo.chainhub.view";

function age(ms: number) {
  const h = Math.max(0, Date.now() - ms) / HOUR;
  return h < 1 ? `${Math.max(1, Math.round(h * 60))}m` : h < 48 ? `${Math.round(h)}h` : `${Math.floor(h / 24)}d`;
}

const COLUMNS: { sort: Sort; label: string; from: string }[] = [
  { sort: "volume", label: "Volume 24h", from: "sm:table-cell" },
  { sort: "liquidity", label: "Liquidity", from: "sm:table-cell" },
  { sort: "trades", label: "Trades 24h", from: "md:table-cell" },
];
/** A phone has room for one figure: the one the list is sorted by. */
const column = (c: (typeof COLUMNS)[number], sort: Sort) => cn("px-0 text-right", c.sort === (sort === "new" ? "volume" : sort) ? "" : `hidden ${c.from}`);
/** A project's figure for a sort, as the tiles and the table print it. */
const figure = (p: ListItem, sort: Sort) => !p.market ? "No data" : sort === "trades" ? full(p.market.trades24h) : usd(sort === "liquidity" ? p.market.liquidityUsd : p.market.volume24hUsd);
const UNIT: Record<Sort, string> = { volume: "24h volume", liquidity: "liquidity", trades: "trades in 24h", new: "24h volume" };

const STEPS = [
  { title: "Lumeo finds it", text: `A project is listed once its pool holds $${full(BAR.liquidityUsd)}, sees ${BAR.trades24h} trades in a day, is a day old, and has a website or X account on DEX Screener.` },
  { title: "Its own site fills the kit", text: "Logo, colors and fonts are read from the project's website and labeled with where each one was found. Figures link to their source." },
  { title: "The team takes over", text: "A DNS record, an X post, a GitHub repo or the launch wallet proves the brand is yours. Then you set the kit, lock it and run the page." },
];

/** The hero's pixel field. Every cell is a color one of the listed projects uses on its own site. */
function PixelField({ list }: { list: ListItem[] }) {
  const cells = useMemo(() => {
    const colors = list.flatMap((p) => p.colors).filter(Boolean);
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
      {colors.filter(Boolean).map((c) => <span key={c} title={c} className="flex-1" style={{ background: c }} />)}
    </span>
  );
}

function Status({ claimed }: { claimed: boolean }) {
  return claimed
    ? <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300"><LuBadgeCheck aria-hidden="true" className="size-3.5" />Claimed</span>
    : <span className="text-xs text-amber-200/80">Unclaimed</span>;
}

/** The last list read in this visit. Coming back from a project page, the directory is drawn whole at once, so the browser can return to the same place. */
let kept: ListItem[] | null = null;

/** /hub/robinhood: the chain's listed projects as brand visuals or a table, with filters that combine. The view lives in the address. */
export default function Directory() {
  const [list, setList] = useState<ListItem[] | null>(kept);
  const [error, setError] = useState<string | null>(null);
  // On the first load the server's HTML has the default view, so the address is read after it. Later visits read it at once.
  const [v, setV] = useState<Query>(() => (kept ? readQuery(window.location.search) : ALL));
  const [mine, setMine] = useState<View | null>(() => (kept ? savedView() : null));
  const [open, setOpen] = useState(false);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sync = () => setV(readQuery(window.location.search));
    sync(); setMine(savedView());
    window.addEventListener("popstate", sync);
    const read = () => fetch("/api/chain-hub");
    // The server can be too busy for one request and fine a second later.
    read().then((r) => (r.status < 500 ? r : new Promise((go) => setTimeout(go, 1200)).then(read))).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (r.ok) setList(kept = j.projects as ListItem[]); else if (!kept) setError(j.error ?? "The directory could not be read.");
    }).catch(() => { if (!kept) setError("The directory could not be read. Check your connection and reload."); });
    return () => window.removeEventListener("popstate", sync);
  }, []);
  useEffect(() => { try { sessionStorage.setItem(BACK_KEY, writeQuery(v)); } catch { /* the back link opens the default view */ } }, [v]);

  /** Changes the view and its address. A filter makes a step the back button undoes; typing and "show more" do not. */
  const go = (next: Partial<Query>, how: "pushState" | "replaceState" = "pushState") => {
    const q = { ...v, show: PAGE, ...next };
    setV(q);
    window.history[how](null, "", window.location.pathname + writeQuery(q) + window.location.hash);
  };
  const setView = (view: View) => { setMine(view); try { localStorage.setItem(VIEW_KEY, view); } catch { /* kept in the address */ } go({ view, show: v.show }); };

  const all = useMemo(() => list ?? [], [list]);
  const shown = useMemo(() => choose(all, v, Date.now()), [all, v]);
  const view = v.view ?? mine ?? "brands";
  const total = (k: "volume24hUsd" | "liquidityUsd" | "trades24h") => all.reduce((n, p) => n + (p.market?.[k] ?? 0), 0);
  const oldest = Math.min(...all.flatMap((p) => (p.market ? [Date.parse(p.market.checkedAt)] : [])));
  const claimed = all.filter((p) => p.claimed).length;
  const families = useMemo(() => { const has = new Set(all.map((p) => familyOf(p.colors))); return (Object.keys(FAMILIES) as Family[]).filter((f) => has.has(f)); }, [all]);
  const inPanel = [v.kit, v.x, v.fresh, v.claimed, v.liquidity, v.color].filter(Boolean).length;
  const clear = () => go({ ...ALL, view: v.view, sort: v.sort });

  const find = () => {
    search.current?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    search.current?.focus({ preventScroll: true });
  };

  const figures = [
    { label: "Projects", value: full(all.length), note: claimed ? `${claimed} claimed by their team` : "none claimed by a team yet" },
    { label: "Volume, 24 hours", value: usd(total("volume24hUsd")), note: `${full(total("trades24h"))} trades` },
    { label: "Liquidity", value: usd(total("liquidityUsd")), note: "main pool of each" },
    { label: "Brand kits", value: full(all.filter((p) => p.hasLogo).length), note: "read from sites or set by the team" },
  ];
  const toggles = [
    { on: v.kit, label: "Has a kit", set: () => go({ kit: !v.kit }) },
    { on: v.x, label: "Has X", set: () => go({ x: !v.x }) },
    { on: v.fresh, label: "New this week", set: () => go({ fresh: !v.fresh }) },
    // Nobody has claimed yet: a filter that always comes up empty is not offered.
    ...(claimed || v.claimed ? [{ on: v.claimed, label: "Claimed", set: () => go({ claimed: !v.claimed }) }] : []),
  ];
  const chip = (on: boolean) => cn("inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg px-3.5 text-sm whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring sm:h-9 sm:px-3", on ? "bg-foreground font-medium text-background" : "bg-white/[0.07] text-foreground/80 hover:bg-white/[0.12] hover:text-foreground");
  const select = "h-11 min-w-0 flex-1 rounded-lg border-transparent bg-white/[0.07] px-3 hover:bg-white/[0.12] data-[size=default]:h-11 sm:h-9 sm:flex-none sm:data-[size=default]:h-9 dark:bg-white/[0.07] dark:hover:bg-white/[0.12]";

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

      <div className="mx-auto max-w-6xl space-y-24 px-4 pt-14 pb-24 sm:px-6">
        {error ? <p role="alert" className="rounded-lg bg-white/[0.04] p-8 text-center text-muted-foreground">{error}</p> : (
          <section aria-labelledby="projects">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
              <h2 id="projects" className="font-heading text-2xl font-extrabold tracking-tight">Projects</h2>
              <div role="group" aria-label="View" className="flex gap-1 sm:order-last">
                {([["brands", "Brands", LuLayoutGrid], ["table", "Table", LuTable2]] as const).map(([id, label, Icon]) => (
                  <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)} className={chip(view === id)}><Icon aria-hidden="true" className="size-4" />{label}</button>
                ))}
              </div>
              <label className="relative w-full sm:ml-auto sm:w-72">
                <span className="sr-only">Search projects</span>
                <LuSearch aria-hidden="true" className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input ref={search} type="search" value={v.q} onChange={(e) => go({ q: e.target.value }, "replaceState")} placeholder="Name, ticker, X or contract" className="h-11 pl-9 sm:h-9" />
              </label>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Select value={v.sort} onValueChange={(sort) => go({ sort: sort as Sort })}>
                <SelectTrigger aria-label="Sort by" className={select}><SelectValue /></SelectTrigger>
                <SelectContent position="popper">{(Object.keys(SORTS) as Sort[]).map((k) => <SelectItem key={k} value={k} className="min-h-10">{SORTS[k]}</SelectItem>)}</SelectContent>
              </Select>
              <button type="button" aria-expanded={open} aria-controls="filters" onClick={() => setOpen(!open)} className={cn(chip(false), "flex-1 sm:hidden")}><LuSlidersHorizontal aria-hidden="true" className="size-4" />Filters{inPanel > 0 && ` (${inPanel})`}</button>
              <div id="filters" className={cn("w-full flex-wrap items-center gap-2 sm:contents", open ? "flex" : "hidden")}>
                <Select value={String(v.liquidity)} onValueChange={(n) => go({ liquidity: Number(n) })}>
                  <SelectTrigger aria-label="Minimum liquidity" className={cn(select, "basis-full sm:basis-auto")}><SelectValue /></SelectTrigger>
                  <SelectContent position="popper">{LIQUIDITY.map((n) => <SelectItem key={n} value={String(n)} className="min-h-10">{n ? `${usd(n)}+ liquidity` : "Any liquidity"}</SelectItem>)}</SelectContent>
                </Select>
                {toggles.map((t) => <button key={t.label} type="button" aria-pressed={t.on} onClick={t.set} className={chip(t.on)}>{t.label}</button>)}
                {families.length > 1 && (
                  <div role="group" aria-label="Brand color" className="grid w-full auto-cols-fr grid-flow-col sm:flex sm:w-auto">
                    {families.map((f) => (
                      <button key={f} type="button" aria-label={FAMILIES[f].label} title={FAMILIES[f].label} aria-pressed={v.color === f} onClick={() => go({ color: v.color === f ? null : f })} className="group grid h-11 place-items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-9 sm:w-8">
                        <span className={cn("size-5 rounded-full ring-1 ring-white/20 ring-offset-2 ring-offset-background transition-shadow group-hover:ring-white/60", v.color === f && "ring-2 ring-white group-hover:ring-white")} style={{ background: FAMILIES[f].swatch }} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 flex min-h-11 flex-wrap items-center justify-between gap-x-6 text-sm text-muted-foreground">
              <p>{view === "brands" ? "Each visual is an example Lumeo drew from the project's own site, not a post by its team." : "Figures are each project's main pool on DEX Screener."}</p>
              <p className="flex items-center gap-3"><span aria-live="polite" className="tabular-nums">{list && `${full(shown.length)} of ${full(all.length)} projects`}</span>
                {(inPanel > 0 || v.q) && <button type="button" onClick={clear} className="inline-flex min-h-11 items-center rounded text-foreground underline decoration-white/30 underline-offset-4 outline-none hover:decoration-white focus-visible:ring-2 focus-visible:ring-ring">Clear filters</button>}</p>
            </div>

            {list && !shown.length ? (
              <div className="py-20 text-center">
                <p className="font-heading text-xl font-extrabold tracking-tight">{all.length ? "No project fits all of this" : "No project has cleared the bar yet"}</p>
                <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{!all.length ? "Lumeo checks new pools every few minutes." : <>{v.q ? <>Nothing matches &ldquo;{v.q}&rdquo;{inPanel > 0 && " with these filters"}. </> : "Try fewer filters. "}A project shows up once it clears <a href="#how" className="underline underline-offset-4 hover:text-foreground">the bar</a>.</>}</p>
                {all.length > 0 && <Button variant="secondary" className="mt-6 h-11 rounded-lg px-5" onClick={clear}>Show all {full(all.length)} projects</Button>}
              </div>
            ) : view === "brands" ? (
              <ul className="mt-4 grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
                {!list && Array.from({ length: 6 }, (_, i) => <li key={i}><span className="block aspect-video animate-pulse rounded-xl bg-white/[0.05]" /><span className="mt-3 block h-11" /></li>)}
                {shown.slice(0, v.show).map((p) => (
                  <li key={p.token} className="group relative min-w-0">
                    <div className="overflow-hidden rounded-xl ring-1 ring-white/10 transition-shadow group-hover:ring-white/35"><BrandTile p={p} /></div>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <Link href={projectPath(p.token)} className="block truncate font-medium outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring">{p.name}</Link>
                        <p className="truncate text-xs text-muted-foreground"><span className="text-foreground/80 tabular-nums">{figure(p, v.sort)}</span> {UNIT[v.sort]} · {v.sort === "new" ? `listed ${age(Date.parse(p.listedAt))} ago` : p.hasLogo || p.colors.some(Boolean) ? <Status claimed={p.claimed} /> : "No kit read yet"}</p>
                      </div>
                      <Reach name={p.name} token={p.token} x={p.x} className="-mr-2" />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Table className="mt-1 table-fixed">
                <caption className="sr-only">Robinhood Chain projects with a page on Lumeo</caption>
                <TableHeader>
                  <TableRow className="border-white/10 hover:bg-transparent">
                    <TableHead scope="col" className="h-11 pl-0 text-xs text-muted-foreground">Project</TableHead>
                    <TableHead scope="col" className="hidden w-28 text-xs text-muted-foreground md:table-cell">Site colors</TableHead>
                    {COLUMNS.map((c) => (
                      <TableHead key={c.sort} scope="col" aria-sort={v.sort === c.sort ? "descending" : "none"} className={cn("w-28", column(c, v.sort))}>
                        <button type="button" onClick={() => go({ sort: c.sort })} className={cn("inline-flex min-h-11 items-center gap-1 rounded text-xs outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring", v.sort === c.sort ? "text-foreground" : "text-muted-foreground")}>
                          {v.sort === c.sort && <LuArrowDown aria-hidden="true" className="size-3" />}{c.label}
                        </button>
                      </TableHead>
                    ))}
                    <TableHead scope="col" className="hidden w-24 pr-0 sm:table-cell"><span className="sr-only">X and contract</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {!list && Array.from({ length: 10 }, (_, i) => (
                    <TableRow key={i} className="border-white/[0.06]"><TableCell colSpan={6} className="px-0"><span className="block h-11 animate-pulse rounded bg-white/[0.04]" /></TableCell></TableRow>
                  ))}
                  {shown.slice(0, v.show).map((p) => (
                    <TableRow key={p.token} className="relative border-white/[0.06] hover:bg-white/[0.03]">
                      <TableCell className="py-2.5 pl-px">
                        <Link href={projectPath(p.token)} className="flex items-center gap-3 outline-none after:absolute after:inset-0 after:rounded focus-visible:after:ring-2 focus-visible:after:ring-ring">
                          <LogoTile token={p.token} name={p.name} hasLogo={p.hasLogo} colors={p.colors} className="size-11" />
                          <span className="min-w-0">
                            <span className="flex items-baseline gap-2"><span className="truncate font-medium">{p.name}</span><span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{p.symbol}</span></span>
                            <span className="block truncate text-xs text-muted-foreground"><Status claimed={p.claimed} />{p.market?.pairCreatedAt ? ` · pool ${age(p.market.pairCreatedAt)} old` : ""}</span>
                          </span>
                        </Link>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">{p.colors.some(Boolean) ? <Swatches colors={p.colors} className="h-5 w-16" /> : <span className="text-xs text-muted-foreground">Not read</span>}</TableCell>
                      {COLUMNS.map((c) => (
                        <TableCell key={c.sort} className={cn("tabular-nums", v.sort === c.sort ? "font-medium" : "text-foreground/75", column(c, v.sort))}>{figure(p, c.sort)}</TableCell>
                      ))}
                      <TableCell className="hidden py-0 pr-0 sm:table-cell"><Reach name={p.name} token={p.token} x={p.x} className="justify-end" /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {shown.length > v.show && <div className="mt-10 text-center"><Button variant="secondary" className="h-11 rounded-lg px-6" onClick={() => go({ show: v.show + PAGE }, "replaceState")}>Show {Math.min(PAGE, shown.length - v.show)} more</Button></div>}
          </section>
        )}

        <section id="how" aria-labelledby="how-title" className="scroll-mt-24">
          <h2 id="how-title" className="max-w-xl font-heading text-3xl leading-tight font-extrabold tracking-tight text-balance sm:text-4xl">From a new pool to a page its team controls</h2>
          <p className="mt-4 max-w-xl text-foreground/75">Unclaimed pages are made by Lumeo from public data, and the teams have not approved them. If one is yours, open it to claim it or to have it removed.</p>
          <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <h3 className="font-medium"><span className="mr-2 text-muted-foreground tabular-nums">{i + 1}</span>{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
          <Link href="/hub" className="mt-8 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium hover:underline">See the brand pages teams publish themselves<LuArrowRight aria-hidden="true" className="size-4" /></Link>
        </section>
      </div>
    </>
  );
}

function savedView(): View | null {
  try { const s = localStorage.getItem(VIEW_KEY); return s === "brands" || s === "table" ? s : null; } catch { return null; }
}
