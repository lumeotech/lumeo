"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { LuBadgeCheck, LuExternalLink, LuInfo, LuLoaderCircle, LuPencil, LuShieldCheck, LuTrash2 } from "react-icons/lu";
import LayoutSvg from "@/components/LayoutSvg";
import BrandCheck from "@/components/proof/BrandCheck";
import { sourceOf } from "@/components/LinkKitReview";
import { Button } from "@/components/ui/button";
import type { Alike, Live } from "@/lib/brand-alarm";
import { planCard, type CardSpec } from "@/lib/cards";
import { addressUrl, claimLabel, DEXSCREENER, exampleLine, listColors, tokenUrl, xHandleOfUrl, type ChainProject } from "@/lib/chain-hub";
import { chartPath } from "@/lib/chart";
import { statsSpec } from "@/lib/data-cards";
import { kitFromStored } from "@/lib/design/kits";
import { chainVisuals } from "@/lib/chain-visuals";
import { formatById } from "@/lib/formats";
import type { HubKit } from "@/lib/hub";
import { palette, type Kit } from "@/lib/kit";
import type { Layout } from "@/lib/layout";
import { shortLine, type RepoPost } from "@/lib/repo-posts";
import { cn } from "@/lib/utils";
import BrandAlarm from "./BrandAlarm";
import EmbedSnippet from "./EmbedSnippet";
import { ClaimPanel, savedKey, TakedownPanel, TeamEditor } from "./Claim";
import { pageKit, type ShownKit } from "./kit";
import Reach from "./Reach";
import Visuals from "./Visuals";

const FONT_NAME = { display: "Bricolage Grotesque", text: "Instrument Sans", mono: "JetBrains Mono" } as const;
const ROLE = ["Background", "Accent", "Text", "Extra"];
const FACE_CLASS = { display: "font-heading font-extrabold tracking-tight", text: "font-sans font-medium", mono: "font-mono" } as const;
const card = "overflow-hidden rounded-xl bg-white/[0.05]";
const h2 = "font-heading text-2xl font-extrabold tracking-tight";
const usd = (n: number) => `$${Math.trunc(n).toLocaleString("en-US")}`;
const day = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

function useShownKit(p: ChainProject | null): { shown: ShownKit | null; busy: boolean } {
  const [shown, setShown] = useState<ShownKit | null>(null);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let off = false;
    setBusy(true);
    (p ? pageKit(p) : Promise.resolve(null)).then((s) => { if (!off) { setShown(s); setBusy(false); } }, () => { if (!off) { setShown(null); setBusy(false); } });
    return () => { off = true; };
  }, [p]);
  return { shown, busy };
}

function Visual({ layout, kit, label, unclaimed, name, seed }: { layout: Layout; kit: HubKit; label: string; unclaimed: boolean; name: string; seed: number }) {
  const k = useMemo(() => kitFromStored(kit), [kit]);
  return (
    <figure>
      <div className="overflow-hidden rounded-xl ring-1 ring-white/10">
      <LayoutSvg layout={layout} logoSrc={kit.logo.src} bg={{ imageUrl: null, palette: palette(k), seed }} label={label} /></div>
      {unclaimed && <figcaption className="mt-2 text-xs text-amber-200/80">Example by Lumeo, not from {name}</figcaption>}
    </figure>
  );
}

/** The Stats card, read from the chain in this browser: the token's transfers over the last 15 minutes, with its proof QR. */
function useStats(token: string) {
  const [state, setState] = useState<{ spec: CardSpec; path: string } | { error: string } | null>(null);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const ac = new AbortController();
    (async () => {
      const { latestSpec, readChart } = await import("@/lib/chain-read");
      const spec = await latestSpec(token, 9_000, "transfers", 12, ac.signal);
      const d = await readChart(spec, { signal: ac.signal, onProgress: setProgress });
      return { spec: statsSpec(d), path: chartPath(spec) };
    })().then(setState, (e) => { if (!ac.signal.aborted) setState({ error: (e as Error).message }); });
    return () => ac.abort();
  }, [token]);
  return { state, progress };
}

function Figure({ label, value, href }: { label: string; value: string; href: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`${label}: ${value}. Source: DEX Screener`} className="group block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <span className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors group-hover:text-foreground">{label}<LuExternalLink aria-hidden="true" className="size-3 opacity-60" /></span>
      <span className="mt-1 block font-heading text-2xl font-extrabold tracking-tight tabular-nums sm:text-3xl">{value}</span>
    </a>
  );
}

function Fact({ label, href, nofollow, children }: { label: ReactNode; href?: string; nofollow?: boolean; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <dt className="flex shrink-0 items-center gap-1.5 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate">{href ? <a href={href} target="_blank" rel={`noopener noreferrer${nofollow ? " nofollow" : ""}`} className="inline-flex min-h-11 items-center underline decoration-white/25 underline-offset-4 hover:decoration-white">{children}</a> : children}</dd>
    </div>
  );
}

const WELCOME_LINE = "Our official page is live";
/** What a team posts after claiming: the visuals in its kit with the news, and the words to go with them. */
function WelcomeKit({ name, token, visuals, logoSrc }: { name: string; token: string; visuals: ReturnType<typeof chainVisuals>; logoSrc: string }) {
  const [copied, setCopied] = useState(false);
  const text = `Our official page on the Robinhood Chain Hub is live: the contract, our links and our brand kit in one place. If a token uses the ${name} name, it shows up there.\n\nhttps://lumeo.technology/hub/robinhood/${token}`;
  return (
    <section aria-labelledby="welcome" className="space-y-4">
      <h2 id="welcome" className="font-heading text-2xl font-extrabold tracking-tight">Welcome kit</h2>
      <p className="max-w-xl text-sm text-muted-foreground">The brand is yours now. Here are five ready visuals in your kit that say so, and a post to go with them. Change the words before you post if you like.</p>
      <Visuals visuals={visuals} name={name} logoSrc={logoSrc} unclaimed={false} />
      <div className="rounded-xl bg-white/[0.04] p-4 ring-1 ring-white/10">
        <p className="text-sm whitespace-pre-line">{text}</p>
        <Button variant="secondary" className="mt-3 h-10 rounded-lg" onClick={() => void navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>{copied ? "Copied" : "Copy the post"}</Button>
      </div>
    </section>
  );
}

/** On an unclaimed page: a post that tells the team its page is waiting, tagging its X account. The visitor posts it. */
function TellTeam({ token, name, x }: { token: string; name: string; x: string }) {
  const text = `@${x} ${name}'s page on the Robinhood Chain Hub is ready for your team to claim: the contract, your links and a brand kit, plus an alarm when a launch copies your name or logo.\n\nhttps://lumeo.technology/hub/robinhood/${token}`;
  return (
    <section aria-labelledby="tell" className="space-y-3">
      <h2 id="tell" className="text-sm font-medium">Know the team?</h2>
      <p className="text-xs text-muted-foreground">Tell @{x} the page is waiting. Only the team can claim it.</p>
      <a href={`https://x.com/intent/post?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white/[0.06] px-4 text-sm ring-1 ring-white/10 transition hover:ring-white/25 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"><LuExternalLink aria-hidden="true" className="size-3.5" />Tell them on X</a>
    </section>
  );
}

/** The live badge for a project's own site or README: it reads this page, so it changes when the brand is claimed. */
function BadgeBox({ token, name }: { token: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const page = `https://lumeo.technology/hub/robinhood/${token}`, img = `https://lumeo.technology/api/badge/${token}`;
  const html = `<a href="${page}"><img src="${img}" alt="${name.replace(/"/g, "")} on the Robinhood Chain Hub" height="22"></a>`;
  return (
    <section aria-labelledby="badge" className="space-y-3">
      <h2 id="badge" className="text-sm font-medium">Badge for your site</h2>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/badge/${token}`} alt={`${name}'s badge`} height={22} className="h-[22px] w-auto" />
      <p className="text-xs text-muted-foreground">It reads this page live: Unclaimed, Official (from the copycat radar), then Claimed once the team proves the brand.</p>
      <div className="flex gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg bg-white/[0.05] px-3 py-2.5 font-mono text-xs select-all" title={html}>{html}</code>
        <Button variant="secondary" className="h-10 shrink-0 rounded-lg" onClick={() => void navigator.clipboard?.writeText(html).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>{copied ? "Copied" : "Copy"}</Button>
      </div>
    </section>
  );
}

export default function ProjectView({ token }: { token: string }) {
  const [p, setP] = useState<ChainProject | null>(null);
  const [names, setNames] = useState<{ alikes: Alike[]; live: Live | null }>({ alikes: [], live: null });
  const [radar, setRadar] = useState<{ text: string; checkedAt: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<"claim" | "remove" | "edit" | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const [pushed, setPushed] = useState<RepoPost | null>(null);
  const { shown, busy } = useShownKit(p);
  const stats = useStats(token);

  useEffect(() => {
    setKey(savedKey(token));
    if (window.location.hash === "#claim") setPanel("claim");
    if (window.location.hash === "#remove") setPanel("remove");
    fetch(`/api/chain-hub/${token}`, { cache: "no-store" }).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.project) { setRadar(j.radar ?? null); setNames({ alikes: (j.alikes as Alike[] | undefined) ?? [], live: (j.live as Live | undefined) ?? null }); setPushed(((j.pushes as RepoPost[] | undefined) ?? []).map((x) => ({ ...x, text: shortLine(x.text, j.project.team?.name ?? j.project.name) })).find((x) => x.text.length <= 60) ?? null); setP(j.project as ChainProject); } else setError(j.error ?? "This page could not be read.");
    }).catch(() => setError("This page could not be read. Check your connection."));
  }, [token]);

  const kitObj: Kit | null = useMemo(() => (shown ? kitFromStored(shown.kit) : null), [shown]);
  // The newest change in the team's repo first: the page then says what the project shipped last.
  const line = p ? (pushed ? { text: pushed.text, from: `the newest change in ${pushed.url.split("/").slice(2, 5).join("/")}` } : p.team?.tagline ? { text: p.team.tagline, from: "the team's tagline" } : exampleLine(p)) : null;
  const words = line?.text;
  const visuals = useMemo(() => (p && shown ? chainVisuals(kitFromStored(shown.kit), {
    token: p.token, name: p.team?.name ?? p.name, symbol: p.symbol, site: p.links.website ? new URL(p.links.website).hostname.replace(/^www\./, "") : null,
    line: words!, market: p.market, plate: shown.plate,
  }) : []), [p, shown, words]);
  // Welcome kit: the same five places to post, with the news of the claim as the words.
  const welcome = useMemo(() => (p?.claim && shown ? chainVisuals(kitFromStored(shown.kit), {
    token: p.token, name: p.team?.name ?? p.name, symbol: p.symbol, site: p.links.website ? new URL(p.links.website).hostname.replace(/^www\./, "") : null,
    line: WELCOME_LINE, market: p.market, plate: shown.plate,
  }) : []), [p, shown]);
  const statsLayout = useMemo(() => {
    if (!kitObj || !stats.state || "error" in stats.state) return null;
    try { return planCard(kitObj, formatById("post-16x9")!, stats.state.spec, 7)[0] ?? null; } catch { return null; }
  }, [kitObj, stats.state]);

  if (removed) return <p className="rounded-xl border border-white/10 p-8 text-center text-muted-foreground">This page has been removed. Lumeo will not list this token again.</p>;
  if (error) return <p className="rounded-xl border border-white/10 p-8 text-center text-muted-foreground">{error}</p>;
  if (!p) return <p className="flex items-center justify-center gap-2 p-12 text-muted-foreground"><LuLoaderCircle className="size-4 animate-spin" aria-hidden="true" />Reading the page…</p>;

  const name = p.team?.name ?? p.name;
  const unclaimed = !p.claim;
  const links = p.team?.links ?? [];
  const x = links.map((l) => xHandleOfUrl(l.url)).find(Boolean) ?? p.links.x, site = links.find((l) => /^website$/i.test(l.label))?.url ?? p.links.website;
  const host = p.links.website ? new URL(p.links.website).hostname.replace(/^www\./, "") : null;
  // What the row under the name does not already show.
  const more = links.filter((l) => l.url !== site && xHandleOfUrl(l.url) !== x);
  const ground = shown?.kit.colors[0] ?? "#141211";
  const siteColors = p.draft?.ok ? listColors(null, p.draft.colors) : [];
  // The panels open under the header, so a button further down brings them into view.
  const openTop = (which: "claim" | "remove") => () => { setPanel(which); window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };

  return (
    <div className="space-y-12 pb-24">
      {unclaimed ? (
        <div role="note" className="flex items-start gap-3 rounded-xl border border-amber-300/25 bg-amber-400/[0.06] p-4 text-sm">
          <LuInfo aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-300" />
          <p className="text-amber-100/80"><span className="font-medium text-amber-100">Unclaimed. Made by Lumeo from public data.</span> {name}&apos;s team did not make or approve this page. The draft kit comes from {host ?? "the project's public profile"}, the figures from Robinhood Chain and DEX Screener.</p>
        </div>
      ) : (
        <div role="note" className="flex items-start gap-3 rounded-xl border border-emerald-300/25 bg-emerald-400/[0.06] p-4 text-sm">
          <LuShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-300" />
          <p className="text-emerald-100/80"><span className="font-medium text-emerald-100">Claimed by the team.</span> Proved through {claimLabel(p.claim!)} on {day(Date.parse(p.claim!.at))}. The kit below is the one the team locked.</p>
        </div>
      )}

      <header className="space-y-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-start">
          <div className="grid size-16 shrink-0 place-items-center rounded-xl p-3 md:size-32 md:p-6" style={{ background: ground }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {shown ? <img src={shown.kit.logo.src} alt={`${name} logo`} className="max-h-full w-auto max-w-full object-contain" /> : <span aria-hidden="true" className="font-heading text-3xl font-extrabold" style={{ color: siteColors[1] || "#A8A29A" }}>{[...name][0]}</span>}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] text-balance break-words sm:text-6xl">{name}{p.symbol && <span className="ml-3 align-middle font-sans text-base font-medium tracking-normal text-muted-foreground">{p.symbol}</span>}</h1>
            <Reach words name={name} token={p.token} x={x} site={site} className="mt-4" />
            {p.team?.tagline ? <p className="mt-4 max-w-xl text-foreground/75">{p.team.tagline}</p>
              : p.draft?.ok && p.draft.description ? <p className="mt-4 line-clamp-2 max-w-xl text-foreground/75" title={p.draft.description}>{p.draft.description}</p> : null}
            {radar && <p className="mt-3 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full bg-emerald-400/10 px-3 py-1.5 text-sm text-emerald-100 ring-1 ring-emerald-400/30"><LuBadgeCheck aria-hidden="true" className="size-4 shrink-0 text-emerald-300" /><span className="font-medium">Official on the radar.</span><span className="text-emerald-100/80">{radar.text}{radar.checkedAt && <> Checked {new Date(radar.checkedAt).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}.</>}</span><Link href={`/radar?q=${p.token}`} className="underline underline-offset-2 hover:text-white">See it</Link></p>}
            {p.status === "below" && <p className="mt-2 text-sm text-amber-200/80">Below the activity bar right now, so it is not in the directory.</p>}
          </div>
          {unclaimed ? <Button className="h-11 shrink-0 rounded-lg px-5" onClick={() => setPanel("claim")}><LuBadgeCheck />Claim this brand</Button>
            : key && <Button variant="secondary" className="h-11 shrink-0 rounded-lg px-5" onClick={() => setPanel("edit")}><LuPencil />Edit page</Button>}
        </div>

        {panel === "claim" && <ClaimPanel project={p} onClose={() => setPanel(null)} onClaimed={(np, k) => { setP(np); setKey(k); setPanel("edit"); }} />}
        {panel === "remove" && <TakedownPanel project={p} ownerKey={key} onClose={() => setPanel(null)} onRemoved={() => setRemoved(true)} />}
        {panel === "edit" && key && <TeamEditor project={p} ownerKey={key} start={shown?.kit ?? null} onClose={() => setPanel(null)} onSaved={setP} />}

        {p.market && (
          <div>
            <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
              <Figure label="Volume, 24 hours" value={usd(p.market.volume24hUsd)} href={p.market.url} />
              <Figure label="Trades, 24 hours" value={p.market.trades24h.toLocaleString("en-US")} href={p.market.url} />
              <Figure label="Liquidity" value={usd(p.market.liquidityUsd)} href={p.market.url} />
              <Figure label="Pool opened" value={p.market.pairCreatedAt ? day(p.market.pairCreatedAt) : "Not given"} href={p.market.url} />
            </div>
            <p className="mt-4 text-xs text-muted-foreground">From the token&apos;s main pool on DEX Screener, read {new Date(p.market.checkedAt).toUTCString().slice(5, 22)} UTC. Each figure opens that pool.</p>
          </div>
        )}
      </header>

      <div className="grid gap-x-12 gap-y-14 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-14">
          {shown && visuals.length > 0 && (
            <section aria-labelledby="examples">
              <h2 id="examples" className={h2}>{unclaimed ? "Example visuals" : "Visuals in the kit"}</h2>
              <p className="mt-1 mb-4 max-w-xl text-sm text-muted-foreground">{visuals.length === 5 ? "Five" : "Four"} places to post, drawn in this kit by Lumeo. The post&apos;s words are {line!.from}{pushed || line!.from === "the token's name" ? "" : ", as written"}.{unclaimed ? ` ${name} did not post them.` : ""}</p>
              <Visuals visuals={visuals} name={name} logoSrc={shown.kit.logo.src} unclaimed={unclaimed} />
            </section>
          )}

          {!unclaimed && shown && welcome.length > 0 && <WelcomeKit name={name} token={p.token} visuals={welcome} logoSrc={shown.kit.logo.src} />}

          <section aria-labelledby="kit">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 id="kit" className={h2}>Brand kit</h2>
              <p className={cn("text-sm", unclaimed ? "text-amber-200/80" : "text-emerald-300")}>{unclaimed ? "Draft, auto-generated" : "Locked by the team"}</p>
            </div>
            {busy ? <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><LuLoaderCircle className="size-4 animate-spin" aria-hidden="true" />Finishing the kit…</p>
              : !shown ? (
                <div className={cn(card, "mt-4 space-y-5 p-5 text-sm text-muted-foreground")}>
                  <p>{p.draft && !p.draft.ok ? `Lumeo could not read a kit from ${host ?? "the project's profile"}: ${p.draft.error}` : p.draft ? "No logo could be read from the site." : "Lumeo has not read this project's site yet. It reads a few sites every few minutes."}
                  {unclaimed && " The team can claim the page and upload the real kit."}</p>
                  {siteColors.some(Boolean) && (
                    <ul aria-label="Colors the site uses" className="flex flex-wrap gap-4">
                      {siteColors.filter(Boolean).map((c) => <li key={c}><span className="block h-14 w-24 rounded-md ring-1 ring-white/15" style={{ background: c }} /><span className="mt-2 block font-mono text-xs">{c}</span></li>)}
                    </ul>
                  )}
                </div>
              ) : (
                <div className={cn(card, "mt-4")}>
                  <div className="grid grid-cols-2">
                    {[ground, ground.toUpperCase() === "#FFFFFF" ? "#0B0A0A" : "#FFFFFF"].map((bg) => (
                      <div key={bg} className="grid h-44 place-items-center p-8" style={{ background: bg }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={shown.kit.logo.src} alt="" className="max-h-24 w-auto max-w-full object-contain" />
                      </div>
                    ))}
                  </div>
                  <ul className="grid grid-cols-2 sm:flex">
                    {shown.kit.colors.slice(0, shown.kit.useExtra ? 4 : 3).map((c, i) => {
                      const src = shown.found ? sourceOf(c, shown.found) : null;
                      const standIn = src?.text.startsWith("Set by");
                      return (
                        <li key={i} className="min-w-0 flex-1 p-4">
                          <span className="block h-14 rounded-md ring-1 ring-white/15" style={{ background: c }} />
                          <span className="mt-3 block text-sm font-medium">{ROLE[i]}</span>
                          <span className="block font-mono text-xs text-muted-foreground">{c}</span>
                          {src && <span title={src.text} className={cn("mt-1 line-clamp-2 text-xs break-words", standIn ? "text-amber-200/80" : "text-muted-foreground")}>{standIn ? "Lumeo's stand-in, not from the site" : src.text}</span>}
                        </li>
                      );
                    })}
                  </ul>
                  <div className="grid sm:grid-cols-2">
                    {([["Headlines", shown.kit.display, "headline"], ["Text", shown.kit.body, "body"]] as const).map(([label, face, role]) => {
                      const own = p.draft?.ok && !p.team ? p.draft.fonts?.[role] : null;
                      return (
                        <div key={label} className="p-4">
                          <p className="text-xs text-muted-foreground">{label}</p>
                          <p className={cn("mt-1 truncate text-2xl", FACE_CLASS[face])}>{FONT_NAME[face]}</p>
                          {own && <p className="mt-1 text-xs text-muted-foreground">The site uses {own}</p>}
                        </div>
                      );
                    })}
                  </div>
                  <p className="p-4 text-xs text-muted-foreground">{unclaimed ? `Logo as found on ${p.draft?.ok ? p.draft.source : "the site"}, shown as-is. The kit's files can be downloaded once the team claims the page.` : shown.kit.logo.name}</p>
                </div>
              )}
          </section>

          <section aria-labelledby="check">
            <h2 id="check" className={h2}>Is it really {name}?</h2>
            <p className="mt-1 mb-4 max-w-xl text-sm text-muted-foreground">Saw an account, a site or a post that uses this brand? Paste it here.</p>
            <BrandCheck brand={{ token: p.token, name }} />
          </section>

          <section aria-labelledby="alarm">
            <h2 id="alarm" className={h2}>Brand alarm</h2>
            <BrandAlarm token={p.token} name={name} {...names} claimed={!unclaimed} ownerKey={key} onClaim={openTop("claim")} />
          </section>

          {!unclaimed && <section aria-labelledby="embed">
            <h2 id="embed" className={h2}>Official card for your site</h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">Paste one line where people ask for the contract. The card reads this page, so a changed link shows up on its own.</p>
            <EmbedSnippet token={p.token} name={name} />
          </section>}

          {(shown || busy) && <section aria-labelledby="live">
            <h2 id="live" className={h2}>Live stats card</h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">Every transfer in the newest 9,000 blocks, counted in your browser. The QR on the card opens the same blocks again.</p>
            <div className="mt-4">
              {statsLayout && shown ? <Visual layout={statsLayout} kit={shown.kit} label="Stats card" unclaimed={unclaimed} name={name} seed={7} />
                : <p className={cn(card, "grid aspect-video place-items-center p-6 text-center text-sm text-muted-foreground")}>
                  {stats.state && "error" in stats.state ? `The chain did not answer: ${stats.state.error}` : `Reading the newest 9,000 blocks… ${Math.round(stats.progress * 100)}%`}
                </p>}
              {stats.state && !("error" in stats.state) && <a href={stats.state.path} className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium hover:underline">Check these blocks<LuExternalLink aria-hidden="true" className="size-3.5" /></a>}
            </div>
          </section>}
        </div>

        <aside className="min-w-0 space-y-10 lg:sticky lg:top-24 lg:self-start">
          <section aria-labelledby="facts">
            <h2 id="facts" className="text-sm font-medium">Facts</h2>
            <dl className="mt-2 divide-y divide-white/[0.06] text-sm">
              {more.map((l) => <Fact key={l.url} label={l.label} href={l.url} nofollow>{new URL(l.url).hostname.replace(/^www\./, "")}</Fact>)}
              <Fact label="Block explorer" href={tokenUrl(p.token)}>Open contract</Fact>
              {p.launch && <Fact label="Launched on Pons by" href={addressUrl(p.launch.wallet)}><span className="font-mono text-xs" title={`Transaction ${p.launch.tx}, block ${p.launch.block}`}>{short(p.launch.wallet)}</span></Fact>}
              <Fact label="DEX Screener" href={`${DEXSCREENER.replace("api.", "")}/robinhood/${p.token}`}>Open token</Fact>
              {p.draft?.ok && !p.team && <Fact label="Kit read">{day(Date.parse(p.draft.readAt))}</Fact>}
              <Fact label="Listed">{day(Date.parse(p.createdAt))}</Fact>
            </dl>
          </section>
          <section aria-labelledby="run" className="rounded-xl bg-white/[0.05] p-5">
            <h2 id="run" className="font-heading text-lg leading-tight font-extrabold tracking-tight">{unclaimed ? `Do you run ${name}?` : "Something wrong?"}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{unclaimed ? "Prove it with a DNS record, a post from your X account, a file in your GitHub repo, or the wallet that launched the token. Then you set the kit, lock it and decide what this page shows." : "The team controls this page. To remove it, use the team's proof or owner key."}</p>
            {unclaimed && <Button className="mt-4 h-10 w-full rounded-lg" onClick={openTop("claim")}>Claim this brand</Button>}
            <Button variant="ghost" className="mt-2 h-10 w-full rounded-lg text-muted-foreground" onClick={openTop("remove")}><LuTrash2 />Ask to remove this page</Button>
          </section>
          {unclaimed && x && <TellTeam token={p.token} name={name} x={x} />}
          <BadgeBox token={p.token} name={name} />
        </aside>
      </div>
    </div>
  );
}
