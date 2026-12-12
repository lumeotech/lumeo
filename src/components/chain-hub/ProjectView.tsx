"use client";

import { useEffect, useMemo, useState } from "react";
import { FaXTwitter } from "react-icons/fa6";
import { LuBadgeCheck, LuExternalLink, LuGlobe, LuInfo, LuLoaderCircle, LuPencil, LuShieldCheck, LuTrash2 } from "react-icons/lu";
import LayoutSvg from "@/components/LayoutSvg";
import { prepare, sourceOf, tinted } from "@/components/LinkKitReview";
import { Button } from "@/components/ui/button";
import { planCard, type CardSpec } from "@/lib/cards";
import { addressUrl, claimLabel, DEXSCREENER, exampleLine, tokenUrl, type ChainProject } from "@/lib/chain-hub";
import { chartPath } from "@/lib/chart";
import { statsSpec } from "@/lib/data-cards";
import { kitFromStored } from "@/lib/design/kits";
import { formatById } from "@/lib/formats";
import type { HubKit } from "@/lib/hub";
import { healthiestColors } from "@/lib/kit-library";
import { palette, type Kit } from "@/lib/kit";
import { planLayouts, type Layout } from "@/lib/layout";
import { proposeKit, type FoundColor } from "@/lib/link-kit";
import { parseAnnouncement } from "@/lib/parse";
import { cn } from "@/lib/utils";
import { ClaimPanel, savedKey, TakedownPanel, TeamEditor } from "./Claim";

const FONT_NAME = { display: "Bricolage Grotesque", text: "Instrument Sans", mono: "JetBrains Mono" } as const;
const ROLE = ["Background", "Accent", "Text", "Extra"];
const card = "rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-4 ring-1 ring-white/10";
const usd = (n: number) => `$${Math.trunc(n).toLocaleString("en-US")}`;
const day = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/** The kit a page shows: the team's, as locked; else the draft, finished here from what the reader found (as the Studio's review does). */
type ShownKit = { kit: HubKit; found: FoundColor[] | null };
function useShownKit(p: ChainProject | null): { shown: ShownKit | null; busy: boolean } {
  const [shown, setShown] = useState<ShownKit | null>(null);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let off = false;
    setBusy(true);
    (async () => {
      if (!p) return null;
      if (p.team) return { kit: p.team.kit, found: null };
      if (!p.draft?.ok) return null;
      const logos = (await Promise.all(p.draft.logos.map(prepare))).filter((l) => !!l);
      if (!logos.length) return null;
      const found = [...p.draft.colors, ...logos.slice(0, 2).flatMap((l) => l.pixels)];
      const prop = proposeKit(found);
      const { colors } = healthiestColors(prop.colors, prop.useExtra, logos[0].aspect);
      const kit: HubKit = {
        name: p.draft.name || p.name, colors: colors.map((c) => c.toUpperCase()), useExtra: prop.useExtra, display: p.draft.fonts?.display ?? "display", body: p.draft.fonts?.text ?? "text",
        logo: { src: tinted(logos[0].src, colors[2]), aspect: logos[0].aspect, name: `${p.draft.source} ${logos[0].label}`.toLowerCase() },
      };
      return { kit, found };
    })().then((s) => { if (!off) { setShown(s); setBusy(false); } }, () => { if (!off) { setShown(null); setBusy(false); } });
    return () => { off = true; };
  }, [p]);
  return { shown, busy };
}

function Visual({ layout, kit, label, unclaimed, name, seed }: { layout: Layout; kit: HubKit; label: string; unclaimed: boolean; name: string; seed: number }) {
  const k = useMemo(() => kitFromStored(kit), [kit]);
  return (
    <figure className="relative overflow-hidden rounded-xl ring-1 ring-white/10">
      <LayoutSvg layout={layout} logoSrc={kit.logo.src} bg={{ imageUrl: null, palette: palette(k), seed }} label={label} />
      {unclaimed && <figcaption className="absolute top-2 left-2 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-medium text-amber-200 ring-1 ring-amber-300/30 backdrop-blur">Example by Lumeo · not from {name}</figcaption>}
    </figure>
  );
}

/** A post in the kit with words from the site (or a plain fact), drawn as the Studio draws it. */
function useExample({ kit, text, format, seed }: { kit: HubKit; text: string; format: "post-16x9" | "square"; seed: number }) {
  return useMemo(() => {
    try {
      const ls = planLayouts(kitFromStored(kit), formatById(format)!, parseAnnouncement(text), seed, {});
      return ls.find((l) => l.pass) ?? ls[0] ?? null;
    } catch { return null; }
  }, [kit, text, format, seed]);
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

function Figure({ label, value, href, source }: { label: string; value: string; href: string; source: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`${label}: ${value}. Source: ${source}`} className="group block rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/[0.06] transition hover:ring-white/20">
      <span className="block text-xs text-muted-foreground">{label}</span>
      <span className="font-heading text-xl font-extrabold tracking-tight tabular-nums">{value}</span>
      <span className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground group-hover:text-foreground">{source}<LuExternalLink aria-hidden="true" className="size-3" /></span>
    </a>
  );
}

export default function ProjectView({ token }: { token: string }) {
  const [p, setP] = useState<ChainProject | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<"claim" | "remove" | "edit" | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const { shown, busy } = useShownKit(p);
  const stats = useStats(token);

  useEffect(() => {
    setKey(savedKey(token));
    if (window.location.hash === "#claim") setPanel("claim");
    if (window.location.hash === "#remove") setPanel("remove");
    fetch(`/api/chain-hub/${token}`, { cache: "no-store" }).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.project) setP(j.project as ChainProject); else setError(j.error ?? "This page could not be read.");
    }).catch(() => setError("This page could not be read. Check your connection."));
  }, [token]);

  const kitObj: Kit | null = useMemo(() => (shown ? kitFromStored(shown.kit) : null), [shown]);
  const line = p ? (p.team?.tagline ? { text: p.team.tagline, from: "the team's tagline" } : exampleLine(p)) : null;
  const post = useExample({ kit: shown?.kit ?? PLACEHOLDER_KIT, text: line?.text ?? "x", format: "post-16x9", seed: 3 });
  const square = useExample({ kit: shown?.kit ?? PLACEHOLDER_KIT, text: line?.text ?? "x", format: "square", seed: 5 });
  const statsLayout = useMemo(() => {
    if (!kitObj || !stats.state || "error" in stats.state) return null;
    try { return planCard(kitObj, formatById("post-16x9")!, stats.state.spec, 7)[0] ?? null; } catch { return null; }
  }, [kitObj, stats.state]);

  if (removed) return <p className="rounded-3xl bg-white/[0.03] p-8 text-center text-muted-foreground ring-1 ring-white/10">This page has been removed. Lumeo will not list this token again.</p>;
  if (error) return <p className="rounded-3xl bg-white/[0.03] p-8 text-center text-muted-foreground ring-1 ring-white/10">{error}</p>;
  if (!p) return <p className="flex items-center justify-center gap-2 p-12 text-muted-foreground"><LuLoaderCircle className="size-4 animate-spin" aria-hidden="true" />Reading the page…</p>;

  const name = p.team?.name ?? p.name;
  const unclaimed = !p.claim;
  const site = p.links.website ? new URL(p.links.website).hostname.replace(/^www\./, "") : null;
  const ground = shown?.kit.colors[0] ?? "#0f0d0c";

  return (
    <div className="space-y-12 pb-20">
      {unclaimed ? (
        <div role="note" className="flex flex-col gap-4 rounded-3xl bg-amber-400/[0.07] p-5 ring-1 ring-amber-300/25 sm:flex-row sm:items-center">
          <LuInfo aria-hidden="true" className="size-6 shrink-0 text-amber-300" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-medium text-amber-100">Unclaimed · auto-generated by Lumeo from public data</p>
            <p className="text-sm text-amber-100/75">{name}&apos;s team did not make or approve this page. Lumeo read the draft kit from {site ?? "the project's public profile"} and the figures from Robinhood Chain and DEX Screener. If you run {name}, claim it to fix the kit and control the page.</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button className="rounded-full" onClick={() => setPanel("claim")}><LuBadgeCheck />Claim this brand</Button>
            <Button variant="ghost" className="rounded-full text-muted-foreground" onClick={() => setPanel("remove")}><LuTrash2 />Ask to remove</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 rounded-3xl bg-emerald-400/[0.07] p-5 ring-1 ring-emerald-300/25 sm:flex-row sm:items-center">
          <LuShieldCheck aria-hidden="true" className="size-6 shrink-0 text-emerald-300" />
          <p className="min-w-0 flex-1 text-sm text-emerald-100/90"><span className="font-medium text-emerald-100">Claimed by the team.</span> Proved through {claimLabel(p.claim!)} on {day(Date.parse(p.claim!.at))}. The kit below is the one the team locked.</p>
          {key ? <Button variant="secondary" className="rounded-full" onClick={() => setPanel("edit")}><LuPencil />Edit page</Button>
            : <Button variant="ghost" className="rounded-full text-muted-foreground" onClick={() => setPanel("remove")}><LuTrash2 />Remove</Button>}
        </div>
      )}

      {panel === "claim" && <ClaimPanel project={p} onClose={() => setPanel(null)} onClaimed={(np, k) => { setP(np); setKey(k); setPanel("edit"); }} />}
      {panel === "remove" && <TakedownPanel project={p} ownerKey={key} onClose={() => setPanel(null)} onRemoved={() => setRemoved(true)} />}
      {panel === "edit" && key && <TeamEditor project={p} ownerKey={key} start={shown?.kit ?? null} onClose={() => setPanel(null)} onSaved={setP} />}

      <header className="flex flex-col gap-6 sm:flex-row sm:items-center">
        <div className="grid size-24 shrink-0 place-items-center rounded-3xl p-4 ring-1 ring-white/10" style={{ background: ground }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {shown ? <img src={shown.kit.logo.src} alt={`${name} logo`} className="max-h-16 w-auto max-w-full object-contain" /> : <span className="font-heading text-3xl font-extrabold text-muted-foreground">{name.slice(0, 1)}</span>}
        </div>
        <div className="min-w-0 space-y-2">
          <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">Robinhood Chain{p.symbol ? ` · $${p.symbol}` : ""}{p.status === "below" ? " · below Lumeo's activity bar" : ""}</p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-5xl">{name}</h1>
          {p.team?.tagline ? <p className="text-lg text-muted-foreground">{p.team.tagline}</p>
            : p.draft?.ok && p.draft.description ? <p className="text-muted-foreground">{p.draft.description} <span className="text-xs">(from {p.draft.source})</span></p> : null}
          <ul className="flex flex-wrap gap-2 pt-1 text-sm">
            {(p.team?.links.length ? p.team.links.map((l) => ({ label: l.label, url: l.url })) : [
              ...(p.links.website ? [{ label: site!, url: p.links.website }] : []),
              ...(p.links.x ? [{ label: `@${p.links.x}`, url: `https://x.com/${p.links.x}` }] : []),
            ]).map((l) => (
              <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-card px-3 py-1.5 ring-1 ring-white/10 hover:ring-white/25">{/^https:\/\/(x|twitter)\.com\//.test(l.url) ? <FaXTwitter aria-hidden="true" className="size-3 text-orange-300" /> : <LuGlobe aria-hidden="true" className="size-3.5 text-orange-300" />}{l.label}</a></li>
            ))}
            <li><a href={tokenUrl(p.token)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-card px-3 py-1.5 font-mono text-xs ring-1 ring-white/10 hover:ring-white/25">{short(p.token)}<LuExternalLink aria-hidden="true" className="size-3" /></a></li>
          </ul>
        </div>
      </header>

      <section aria-labelledby="live" className="space-y-4">
        <div>
          <h2 id="live" className="font-heading text-2xl font-extrabold tracking-tight">Live on Robinhood Chain</h2>
          <p className="mt-1 text-sm text-muted-foreground">Every figure links to where it comes from.{p.market ? ` Pool figures checked ${new Date(p.market.checkedAt).toUTCString().slice(5, 22)} UTC.` : ""}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {p.market && <>
            <Figure label="Liquidity, deepest pool" value={usd(p.market.liquidityUsd)} href={p.market.url} source="DEX Screener" />
            <Figure label="Volume, 24 hours" value={usd(p.market.volume24hUsd)} href={p.market.url} source="DEX Screener" />
            <Figure label="Trades, 24 hours" value={p.market.trades24h.toLocaleString("en-US")} href={p.market.url} source="DEX Screener" />
            {p.market.pairCreatedAt && <Figure label="Pool opened" value={day(p.market.pairCreatedAt)} href={p.market.url} source="DEX Screener" />}
          </>}
          {p.launch && <Figure label="Launched on Pons by" value={short(p.launch.wallet)} href={`${addressUrl(p.launch.wallet)}`} source={`transaction ${short(p.launch.tx)}, block ${p.launch.block.toLocaleString("en-US")}`} />}
        </div>
        <div className={cn(card, "grid gap-4 md:grid-cols-[3fr_2fr] md:items-center")}>
          <div className="min-h-40">
            {statsLayout && shown ? <Visual layout={statsLayout} kit={shown.kit} label="Stats card" unclaimed={unclaimed} name={name} seed={7} />
              : <p className="grid h-40 place-items-center rounded-xl bg-black/30 text-sm text-muted-foreground">
                {stats.state && "error" in stats.state ? `The chain did not answer: ${stats.state.error}` : !shown && !busy ? "No kit to draw the card in yet." : `Reading the newest 9,000 blocks… ${Math.round(stats.progress * 100)}%`}
              </p>}
          </div>
          <div className="space-y-2 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Stats card, read from the chain in your browser</p>
            <p>Every Transfer of the token in the newest 9,000 blocks (the card says how long that was), counted from the blocks themselves. The QR on the card opens the same blocks again.</p>
            {stats.state && !("error" in stats.state) && <a href={stats.state.path} className="inline-flex items-center gap-1 text-orange-300 hover:underline">Check these blocks<LuExternalLink aria-hidden="true" className="size-3" /></a>}
          </div>
        </div>
      </section>

      <section aria-labelledby="kit" className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="kit" className="font-heading text-2xl font-extrabold tracking-tight">Brand kit</h2>
          {unclaimed ? <span className="rounded-full bg-amber-400/10 px-3 py-1 text-xs font-medium text-amber-200 ring-1 ring-amber-300/25">Draft · unclaimed, auto-generated</span>
            : <span className="rounded-full bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-200 ring-1 ring-emerald-300/25">Locked by the team</span>}
        </div>
        {busy ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><LuLoaderCircle className="size-4 animate-spin" aria-hidden="true" />Finishing the kit…</p>
          : !shown ? (
            <p className={cn(card, "text-sm text-muted-foreground")}>
              {p.draft && !p.draft.ok ? `Lumeo could not read a kit from ${site ?? "the project's profile"}: ${p.draft.error}` : p.draft ? "No logo could be read from the site." : "Lumeo has not read this project's site yet. It reads a few sites every few minutes."}
              {unclaimed && " The team can claim the page and upload the real kit."}
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              <div className={cn(card, "grid grid-cols-2 gap-3")}>
                {[ground, "#FFFFFF"].map((bg) => (
                  <div key={bg} className="grid h-36 place-items-center rounded-2xl p-6 ring-1 ring-white/10" style={{ background: bg }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={shown.kit.logo.src} alt="" className="max-h-20 w-auto max-w-full object-contain" />
                  </div>
                ))}
                <p className="col-span-2 text-xs text-muted-foreground">{unclaimed ? `Logo as found on ${p.draft?.ok ? p.draft.source : "the site"}, shown as-is. No downloads until the team claims the page.` : shown.kit.logo.name}</p>
              </div>
              <div className={cn(card, "space-y-3")}>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {shown.kit.colors.slice(0, shown.kit.useExtra ? 4 : 3).map((c, i) => {
                    const src = shown.found ? sourceOf(c, shown.found) : null;
                    return (
                      <li key={i} className="flex items-center gap-3 rounded-2xl bg-white/[0.03] p-2 ring-1 ring-white/[0.06]">
                        <span className="size-10 shrink-0 rounded-xl ring-1 ring-white/15" style={{ background: c }} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs text-muted-foreground">{ROLE[i]} · <span className="font-mono text-foreground">{c}</span></span>
                          {src && <span title={src.text} className={cn("block truncate text-[11px]", src.text.startsWith("Set by") ? "text-amber-200/80" : "text-muted-foreground")}>{src.text.startsWith("Set by") ? "Not from the site: Lumeo's stand-in" : src.text}</span>}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/[0.06]"><span className="block text-xs text-muted-foreground">Headlines</span>{FONT_NAME[shown.kit.display]}{p.draft?.ok && p.draft.fonts?.headline && !p.team ? <span className="block text-[11px] text-muted-foreground">the site uses {p.draft.fonts.headline}</span> : null}</div>
                  <div className="rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/[0.06]"><span className="block text-xs text-muted-foreground">Text</span>{FONT_NAME[shown.kit.body]}{p.draft?.ok && p.draft.fonts?.body && !p.team ? <span className="block text-[11px] text-muted-foreground">the site uses {p.draft.fonts.body}</span> : null}</div>
                </div>
              </div>
            </div>
          )}
      </section>

      {shown && (post || square) && (
        <section aria-labelledby="examples" className="space-y-4">
          <div>
            <h2 id="examples" className="font-heading text-2xl font-extrabold tracking-tight">{unclaimed ? "Example visuals" : "Visuals in the kit"}</h2>
            <p className="mt-1 text-sm text-muted-foreground">Drawn in this kit by Lumeo&apos;s layout engine. The words are {line!.from}{line!.from === "the token's name" ? "" : ", as written"}. {unclaimed ? `Examples only: ${name} did not post them.` : ""}</p>
          </div>
          <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
            {post && <div className={card}><Visual layout={post} kit={shown.kit} label={line!.text} unclaimed={unclaimed} name={name} seed={3} /></div>}
            {square && <div className={card}><div className="mx-auto max-w-72"><Visual layout={square} kit={shown.kit} label={line!.text} unclaimed={unclaimed} name={name} seed={5} /></div></div>}
          </div>
        </section>
      )}

      <section aria-labelledby="about" className="grid gap-4 md:grid-cols-2">
        <div className={cn(card, "space-y-2 text-sm text-muted-foreground")}>
          <h2 id="about" className="font-heading text-lg font-extrabold tracking-tight text-foreground">How this page was made</h2>
          <p>Lumeo lists Robinhood Chain tokens whose deepest pool holds at least $5,000, trades at least 20 times a day and is a day old, and whose team lists a website or X account on DEX Screener. It reads the kit from that website. Lumeo adds no figures of its own.</p>
          <a href={`${DEXSCREENER.replace("api.", "")}/robinhood/${p.token}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-orange-300 hover:underline">The token on DEX Screener<LuExternalLink aria-hidden="true" className="size-3" /></a>
        </div>
        <div className={cn(card, "space-y-2 text-sm text-muted-foreground")}>
          <h2 className="font-heading text-lg font-extrabold tracking-tight text-foreground">{unclaimed ? `Run ${name}?` : "Something wrong?"}</h2>
          <p>{unclaimed ? "Prove it with your website's DNS, a post from your X account, or the wallet that launched the token. Then you set the kit, lock it and decide what the page shows." : "The team controls this page. To remove it, use the team's proof or owner key."}</p>
          <div className="flex flex-wrap gap-2 pt-1">
            {unclaimed && <Button size="sm" className="rounded-full" onClick={() => setPanel("claim")}><LuBadgeCheck />Claim this brand</Button>}
            <Button size="sm" variant="ghost" className="rounded-full" onClick={() => setPanel("remove")}><LuTrash2 />Ask to remove this page</Button>
          </div>
        </div>
      </section>
    </div>
  );
}

/** Only so the example hooks run in the same order before the kit is ready; nothing is drawn with it. */
const PLACEHOLDER_KIT: HubKit = { name: "", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA"], useExtra: false, display: "display", body: "text", logo: { src: "/lumeo-icon.svg", aspect: 1, name: "" } };
