"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LuCheck, LuCircleAlert, LuCode, LuDownload, LuExternalLink, LuShieldCheck } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import type { BadgeTheme } from "@/lib/badge";
import type { Hub } from "@/lib/hub";
import { proofPath, shortTx } from "@/lib/proof";
import type { Remix } from "@/lib/remix";
import { asOfDay, CARD_H, CARD_W, trustCardHtml, trustCardSvg, trustPosts, trustStats, trustWords, type TrustStats } from "@/lib/trust";
import { cn } from "@/lib/utils";

const OK = "#34D399";
const WARN = "#FBBF24";
const SHOW_PROOFS = 6;

function save(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href; a.download = name; a.click();
}

/** The card SVG drawn on a canvas at twice its size, as a PNG (the size X shows a 16:9 image at). */
async function svgToPng(svg: string): Promise<string> {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = CARD_W * 2; c.height = CARD_H * 2;
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** Last 30 days, one column per day: posts on brand (green) under posts that fail a check (amber). */
function Trend({ t }: { t: TrustStats }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...t.trend.days.map((d) => d.total));
  const h = 56;
  const d = hover == null ? null : t.trend.days[hover];
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: OK }} />On brand</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: WARN }} />Fails a check</span>
        <span className="ml-auto" aria-live="polite">{d ? `${dayLabel(d.day)}: ${d.total ? `${d.onBrand} of ${d.total} on brand` : "no posts"}` : `${dayLabel(t.trend.days[0].day)} to today`}</span>
      </div>
      <div className="mt-2 flex items-end gap-[2px]" style={{ height: h }} role="img" aria-label={trustWords(t)?.trend ?? ""} onMouseLeave={() => setHover(null)}>
        {t.trend.days.map((x, i) => {
          const all = x.total ? Math.max(6, (x.total / max) * h) : 2;
          const ok = x.total ? (x.onBrand / x.total) * all : 0;
          return (
            <div key={x.day} className="flex h-full flex-1 cursor-default flex-col justify-end" onMouseEnter={() => setHover(i)}>
              {x.total ? (
                <div className={cn("flex flex-col gap-[2px] transition-opacity", hover != null && hover !== i && "opacity-50")} style={{ height: all }}>
                  {x.total > x.onBrand && <div className="rounded-t-[3px]" style={{ background: WARN, flex: all - ok }} />}
                  {x.onBrand > 0 && <div className={cn(x.total === x.onBrand && "rounded-t-[3px]")} style={{ background: OK, flex: ok }} />}
                </div>
              ) : <div className="h-[2px] rounded-full bg-white/10" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The trust panel at the top of a Hub (update 35): posts on brand and posts with proof, measured in this browser on the
 * posts the Hub shows, with what it measures in plain words and the card as an image to share or embed.
 */
export default function TrustPanel({ hub }: { hub: Hub }) {
  const [community, setCommunity] = useState<Remix[] | null>(hub.remix ? null : []);
  const [theme, setTheme] = useState<BadgeTheme>("dark");
  const [all, setAll] = useState(false);
  const [copied, setCopied] = useState(false);
  const [now] = useState(() => new Date());
  useEffect(() => {
    if (!hub.remix) return;
    fetch(`/api/hub/${hub.slug}/remix`).then((r) => r.json()).then((j) => setCommunity((j.remixes ?? []) as Remix[])).catch(() => setCommunity([]));
  }, [hub.slug, hub.remix]);
  const t = useMemo(() => (community ? trustStats(trustPosts(hub, community), now) : null), [hub, community, now]);
  const svg = useMemo(() => (t ? trustCardSvg(t, hub, theme, now) : null), [t, hub, theme, now]);

  const head = (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 id="trust" className="font-heading text-2xl font-extrabold tracking-tight">On brand, with proof</h2>
        <p className="mt-1 text-sm text-muted-foreground">Two counts over the posts this Hub shows, measured now, in this browser.</p>
      </div>
    </div>
  );
  if (!t) return <section aria-labelledby="trust">{head}<p className="mt-4 text-sm text-muted-foreground" aria-live="polite">Checking the posts…</p></section>;

  const w = trustWords(t);
  if (!w) return (
    <section aria-labelledby="trust">
      {head}
      <div className="mt-4 rounded-3xl bg-white/[0.03] p-6 ring-1 ring-white/[0.06]">
        <p className="font-medium">No posts to measure yet.</p>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          When {hub.name} adds checked posts{hub.remix ? " or approves community posts" : ""}, this card shows how many pass the six checks in its kit (posts on brand) and how many carry a figure checked on Robinhood Chain (posts with proof). Until then there is nothing to count, so there is no number.
        </p>
      </div>
    </section>
  );

  const proofs = all ? t.proof.posts : t.proof.posts.slice(0, SHOW_PROOFS);
  const file = `${hub.slug}-on-brand-${now.toISOString().slice(0, 10)}`;
  return (
    <section aria-labelledby="trust">
      {head}
      <div className="mt-4 overflow-hidden rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] ring-1 ring-white/10">
        <div className="grid md:grid-cols-2">
          <div className="space-y-4 p-6 sm:p-8">
            <div>
              <p className="font-heading text-6xl leading-none font-extrabold tracking-[-0.03em]">{t.brand.pct}%</p>
              <p className="mt-2 text-lg font-semibold">posts on brand</p>
              <p className="text-sm text-muted-foreground">{w.brand}: Logo integrity, Clear space, Color accuracy, Text contrast, Safe area and Text limits.</p>
            </div>
            <p className={cn("flex items-center gap-1.5 text-sm", t.brand.top ? "text-amber-300" : "text-emerald-300")}>
              {t.brand.top ? <LuCircleAlert aria-hidden="true" className="size-4 shrink-0" /> : <LuCheck aria-hidden="true" className="size-4 shrink-0" />}{w.top}
              {t.brand.fails.length > 1 && <span className="text-muted-foreground">· then {t.brand.fails.slice(1, 3).map((f) => `${f.name} (${f.count})`).join(", ")}</span>}
            </p>
            {t.brand.undrawable > 0 && <p className="text-xs text-amber-300">{t.brand.undrawable} post{t.brand.undrawable === 1 ? "" : "s"} could not be laid out in this kit at all, counted as not on brand.</p>}
            <div className="pt-2">
              <p className="mb-2 text-sm">{w.trend}</p>
              <Trend t={t} />
              {t.trend.undated > 0 && <p className="mt-2 text-xs text-muted-foreground">{t.trend.undated} post{t.trend.undated === 1 ? " was" : "s were"} added before Lumeo kept dates: in the totals, not in the trend.</p>}
            </div>
          </div>
          <div className="space-y-4 border-t border-white/10 p-6 sm:p-8 md:border-t-0 md:border-l">
            <div>
              <p className="font-heading text-6xl leading-none font-extrabold tracking-[-0.03em]">{t.proof.pct}%</p>
              <p className="mt-2 text-lg font-semibold">posts with proof</p>
              <p className="text-sm text-muted-foreground">{w.proof} when it was added. Each page reads the chain again.</p>
            </div>
            {t.proof.posts.length > 0 ? (
              <ul className="space-y-1.5">
                {proofs.map((p) => (
                  <li key={`${p.source}:${p.tx}:${p.text}`}>
                    <Link href={proofPath(p.tx)} className="group flex items-center gap-2 rounded-xl bg-black/20 px-3 py-2 text-sm ring-1 ring-white/[0.06] hover:ring-white/20">
                      <LuShieldCheck aria-hidden="true" className="size-4 shrink-0 text-emerald-300" />
                      <span className="min-w-0 flex-1 truncate">{p.text}</span>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground group-hover:text-foreground">{shortTx(p.tx)}</span>
                      <LuExternalLink aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
                {t.proof.posts.length > SHOW_PROOFS && <li><button type="button" onClick={() => setAll(!all)} className="text-xs text-orange-300 hover:text-orange-200">{all ? "Show fewer" : `Show all ${t.proof.posts.length}`}</button></li>}
              </ul>
            ) : <p className="rounded-xl bg-black/20 p-3 text-sm text-muted-foreground ring-1 ring-white/[0.06]">None of these posts names a Robinhood Chain transaction of its own yet.</p>}
            {t.proof.example > 0 && <p className="text-xs text-muted-foreground">{t.proof.example} post{t.proof.example === 1 ? " uses" : "s use"} Lumeo&apos;s example burn, which is never counted as {hub.name}&apos;s own proof.</p>}
          </div>
        </div>
        <details className="border-t border-white/10 px-6 py-4 text-sm sm:px-8">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">What this measures</summary>
          <ul className="mt-3 max-w-3xl list-disc space-y-1.5 pl-5 text-muted-foreground">
            <li>Counted: {t.sources.hub} checked post{t.sources.hub === 1 ? "" : "s"}{hub.remix ? ` and ${t.sources.community} community post${t.sources.community === 1 ? "" : "s"} the team approved` : ""}. Build Record posts are suggestions until the team posts them, and drafts are private, so neither is counted.</li>
            <li>On brand: each post is laid out in {hub.name}&apos;s current kit the way this page draws it, and Design&apos;s six checks run on it. A post that fails any one check is not on brand. If the kit changes, the count follows.</li>
            <li>With proof: the post names a Robinhood Chain transaction and its words carry that transaction&apos;s exact figure, checked when it was added. Lumeo&apos;s example burn never counts.</li>
            <li>It is a record, not a rating: two counts you can check post by post, not a score.</li>
          </ul>
        </details>
      </div>

      {svg && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Share this card:</span>
          {(["dark", "light"] as const).map((x) => (
            <button key={x} type="button" onClick={() => setTheme(x)} aria-pressed={theme === x} className={cn("rounded-full px-3 py-1 text-xs ring-1 ring-white/10", theme === x ? "bg-white text-black" : "text-muted-foreground")}>{x === "dark" ? "Dark" : "Light"}</button>
          ))}
          <Button size="sm" variant="secondary" className="rounded-full" onClick={() => void svgToPng(svg).then((u) => save(u, `${file}-${theme}.png`))}><LuDownload />PNG 16:9</Button>
          <Button size="sm" variant="secondary" className="rounded-full" onClick={() => save(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, `${file}-${theme}.svg`)}><LuDownload />SVG</Button>
          <Button size="sm" variant="secondary" className="rounded-full" onClick={() => { void navigator.clipboard.writeText(trustCardHtml(svg, hub.slug)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); }}>{copied ? <LuCheck /> : <LuCode />}{copied ? "Copied" : "Copy embed HTML"}</Button>
          <span className="text-xs text-muted-foreground">A snapshot of {asOfDay(now)}. The embed links here and loads nothing from Lumeo.</span>
        </div>
      )}
      {svg && <div className={cn("mt-3 max-w-xl overflow-hidden rounded-2xl ring-1 ring-white/10", theme === "light" ? "bg-white" : "bg-[#0f0d0c]")} dangerouslySetInnerHTML={{ __html: svg.replace(`width="${CARD_W}" height="${CARD_H}"`, `width="100%"`) }} />}
    </section>
  );
}
