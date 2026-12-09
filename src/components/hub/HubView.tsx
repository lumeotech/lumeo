"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LuBadgeCheck, LuCheck, LuCopy, LuDownload, LuExternalLink, LuGlobe, LuShieldCheck } from "react-icons/lu";
import LayoutSvg from "@/components/LayoutSvg";
import { Button } from "@/components/ui/button";
import { hubBadgeHtml } from "@/lib/badge";
import { kitFromStored } from "@/lib/design/kits";
import { formatById } from "@/lib/formats";
import { hubUrl, type Hub } from "@/lib/hub";
import { palette } from "@/lib/kit";
import { planLayouts } from "@/lib/layout";
import { parseAnnouncement } from "@/lib/parse";
import { proofLine, proofPath, proofUrl } from "@/lib/proof";
import { cn } from "@/lib/utils";
import BuildRecord from "./BuildRecord";
import Drafts from "./Drafts";
import { RemixForm, RemixWall } from "./Remix";

const FONT_NAME = { display: "Bricolage Grotesque", text: "Instrument Sans", mono: "JetBrains Mono" } as const;
const ROLE = ["Background", "Accent", "Text", "Extra"];

function download(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href; a.download = name; a.click();
}

/** The logo drawn on a canvas, as a PNG at `size` px on its long side, on `bg` (or transparent). */
async function logoPng(src: string, aspect: number, size: number, bg: string | null): Promise<string> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const pad = bg ? Math.round(size * 0.12) : 0;
  const w = aspect >= 1 ? size : Math.round(size * aspect), h = aspect >= 1 ? Math.round(size / aspect) : size;
  const c = document.createElement("canvas");
  c.width = w + pad * 2; c.height = h + pad * 2;
  const ctx = c.getContext("2d")!;
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.drawImage(img, pad, pad, w, h);
  return c.toDataURL("image/png");
}

function Copy({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" aria-label={label} title={label} onClick={() => { void navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }); }}
      className="grid size-7 place-items-center rounded-md text-muted-foreground transition hover:bg-white/[0.08] hover:text-foreground">
      {done ? <LuCheck className="size-3.5 text-emerald-400" /> : <LuCopy className="size-3.5" />}
    </button>
  );
}

function Post({ hub, i }: { hub: Hub; i: number }) {
  const p = hub.posts[i];
  const layout = useMemo(() => {
    const f = formatById(p.format);
    if (!f) return null;
    try {
      const ls = planLayouts(kitFromStored(hub.kit), f, parseAnnouncement(p.text), i + 1, { proof: proofLine(p.tx), qr: proofUrl(p.tx) });
      return ls.find((l) => l.pass) ?? ls[0] ?? null;
    } catch { return null; }
  }, [hub.kit, p, i]);
  const kit = useMemo(() => kitFromStored(hub.kit), [hub.kit]);
  return (
    <article className="flex flex-col rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-3 ring-1 ring-white/10">
      <div className="grid h-56 place-items-center overflow-hidden rounded-2xl bg-[#0f0d0c] p-4 ring-1 ring-white/[0.06]">
        <div className={cn("w-full", p.format === "story" && "max-w-[6.7rem]", p.format === "square" && "max-w-48")}>
          {layout && <div className="overflow-hidden rounded-lg ring-1 ring-white/10"><LayoutSvg layout={layout} logoSrc={hub.kit.logo.src} bg={{ imageUrl: null, palette: palette(kit), seed: i + 1 }} label={p.text} /></div>}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 px-2 pt-4 pb-2">
        <p className="text-sm leading-relaxed">{p.text}</p>
        <p className="flex items-center gap-1.5 text-xs text-emerald-300"><LuShieldCheck aria-hidden="true" className="size-3.5" />{p.figure} matches its transaction</p>
        <Link href={proofPath(p.tx)} className="mt-auto inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">Check it on the chain<LuExternalLink aria-hidden="true" className="size-3" /></Link>
      </div>
    </article>
  );
}

/** /b/<slug>: a project's official brand page, read from /api/hub/<slug> in the browser. */
export default function HubView({ slug }: { slug: string }) {
  const [hub, setHub] = useState<Hub | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [ownerKey, setOwnerKey] = useState<string | null>(null);
  const [tab, setTab] = useState<"hub" | "drafts">("hub");
  useEffect(() => {
    // The owner key this browser saved in /hub: it opens the Drafts tab (the server checks it on every call).
    try { setOwnerKey((JSON.parse(localStorage.getItem("lumeo.hub.keys") ?? "{}") as Record<string, string>)[slug] ?? null); } catch { /* storage blocked */ }
    if (window.location.hash === "#drafts") setTab("drafts");
  }, [slug]);
  useEffect(() => {
    fetch(`/api/hub/${slug}`).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.hub) setHub(j.hub as Hub); else setError(j.error ?? "This Hub could not be read.");
    }).catch(() => setError("This Hub could not be read. Check your connection."));
  }, [slug]);

  if (error) return (
    <div className="mx-auto max-w-xl py-24 text-center">
      <p className="font-heading text-3xl font-extrabold tracking-tight">No Hub here</p>
      <p className="mt-3 text-muted-foreground">{error}</p>
      <Button className="mt-6 rounded-full" asChild><Link href="/hub">Make one for your project</Link></Button>
    </div>
  );
  if (!hub) return <p className="py-24 text-center text-sm text-muted-foreground" aria-live="polite">Reading the Hub…</p>;

  const [ground, accent, text] = hub.kit.colors;
  const isSvg = hub.kit.logo.src.startsWith("data:image/svg");
  const file = hub.kit.logo.name.replace(/\.(svg|png)$/i, "") || hub.slug;
  const badge = hubBadgeHtml(hubUrl(hub.slug), theme);
  const verified = new Date(hub.verifiedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

  return (
    <div className="space-y-16">
      <header className="overflow-hidden rounded-3xl ring-1 ring-white/10" style={{ background: ground, color: text }}>
        <div className="flex flex-col gap-6 p-8 sm:flex-row sm:items-center sm:p-12">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={hub.kit.logo.src} alt={`${hub.name} logo`} className="max-h-24 w-auto max-w-[12rem] object-contain" style={{ aspectRatio: hub.kit.logo.aspect }} />
          <div className="min-w-0">
            <h1 className="font-heading text-4xl leading-none font-extrabold tracking-[-0.03em] sm:text-6xl">{hub.name}</h1>
            {hub.tagline && <p className="mt-3 text-lg opacity-80">{hub.tagline}</p>}
            <p className="mt-4 inline-flex flex-wrap items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium" style={{ background: accent, color: ground }}>
              <LuBadgeCheck aria-hidden="true" className="size-4" />Official Hub of <a href={`https://${hub.domain}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{hub.domain}</a> · domain verified {verified}
            </p>
          </div>
        </div>
      </header>

      {ownerKey && (
        <div role="tablist" aria-label="Hub or drafts" className="-mt-8 flex gap-2">
          {(["hub", "drafts"] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => { setTab(t); history.replaceState(null, "", t === "drafts" ? "#drafts" : window.location.pathname); }} className={cn("rounded-full px-4 py-1.5 text-sm ring-1 ring-white/10", tab === t ? "bg-white text-black" : "text-muted-foreground hover:text-foreground")}>{t === "hub" ? "Hub" : "Drafts"}</button>
          ))}
          <span className="self-center text-xs text-muted-foreground">You own this Hub in this browser.</span>
        </div>
      )}

      {tab === "drafts" && ownerKey ? <Drafts hub={hub} ownerKey={ownerKey} /> : (<>
      <section aria-labelledby="kit">
        <h2 id="kit" className="font-heading text-2xl font-extrabold tracking-tight">Brand kit</h2>
        <p className="mt-1 text-sm text-muted-foreground">The logo, colors and type {hub.name} uses. Every visual made with Lumeo is checked against them.</p>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-4 ring-1 ring-white/10">
            <div className="grid grid-cols-2 gap-3">
              {[ground, "#FFFFFF"].map((bg) => (
                <div key={bg} className="grid h-36 place-items-center rounded-2xl p-6 ring-1 ring-white/10" style={{ background: bg }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={hub.kit.logo.src} alt="" className="max-h-20 w-auto max-w-full object-contain" />
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" className="rounded-full" onClick={() => download(hub.kit.logo.src, `${file}.${isSvg ? "svg" : "png"}`)}><LuDownload />{isSvg ? "SVG" : "PNG"} (original)</Button>
              <Button size="sm" variant="secondary" className="rounded-full" onClick={() => void logoPng(hub.kit.logo.src, hub.kit.logo.aspect, 1024, null).then((u) => download(u, `${file}-1024.png`))}><LuDownload />PNG 1024, transparent</Button>
              <Button size="sm" variant="secondary" className="rounded-full" onClick={() => void logoPng(hub.kit.logo.src, hub.kit.logo.aspect, 1024, ground).then((u) => download(u, `${file}-1024-on-${ground.slice(1).toLowerCase()}.png`))}><LuDownload />PNG on brand color</Button>
            </div>
          </div>
          <div className="space-y-3 rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-4 ring-1 ring-white/10">
            <ul className="grid grid-cols-2 gap-2">
              {hub.kit.colors.slice(0, hub.kit.useExtra ? 4 : 3).map((c, i) => (
                <li key={i} className="flex items-center gap-3 rounded-2xl bg-white/[0.03] p-2 ring-1 ring-white/[0.06]">
                  <span className="size-10 shrink-0 rounded-xl ring-1 ring-white/15" style={{ background: c }} />
                  <span className="min-w-0 flex-1"><span className="block text-xs text-muted-foreground">{ROLE[i]}</span><span className="font-mono text-sm">{c}</span></span>
                  <Copy text={c} label={`Copy ${ROLE[i].toLowerCase()} color ${c}`} />
                </li>
              ))}
            </ul>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/[0.06]"><span className="block text-xs text-muted-foreground">Headlines</span>{FONT_NAME[hub.kit.display]}</div>
              <div className="rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/[0.06]"><span className="block text-xs text-muted-foreground">Text</span>{FONT_NAME[hub.kit.body]}</div>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="posts">
        <h2 id="posts" className="font-heading text-2xl font-extrabold tracking-tight">Checked posts</h2>
        <p className="mt-1 text-sm text-muted-foreground">Visuals in this kit whose figure was checked against its Robinhood Chain transaction when it was added. Each links to its proof page.</p>
        {hub.posts.length ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{hub.posts.map((p, i) => <Post key={p.tx} hub={hub} i={i} />)}</div>
        ) : <p className="mt-6 rounded-2xl bg-white/[0.03] p-6 text-sm text-muted-foreground ring-1 ring-white/[0.06]">No checked posts yet.</p>}
      </section>

      <BuildRecord hub={hub} />

      {hub.remix && (
        <section aria-labelledby="community">
          <h2 id="community" className="font-heading text-2xl font-extrabold tracking-tight">From the community</h2>
          <p className="mt-1 text-sm text-muted-foreground">Posts and memes made with {hub.name}&apos;s kit, approved by the team, with credit to who made them.</p>
          <RemixWall hub={hub} refresh={0} />
          <h3 className="mt-10 font-heading text-lg font-extrabold tracking-tight">Make one</h3>
          <RemixForm hub={hub} />
        </section>
      )}

      <section aria-labelledby="badge" className="grid gap-6 md:grid-cols-2">
        <div>
          <h2 id="badge" className="font-heading text-2xl font-extrabold tracking-tight">Verified by Lumeo</h2>
          <p className="mt-1 text-sm text-muted-foreground">Put this badge on {hub.domain}: it links here, so visitors can see the official kit. It loads nothing from Lumeo.</p>
          <div className="mt-4 flex gap-2">
            {(["dark", "light"] as const).map((t) => (
              <button key={t} type="button" onClick={() => setTheme(t)} aria-pressed={theme === t} className={cn("rounded-full px-3 py-1 text-xs ring-1 ring-white/10", theme === t ? "bg-white text-black" : "text-muted-foreground")}>{t === "dark" ? "Dark" : "Light"}</button>
            ))}
          </div>
          <div className={cn("mt-4 grid place-items-center rounded-2xl p-6 ring-1 ring-white/10", theme === "light" ? "bg-white" : "bg-[#0f0d0c]")} dangerouslySetInnerHTML={{ __html: badge }} />
        </div>
        <div>
          <div className="flex items-center justify-between"><p className="text-sm font-medium">HTML</p><Copy text={badge} label="Copy the badge HTML" /></div>
          <pre className="mt-2 max-h-56 overflow-auto rounded-2xl bg-black/40 p-4 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-muted-foreground ring-1 ring-white/10">{badge}</pre>
        </div>
      </section>

      {hub.links.length > 0 && (
        <section aria-labelledby="links">
          <h2 id="links" className="font-heading text-2xl font-extrabold tracking-tight">Official links</h2>
          <ul className="mt-4 flex flex-wrap gap-2">
            {hub.links.map((l) => (
              <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-card px-4 py-2 text-sm ring-1 ring-white/10 hover:ring-white/25"><LuGlobe aria-hidden="true" className="size-4 text-orange-300" />{l.label}<span className="text-xs text-muted-foreground">{new URL(l.url).hostname}</span></a></li>
            ))}
          </ul>
        </section>
      )}
      </>)}
    </div>
  );
}
