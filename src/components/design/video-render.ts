"use client";

import { SR } from "@/lib/brand-sound-render";
import { captionLook, type CaptionLook } from "@/lib/design/caption-look";
import { VOICE_AT, captionTrack, speechParts, type Speech } from "@/lib/design/captions";
import { flattenFrame, kitPalette } from "@/lib/design/flatten";
import type { Doc } from "@/lib/design/model";
import { musicBed } from "@/lib/design/music";
import { motionsOf, pixelCells, sceneAt, sceneFrame, timeline, videoSizeFor, type Motion, type TimedScene, type VideoPlan } from "@/lib/design/timeline";
import type { Kit } from "@/lib/kit";
import type { Layout } from "@/lib/layout";
import { drawLayout, loadAssets, type Assets, type Background } from "../render";
import { drawCaption, loadCaptionFont } from "./caption-draw";
import { brandLoop } from "../sound/takes";
import { canMakeVideo, encode, type VideoResult } from "../video";

/**
 * Draws a design's video at any time: each scene is its frame flattened exactly as the PNG export (so the six checks
 * hold for it), with every layer at its pose, and the scene before it under a transition. One drawer for the preview
 * in the editor and for the MP4. `scale` asks for smaller material pictures (the template thumbnails).
 */
export type Player = { scenes: TimedScene[]; total: number; width: number; height: number; draw: (ctx: CanvasRenderingContext2D, t: number, still?: boolean) => void };

type Shot = { layout: Layout; owners: (string | null)[]; assets: Assets; motions: Record<string, Motion>; caption: CaptionLook | null };

/** `voice`: the loaded voice-over, so the captions keep to its speech. Null while it loads (their times are estimated); left out, it is loaded here. `scale`: how large the materials are drawn. */
export async function openPlayer(doc: Doc, kit: Kit, plan: VideoPlan | undefined, first: string | null, voice?: AudioBuffer | null, scale = 1): Promise<Player> {
  const { scenes, total } = timeline(doc, plan, first);
  const bg: Background = { imageUrl: null, palette: kitPalette(kit), seed: 1 };
  if (voice === undefined && plan?.captions && plan.voice) voice = await loadVoice(plan.voice.url);
  const track = captionTrack(doc, plan, scenes, voice ? speechOf(voice) : null);
  const shots: Shot[] = await Promise.all(scenes.map(async (s, i) => {
    const flat = flattenFrame(doc, kit, s.frame), { layout, owners } = flat;
    const caption = track[i] ? captionLook(doc, kit, plan!.captions!, s.frame, track[i].words, s.seconds, flat) : null;
    const assets = await loadAssets(layout, kit.logo.src, bg, scale);
    if (caption) await loadCaptionFont(caption, assets.family);
    return { layout, owners, assets, motions: motionsOf(doc, plan, s.frame), caption };
  }));
  const f = doc.nodes[scenes[0]?.frame];
  const { width, height } = f ? videoSizeFor(f.w, f.h) : { width: 1920, height: 1080 };
  const spare = [document.createElement("canvas"), document.createElement("canvas")];
  const cells = pixelCells(width, height);

  /** Scene i at `local` seconds, drawn to fill ctx's canvas. */
  const paint = (ctx: CanvasRenderingContext2D, i: number, local: number, still: boolean) => {
    const s = scenes[i], { layout: l, owners, assets, motions } = shots[i], W = ctx.canvas.width, H = ctx.canvas.height;
    ctx.save();
    ctx.setTransform(W / l.width, 0, 0, H / l.height, 0, 0);
    ctx.clearRect(0, 0, l.width, l.height);
    // Reduced motion: the checked frame, still.
    drawLayout(ctx, l, assets, bg, still ? undefined : sceneFrame(doc, s, motions, l, owners, local));
    ctx.restore();
  };
  const scratch = (k: 0 | 1, W: number, H: number) => {
    const c = spare[k];
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    return c.getContext("2d")!;
  };

  const draw = (ctx: CanvasRenderingContext2D, t: number, still = false) => {
    const at = sceneAt(scenes, t);
    if (!at) return;
    drawScenes(ctx, at, still);
    // Captions lie over the scenes and their transitions.
    const { caption, layout, assets } = shots[at.index];
    if (!caption) return;
    ctx.save();
    ctx.setTransform(ctx.canvas.width / layout.width, 0, 0, ctx.canvas.height / layout.height, 0, 0);
    drawCaption(ctx, caption, at.local, assets.family, still);
    ctx.restore();
  };
  const drawScenes = (ctx: CanvasRenderingContext2D, at: NonNullable<ReturnType<typeof sceneAt>>, still: boolean) => {
    const W = ctx.canvas.width, H = ctx.canvas.height;
    if (at.from === null || still) return paint(ctx, at.index, at.local, still);
    const kind = scenes[at.index].transition, p = at.p;
    paint(ctx, at.from, scenes[at.from].seconds, false);
    const next = scratch(0, W, H);
    paint(next, at.index, at.local, false);
    ctx.save();
    if (kind === "fade") {
      ctx.globalAlpha = p;
      ctx.drawImage(next.canvas, 0, 0);
    } else if (kind === "slide") {
      const before = scratch(1, W, H);
      before.drawImage(ctx.canvas, 0, 0);
      ctx.drawImage(before.canvas, -p * W, 0);
      ctx.drawImage(next.canvas, (1 - p) * W, 0);
    } else {
      // Pixel wipe: whole cells of the new scene, on whole pixels, so the edges stay crisp.
      for (let r = 0; r < cells.rows; r++) for (let c = 0; c < cells.cols; c++) {
        if (cells.at[r * cells.cols + c] >= p) continue;
        const x0 = Math.floor((c * W) / cells.cols), x1 = Math.floor(((c + 1) * W) / cells.cols), y0 = Math.floor((r * H) / cells.rows), y1 = Math.floor(((r + 1) * H) / cells.rows);
        ctx.drawImage(next.canvas, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
      }
    }
    ctx.restore();
  };
  return { scenes, total, width, height, draw };
}

export { VOICE_AT };
/** Where the speech is in a voice-over (seconds). */
export const speechOf = (b: AudioBuffer): Speech => speechParts(b.getChannelData(0), b.sampleRate);
const RATE = 44100;

/** Reads the voice-over's audio. Null when it is gone (a job's output does not live forever). */
export async function loadVoice(url: string): Promise<AudioBuffer | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const ctx = new OfflineAudioContext(2, 1, RATE);
    return await ctx.decodeAudioData(await res.arrayBuffer());
  } catch {
    return null;
  }
}

/** The video's sound: the music bed, or the loop made from the kit on /sound (quieter under a voice), and the voice-over, mixed to the video's length. Null when silent. */
export async function mixSound(plan: VideoPlan | undefined, p: Player, voice: AudioBuffer | null, kit: Kit): Promise<AudioBuffer | null> {
  const music = plan?.music && plan.music !== "none" ? plan.music : null;
  if (!music && !voice) return null;
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.round(p.total * RATE)), RATE);
  if (music) {
    const [l, r] = music === "brand" ? await brandLoop(kit) : musicBed(music, p.total, p.scenes.map((s) => s.start), RATE);
    const buf = ctx.createBuffer(2, l.length, music === "brand" ? SR : RATE);
    buf.copyToChannel(l, 0); buf.copyToChannel(r, 1);
    const src = ctx.createBufferSource(), gain = ctx.createGain(), level = voice ? 0.35 : 0.8;
    gain.gain.value = level;
    // The loop goes round for as long as the video is, and leaves with it.
    if (music === "brand") { src.loop = true; gain.gain.setValueAtTime(level, Math.max(0, p.total - 1.2)); gain.gain.linearRampToValueAtTime(0, p.total); }
    src.buffer = buf; src.connect(gain).connect(ctx.destination); src.start(0);
  }
  if (voice) { const src = ctx.createBufferSource(); src.buffer = voice; src.connect(ctx.destination); src.start(VOICE_AT); }
  return ctx.startRendering();
}

/** The whole video as an MP4 (WebM where H.264 cannot be encoded), made frame by frame in this browser. Nothing is uploaded. */
export async function renderVideo(p: Player, sound: AudioBuffer | null, onProgress?: (x: number) => void): Promise<VideoResult> {
  if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
  const canvas = document.createElement("canvas");
  canvas.width = p.width; canvas.height = p.height;
  const ctx = canvas.getContext("2d", { alpha: false })!;
  return encode(canvas, p.total, (t) => p.draw(ctx, t), onProgress, sound);
}
