"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { LuCheck, LuDownload, LuLoaderCircle, LuPackage, LuTriangleAlert } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { CHAT_GROUNDS, EMOTES, LIMITS, READS, TINY, emoteName, kb, readsOn, type EmoteId, type Platform } from "@/lib/emotes";
import { cn } from "@/lib/utils";
import { saveBlob, slug } from "../export";
import { drawEmote, openEmoteArt, type EmoteArt } from "./draw";
import { makePack, platformLine, type Pack } from "./pack";

const TILE = 112;
const store = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };
type Tiny = { src: string; dark: boolean; light: boolean };

/** Twelve chat emotes from a brand kit, previewed at the sizes chats show them, and packed for Discord, Twitch and Telegram. */
export default function Emotes() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [art, setArt] = useState<EmoteArt | null>(null);
  const [on, setOn] = useState<Set<EmoteId>>(() => new Set(EMOTES.map((e) => e.id)));
  const [tiny, setTiny] = useState<Record<string, Tiny>>({});
  const [busy, setBusy] = useState<{ p: number; what: string } | null>(null);
  const [pack, setPack] = useState<Pack | null>(null);

  useEffect(() => {
    const raw = store(), list = kitChoices(raw);
    setKits(list); setId(list.find((k) => k.id === activeKitId(raw))?.id ?? list[0].id);
  }, []);
  const choice = kits.find((k) => k.id === id) ?? null;
  useEffect(() => {
    if (!choice) return;
    let gone = false;
    setPack(null);
    void openEmoteArt({ name: choice.kit.name, logo: choice.kit.logo.src, colors: choice.kit.colors.map((c) => c.value), display: choice.kit.type.display })
      .then((a) => {
        if (gone) return;
        setArt(a);
        // Each emote as Twitch's 28 px file, and whether it still reads on a dark and a light chat.
        const out: Record<string, Tiny> = {};
        for (const e of EMOTES) {
          const c = document.createElement("canvas");
          c.width = c.height = TINY;
          const ctx = c.getContext("2d", { willReadFrequently: true })!;
          drawEmote(ctx, a, e.id, 0, TINY);
          const px = ctx.getImageData(0, 0, TINY, TINY).data;
          out[e.id] = { src: c.toDataURL(), dark: readsOn(px, CHAT_GROUNDS.dark, a.ink.outline) >= READS, light: readsOn(px, CHAT_GROUNDS.light, a.ink.outline) >= READS };
        }
        setTiny(out);
      })
      .catch(() => { if (!gone) toast.error("This kit's logo could not be opened."); });
    return () => { gone = true; };
  }, [choice]);

  const ids = EMOTES.map((e) => e.id).filter((e) => on.has(e));
  const toggle = (e: EmoteId) => { setPack(null); setOn((s) => { const n = new Set(s); if (n.has(e)) n.delete(e); else n.add(e); return n; }); };

  async function make() {
    if (!art || !ids.length) return;
    setPack(null); setBusy({ p: 0, what: "" });
    try { setPack(await makePack(art, ids, (p, what) => setBusy({ p, what }))); }
    catch (e) { toast.error("The pack could not be made.", { description: (e as Error).message }); }
    finally { setBusy(null); }
  }

  return (
    <div>
      <section className="max-w-3xl">
        <h1 className="font-heading text-5xl leading-[0.95] font-extrabold tracking-[-0.04em] text-balance sm:text-7xl">Your logo,<br /><span className="text-sunset-live">in every chat.</span></h1>
        <p className="mt-5 max-w-xl text-lg text-muted-foreground">Twelve emotes for your community, made from your logo and kit colors: GM, LFG, ship it, a nod, a spin and more. Each one is drawn again for 28 px, so it still reads in the smallest chat slot. Packed for Discord, Twitch and Telegram, with every file checked against its size limit. Everything is made in this browser.</p>
      </section>

      <section className="mt-10 flex flex-wrap items-end gap-4">
        <div className="w-full space-y-2 sm:w-72"><p className="text-sm font-medium">Kit</p><KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={setId} className="h-11 w-full px-3 text-sm" /></div>
        <p className="text-sm text-muted-foreground sm:pb-3">{ids.length} of {EMOTES.length} in the pack. Tap one to leave it out.</p>
      </section>

      {art && <Grid art={art} on={on} tiny={tiny} toggle={toggle} />}
      {art && <Chat tiny={tiny} ids={ids} />}

      <section className="mt-14">
        <h2 className="font-heading text-3xl font-extrabold tracking-tight">The pack</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {(Object.keys(LIMITS) as Platform[]).map((p) => <PlatformCard key={p} platform={p} pack={pack} />)}
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button className="h-12 rounded-full px-6 text-base" disabled={!art || !ids.length || !!busy} onClick={() => void make()}>
            {busy ? <LuLoaderCircle className="animate-spin" aria-hidden /> : <LuPackage aria-hidden />}{busy ? `Making ${Math.round(busy.p * 100)}%` : "Make and check the pack"}
          </Button>
          {pack && (
            <Button variant="secondary" className="h-12 rounded-full px-6 text-base" onClick={() => saveBlob(pack.zip, `${slug(art?.name ?? "kit")}-emotes.zip`)}>
              <LuDownload aria-hidden />Download ZIP ({pack.files} files)
            </Button>
          )}
          <p className="min-h-5 text-sm text-muted-foreground tabular-nums" aria-live="polite">{busy?.what}</p>
        </div>
        {pack && (pack.over.length > 0 || pack.skipped.length > 0) && (
          <div className="mt-5 rounded-2xl bg-amber-400/[0.07] p-5 ring-1 ring-amber-300/30" role="status">
            <p className="flex items-center gap-2 font-medium text-amber-200"><LuTriangleAlert aria-hidden />{pack.over.length ? `${pack.over.length} over a size limit, left out of the ZIP` : "Some files were not made"}</p>
            <ul className="mt-2 space-y-1 text-sm text-muted-foreground">{[...pack.over.map((o) => o.why), ...pack.skipped].map((l) => <li key={l} className="break-words">{l}</li>)}</ul>
          </div>
        )}
        {pack && !pack.over.length && <p className="mt-5 flex items-center gap-2 text-sm text-emerald-300"><LuCheck aria-hidden />Every file is under its platform&apos;s limit.</p>}
      </section>

      <section className="mt-24 border-t border-white/10 pt-8 text-sm text-muted-foreground">
        <p className="max-w-2xl">The emotes are drawn and encoded in this browser; Lumeo stores no files. Names follow each chat&apos;s rules, like <code className="text-foreground">{emoteName(art?.name ?? "kit", "gm")}</code>. <Link href="/studio" className="text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white">Make a kit for your brand</Link></p>
      </section>
    </div>
  );
}

/** Every emote moving at chat size, with its 28 px file on a dark and a light chat below it. */
function Grid({ art, on, tiny, toggle }: { art: EmoteArt; on: Set<EmoteId>; tiny: Record<string, Tiny>; toggle: (e: EmoteId) => void }) {
  const canvases = useRef(new Map<EmoteId, HTMLCanvasElement>());
  useEffect(() => {
    const dpr = Math.min(2, window.devicePixelRatio || 1), S = Math.round(TILE * dpr), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const t0 = performance.now();
    const frame = () => {
      const t = still ? 0 : (performance.now() - t0) / 1000;
      for (const [e, c] of canvases.current) {
        if (c.width !== S) c.width = c.height = S;
        drawEmote(c.getContext("2d")!, art, e, t, S);
      }
      if (!still) raf = requestAnimationFrame(frame);
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, [art]);

  return (
    <ul className="mt-8 grid grid-cols-2 gap-3 animate-in fade-in duration-500 sm:grid-cols-3 lg:grid-cols-4">
      {EMOTES.map((e) => {
        const t = tiny[e.id], inPack = on.has(e.id), weak = t && (!t.dark || !t.light);
        return (
          <li key={e.id}>
            <button type="button" aria-pressed={inPack} onClick={() => toggle(e.id)}
              className={cn("group w-full rounded-3xl p-4 text-left ring-1 transition-[background-color,box-shadow,opacity] outline-none focus-visible:ring-3 focus-visible:ring-ring/60",
                inPack ? "bg-white/[0.04] ring-white/15 hover:bg-white/[0.06]" : "opacity-45 ring-white/5 hover:opacity-70")}>
              <div className="flex items-start justify-between gap-2">
                <span className="font-heading text-base font-bold">{e.label}</span>
                <span className={cn("grid size-6 place-items-center rounded-full ring-1", inPack ? "bg-foreground text-background ring-foreground" : "ring-white/25")} aria-hidden>{inPack && <LuCheck className="size-3.5" />}</span>
              </div>
              <canvas ref={(c) => { if (c) canvases.current.set(e.id, c); else canvases.current.delete(e.id); }} className="mx-auto mt-2 block size-28" role="img" aria-label={`${e.label} emote${e.moves ? ", moving" : ""}`} />
              <div className="mt-3 flex items-center gap-2">
                {(["dark", "light"] as const).map((g) => (
                  <span key={g} className="grid size-11 place-items-center rounded-lg" style={{ background: CHAT_GROUNDS[g] }} title={`28 px on a ${g} chat`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {t && <img src={t.src} width={TINY} height={TINY} alt="" />}
                  </span>
                ))}
                <span className={cn("ml-auto text-xs leading-tight", weak ? "text-amber-200" : "text-muted-foreground")}>{!t ? "" : weak ? `Faint at 28 px on ${!t.dark ? "dark" : "light"}` : "Reads at 28 px"}</span>
              </div>
              <span className="sr-only">{inPack ? "In the pack" : "Left out"}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** The 28 px files in a line of chat, as they would sit next to words. */
function Chat({ tiny, ids }: { tiny: Record<string, Tiny>; ids: EmoteId[] }) {
  if (!ids.length) return null;
  return (
    <section className="mt-10 grid gap-3 md:grid-cols-2" aria-label="The emotes in a chat at real size">
      {(["dark", "light"] as const).map((g) => (
        <div key={g} className="rounded-2xl px-4 py-3" style={{ background: CHAT_GROUNDS[g], color: g === "dark" ? "#DBDEE1" : "#313338" }}>
          <p className="text-xs font-semibold opacity-70">community · today</p>
          <p className="mt-1 flex flex-wrap items-center gap-1 text-[15px] leading-7">
            gm everyone
            {ids.map((e) => tiny[e] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={e} src={tiny[e].src} width={TINY} height={TINY} alt={e} className="inline-block align-middle" />
            ))}
          </p>
        </div>
      ))}
    </section>
  );
}

const WHAT: Record<Platform, string> = {
  discord: "128 px emoji. Moving ones as GIF, still ones as PNG. 256 KB each.",
  twitch: "28, 56 and 112 px PNGs of every emote. 1 MB each.",
  telegram: "512 px stickers: a WebP still of each, a WebM of the moving ones. WebP 512 KB, WebM 256 KB.",
};

function PlatformCard({ platform, pack }: { platform: Platform; pack: Pack | null }) {
  const made = pack?.made.filter((f) => f.platform === platform) ?? [], over = pack?.over.filter((f) => f.platform === platform) ?? [];
  return (
    <div className="rounded-3xl bg-white/[0.03] p-5 ring-1 ring-white/10">
      <h3 className="font-heading text-xl font-bold">{LIMITS[platform].label}</h3>
      <p className="mt-2 text-sm text-muted-foreground">{WHAT[platform]}</p>
      {pack && (
        <p className={cn("mt-4 text-sm tabular-nums", over.length ? "text-amber-200" : "text-emerald-300")}>
          {platformLine(made)}{over.length ? `; ${over.length} over (${over.map((o) => kb(o.bytes)).join(", ")})` : ""}
        </p>
      )}
    </div>
  );
}
