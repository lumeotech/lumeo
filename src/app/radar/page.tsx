import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { IconType } from "react-icons";
import { LuArrowUpRight, LuBell, LuEqual, LuRadar, LuSearch, LuShieldAlert, LuShieldCheck, LuSparkles, LuX } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import RefreshEvery from "@/components/RefreshEvery";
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
const TONE: Record<Call, string> = {
  lifted: "bg-amber-300/15 text-amber-200 ring-amber-300/30",
  copycat: "bg-rose-400/15 text-rose-200 ring-rose-400/30",
  official: "bg-emerald-400/15 text-emerald-200 ring-emerald-400/30",
  unclear: "bg-white/[0.06] text-muted-foreground ring-white/15",
};
const focus = "focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none";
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

function Logo({ src, alt, size, className = "" }: { src: string | null; alt: string; size: number; className?: string }) {
  const box = `shrink-0 overflow-hidden rounded-lg bg-white/[0.07] object-cover text-[0px] ${className}`; // text-[0px]: a broken picture shows no alt text spilling out
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt={alt} width={size} height={size} loading="lazy" referrerPolicy="no-referrer" className={box} style={{ width: size, height: size }} /> : <span aria-hidden="true" className={box} style={{ width: size, height: size }} />;
}

/** The launch's logo, and beside it what it copied: the side-by-side is the proof. */
function Pair({ l, o, size }: { l: Checked; o: Original | null; size: number }) {
  if (!o) return <Logo src={l.logo} alt={`${l.name || l.symbol} logo`} size={size} />;
  return (
    <span className="flex shrink-0 items-center gap-1">
      <Logo src={l.logo} alt={`${l.name || l.symbol} logo`} size={size} className="ring-1 ring-rose-400/50" />
      <LuEqual aria-label="same as" className="size-3 text-muted-foreground" />
      {o.logo ? <Logo src={o.logo} alt={`${o.label} logo`} size={size} className="ring-1 ring-emerald-400/50" />
        : <span className="grid place-items-center rounded-lg bg-emerald-400/10 font-mono text-[11px] text-emerald-200 ring-1 ring-emerald-400/40" style={{ width: size, height: size }}>{o.label.replace(/^[@$]/, "").slice(0, 2)}</span>}
    </span>
  );
}

function Row({ l, o, href, open }: { l: Checked; o: Original | null; href: string; open: boolean }) {
  const v = l.verdict!, fresh = Date.now() - Date.parse(l.at) < 10 * 60_000;
  return (
    <li>
      <Link href={href} scroll={false} aria-current={open ? "true" : undefined} className={`flex min-h-16 items-center gap-3 px-3 py-2.5 transition hover:bg-white/[0.04] ${open ? "bg-white/[0.06]" : ""} ${focus}`}>
        <Pair l={l} o={o} size={36} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            {fresh && <span aria-label="new" className="size-1.5 shrink-0 rounded-full bg-emerald-300" />}
            <span className="truncate text-sm font-semibold">{l.name || l.symbol}</span>
            <span className="truncate font-mono text-[11px] text-muted-foreground">${l.symbol}</span>
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span className={`shrink-0 rounded-full px-2 py-px text-[11px] font-medium ring-1 ${TONE[v.call]}`}>{CALL_LABEL[v.call]}</span>
            <span className="truncate text-xs text-muted-foreground">{o ? `copies ${o.label}` : v.text}</span>
          </span>
        </span>
        <span className="shrink-0 self-start pt-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">{ago(l.at)}</span>
      </Link>
    </li>
  );
}

function Column({ title, Icon, tone, rows, more, link, className = "" }: { title: string; Icon: IconType; tone: string; className?: string; rows: Checked[]; more: string; link: (l: Checked) => { href: string; o: Original | null; open: boolean } }) {
  return (
    <section aria-label={title} className={`flex min-w-0 flex-col rounded-2xl bg-white/[0.02] ring-1 ${tone} ${className}`}>
      <h2 className="flex items-center gap-2 px-3 pt-3 pb-2 text-sm font-semibold"><Icon aria-hidden="true" className="size-4" />{title}</h2>
      {rows.length ? <ul className="divide-y divide-white/[0.06]">{rows.map((l) => <Row key={l.token} l={l} {...link(l)} />)}</ul>
        : <p className="px-3 pb-4 text-sm text-muted-foreground">Nothing in the last checks.</p>}
      <Link href={more} className={`mt-auto inline-flex min-h-11 items-center justify-center border-t border-white/[0.06] text-xs text-muted-foreground hover:text-foreground ${focus}`}>See all</Link>
    </section>
  );
}

/** The open launch: both logos large, the reason, and where to go next. */
function Panel({ l, o, close }: { l: Checked; o: Original | null; close: string }) {
  const v = l.verdict!;
  const a = "inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm ring-1 ring-white/15 transition hover:bg-white/[0.06] " + focus;
  return (
    <>
      <Link href={close} scroll={false} aria-hidden="true" tabIndex={-1} className="fixed inset-0 z-40 bg-black/50 lg:hidden" />
      <aside aria-labelledby="panel-title" className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-3xl bg-[#111010] p-5 ring-1 ring-white/10 lg:inset-x-auto lg:top-20 lg:right-4 lg:bottom-4 lg:w-[400px] lg:rounded-3xl">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p id="panel-title" className="truncate font-heading text-2xl font-extrabold tracking-tight">{l.name || l.symbol}</p>
            <p className="font-mono text-xs text-muted-foreground">${l.symbol} · {short(l.token)} · {ago(l.at)} ago</p>
          </div>
          <Link href={close} scroll={false} aria-label="Close" className={`grid size-11 shrink-0 place-items-center rounded-full ring-1 ring-white/15 hover:bg-white/[0.06] ${focus}`}><LuX aria-hidden="true" className="size-4" /></Link>
        </div>
        <div className="mt-5 flex items-center justify-center gap-4 rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/10">
          <figure className="text-center">
            <Logo src={l.logo} alt={`${l.name || l.symbol} logo`} size={112} className={o ? "ring-2 ring-rose-400/60" : ""} />
            <figcaption className="mt-2 text-xs text-muted-foreground">{o ? "This launch" : "Its logo"}</figcaption>
          </figure>
          {o && <>
            <LuEqual aria-label="same as" className="size-5 text-muted-foreground" />
            <figure className="text-center">
              {o.logo ? <Logo src={o.logo} alt={`${o.label} logo`} size={112} className="ring-2 ring-emerald-400/60" />
                : <span className="grid size-28 place-items-center rounded-lg bg-emerald-400/10 px-2 text-center text-sm font-semibold break-all text-emerald-200 ring-2 ring-emerald-400/50">{o.label}</span>}
              <figcaption className="mt-2 text-xs text-muted-foreground">The original</figcaption>
            </figure>
          </>}
        </div>
        <p className="mt-5"><span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${TONE[v.call]}`}>{CALL_LABEL[v.call]}</span></p>
        <p className="mt-3 text-sm leading-relaxed">{v.text}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          {o && (o.external ? <a className={a} href={o.href} rel="noopener noreferrer nofollow" target="_blank">See {o.label}<LuArrowUpRight aria-hidden="true" className="size-3.5" /></a> : <Link className={a} href={o.href}>{o.label}&apos;s Hub page</Link>)}
          {v.call === "official" && <Link className={a} href={projectPath(l.token)}>Its Hub page</Link>}
          <a className={a} href={pons(l.token)} rel="noopener noreferrer" target="_blank">On Pons<LuArrowUpRight aria-hidden="true" className="size-3.5" /></a>
          {l.x && <a className={a} href={`https://x.com/${l.x}`} rel="noopener noreferrer nofollow" target="_blank">Lists @{l.x}<LuArrowUpRight aria-hidden="true" className="size-3.5" /></a>}
          {(v.call === "copycat" || v.call === "lifted") && <Link className={a} href="/watch">Report it</Link>}
        </div>
        <p className="mt-5 text-xs text-muted-foreground">A flag is not proof. A team can post its contract after launch, and Lumeo reads only the bio of the X account and the home page of the site a launch lists.</p>
      </aside>
    </>
  );
}

function MostCopied({ top }: { top: Copied[] }) {
  return (
    <section aria-labelledby="most-copied" className="flex flex-wrap items-center gap-2">
      <h2 id="most-copied" className="mr-1 text-xs font-medium text-muted-foreground">Most copied this week</h2>
      {top.map((c) => {
        const inner = <><span className="truncate">{c.name}</span><span className="font-mono text-rose-200 tabular-nums">×{c.copies}</span></>, cls = `inline-flex min-h-9 max-w-56 items-center gap-2 rounded-full bg-white/[0.04] px-3 text-xs ring-1 ring-white/10 hover:bg-white/[0.08] ${focus}`;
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
    list ? null : store.recent(12).catch(none),
    list ? null : store.recent(12, ["copycat", "lifted"]).catch(none),
    list ? null : store.recent(12, ["official"]).catch(none),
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
  const chip = (c: Call | "flagged", label: string, n?: number) => (
    <Link key={c} href={show === c ? "/radar" : `/radar?show=${c}`} aria-current={show === c ? "page" : undefined}
      className={`inline-flex min-h-10 items-center gap-2 rounded-full px-3.5 text-sm ring-1 transition ${c === "flagged" ? "ring-white/15" : TONE[c]} ${show === c ? "ring-2 ring-white/70" : "hover:brightness-125"} ${focus}`}>
      {label}{n !== undefined && <span className="font-mono tabular-nums">{n}</span>}
    </Link>
  );

  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[360px] bg-hero-glow" />
      <SiteHeader here="radar" />
      <main className="mx-auto max-w-7xl space-y-5 px-4 pt-8 pb-20 sm:px-6">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
          <h1 className="font-heading text-3xl leading-none font-extrabold tracking-[-0.04em] sm:text-4xl">Copycat radar</h1>
          <p className="flex items-center gap-2 pb-1 font-mono text-xs tracking-wider text-emerald-300 uppercase"><LuRadar aria-hidden="true" className="size-3.5" />Robinhood Chain · every launch on Pons · checked every 5 minutes</p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <form action="/radar" role="search" className="flex min-w-0 flex-1 gap-2">
            <label htmlFor="radar-q" className="sr-only">Contract, name, ticker, X account, site or post</label>
            <input id="radar-q" name="q" defaultValue={find} maxLength={200} autoComplete="off" spellCheck={false} placeholder="Paste a contract, @handle, site or post, or type a name"
              className={`min-h-12 min-w-0 flex-1 rounded-full bg-white/[0.04] px-5 text-base ring-1 ring-white/15 placeholder:text-muted-foreground sm:text-sm ${focus}`} />
            <button type="submit" className={`inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-5 text-sm font-medium text-black transition hover:bg-white/90 ${focus}`}><LuSearch aria-hidden="true" className="size-4" />Check</button>
          </form>
          <Link href="/hub/robinhood" className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-sm ring-1 ring-white/15 transition hover:bg-white/[0.06] ${focus}`}><LuBell aria-hidden="true" className="size-4" />Alert me when I&apos;m copied</Link>
        </div>

        <nav aria-label="Filter by verdict, last 24 hours" className="flex flex-wrap items-center gap-2">
          {chip("copycat", CALL_LABEL.copycat, counts?.copycat)}
          {chip("lifted", CALL_LABEL.lifted, counts?.lifted)}
          {chip("official", CALL_LABEL.official, counts?.official)}
          {chip("unclear", CALL_LABEL.unclear, counts?.unclear)}
          <span className="ml-1 text-xs text-muted-foreground">last 24 hours</span>
        </nav>

        {top.length > 0 && !list && <MostCopied top={top} />}

        {!store ? <p className="text-sm text-muted-foreground">The radar is not running here.</p> : list ? (
          <section aria-labelledby="results" className="space-y-3">
            <div className="flex items-center gap-3">
              <h2 id="results" className="text-lg font-semibold">{find ? <>Results for &ldquo;{find}&rdquo;</> : TITLE[show!]}</h2>
              <Link href="/radar" className={`ml-auto inline-flex min-h-11 items-center text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline ${focus}`}>Back to the live view</Link>
            </div>
            {rows?.length ? <ul className="grid divide-y divide-white/[0.06] overflow-hidden rounded-2xl ring-1 ring-white/10 md:grid-cols-2 md:divide-y-0 md:[&>li]:border-b md:[&>li]:border-white/[0.06]">{rows.map((l) => <Row key={l.token} l={l} {...link(l)} />)}</ul>
              : <p className="text-sm text-muted-foreground">{find ? <>No launch the radar checked matches that. It reads Pons launches of the last two days. <Link className="underline underline-offset-2 hover:text-foreground" href={`/check?q=${encodeURIComponent(find)}`}>Run a brand check on it</Link>.</> : "Nothing here yet. New launches are checked every 5 minutes."}</p>}
          </section>
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            <Column title="Just launched" Icon={LuSparkles} tone="ring-white/10" rows={latest ?? []} more="/radar?show=all" link={link} />
            <Column title="Flagged" Icon={LuShieldAlert} tone="ring-rose-400/30" rows={flagged ?? []} more="/radar?show=flagged" link={link} className="max-md:order-first" />
            <Column title="Official" Icon={LuShieldCheck} tone="ring-emerald-400/30" rows={official ?? []} more="/radar?show=official" link={link} />
          </div>
        )}

        <p className="max-w-3xl text-xs text-muted-foreground">
          A flag is not proof. An Official launch gets its page on the <Link className="underline underline-offset-2 hover:text-foreground" href="/hub/robinhood">Official Hub</Link> right away, for the team to claim; it joins the directory once it clears the activity bar. Every brand on the Hub is compared with each new launch, by name and by its X profile picture.
        </p>
      </main>
      <SiteFooter />
      {current && <Panel l={current} o={originalOf(current, twins)} close={url({})} />}
      <RefreshEvery seconds={60} />
    </div>
  );
}
