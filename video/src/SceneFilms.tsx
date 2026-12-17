import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, Audio, continueRender, delayRender, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { drawLayout } from "@/components/render";
import { movingAssets } from "@/components/video";
import { formatById, type FormatId } from "@/lib/formats";
import { SAMPLE_KIT, type Kit } from "@/lib/kit";
import { frameAt } from "@/lib/motion";
import { parseAnnouncement } from "@/lib/parse";
import { planPosts } from "@/lib/poster";
import { sceneEmbed } from "@/lib/scene-link";
import { STARTER_KITS } from "@/lib/starter-kits";
import { C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { Words } from "./CastFilm";
import { ALL, Grid, INK, Type } from "./HolderFilm";
import { PixelWipe, SUNSET_STOPS } from "./HubFilm";
import { pop, up } from "./IdlexCollab";
import { Shade, Shader } from "./LinkKitFilm";
import { OpenMoving, OpenPush, OpenShot, OpenSignature, OpenWebsite } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";
import { Card } from "./TechPictures";

/**
 * Five short videos: posts from GitHub pushes, the first post that moves, a brand's own scene, the product shot and the
 * scene on a website. Every post in them is planned and drawn by the site's own code, frame by frame, not a mock-up.
 * All times are in thirtieths of a second.
 */
const file = (n: string) => staticFile(`scene-films/${n}`);
export const FONTS = `:root{--font-display:${DISPLAY};--font-text:${TEXT};--font-jetbrains:${MONO}}`;
const ROLES = ["ground", "accent", "text", "extra"] as const;
const kitOf = (name: string, logo: string, colors: string[]): Kit => ({ ...SAMPLE_KIT, name, logo: { src: file(logo), aspect: 1 }, colors: colors.map((value, i) => ({ role: ROLES[i], value })) });
export const INKS = ["#0B0A0A", "#FF6B35", "#F4F1EA", "#D83791"], LUMEO = kitOf("Lumeo", "lumeo-icon.svg", INKS);
export const starter = (id: string) => { const k = STARTER_KITS.find((x) => x.id === id)!; return kitOf(k.name, `kits/${id}.svg`, k.colors); };
export const colorsOf = (k: Kit) => k.colors.map((c) => c.value);
const END_CARD = 84;
/**
 * Waits until the faces really are in, retrying a load that failed: a render tab whose font request stalls would
 * otherwise draw canvas text in a fallback serif for a frame or two.
 */
export async function facesReady(families: string[], weights = ["400", "500", "600", "700", "800"]) {
  const want = families.flatMap((fam) => weights.map((w) => `${w} 40px ${fam}`));
  for (let i = 0; i < 40; i++) {
    await Promise.all(want.map((f) => document.fonts.load(f).catch(() => [])));
    if (want.every((f) => document.fonts.check(f))) return;
    await new Promise((ok) => setTimeout(ok, 250));
  }
}
export const shadow = "0 60px 90px -34px rgba(60,25,10,.55)";

/** A post as Studio makes it, at `t` seconds of its own five second clip. */
export const Post: React.FC<{ kit: Kit; text: string; scene: string; t: number; fmt?: FormatId; shot?: string; variant?: string; style?: React.CSSProperties }> = ({ kit, text, scene, t, fmt = "post-16x9", shot, variant = "poster", style }) => {
  const box = useRef<HTMLDivElement>(null), [draw, setDraw] = useState<((t: number) => void) | null>(null), [wait] = useState(() => delayRender(`post ${text}`)), format = formatById(fmt)!;
  useEffect(() => {
    let close = () => {}, off = false;
    void (async () => {
      await facesReady([DISPLAY, TEXT, MONO]);
      await document.fonts.ready;
      const l = planPosts(kit, format, parseAnnouncement(text), 1, shot ? { cast: shot } : { scene }).find((x) => x.variant === variant && x.pass);
      if (!l) throw new Error(`no ${variant} for ${text}`);
      const bg = { imageUrl: shot ? null : scene, scene: shot ? null : scene, palette: colorsOf(kit), seed: 1, cast: shot ? { url: shot, surface: { shot, back: scene } } : null };
      // The assets loader reads pictures by address: a scene drawn by code gets one pixel to start with, then its canvas.
      const dot = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='9' height='9'/%3E";
      const plan = shot ? l : { ...l, layers: l.layers.map((x) => (x.type === "image" && x.src === scene ? { ...x, src: dot } : x)) };
      const m = await movingAssets(plan, kit.logo.src, shot ? bg : { ...bg, imageUrl: dot }, 4.5, 1400);
      if (off) return m.close();
      close = m.close;
      const c = document.createElement("canvas"), ctx = c.getContext("2d")!;
      c.width = l.width; c.height = l.height; c.style.cssText = "width:100%;height:100%;display:block";
      box.current!.replaceChildren(c);
      setDraw(() => (at: number) => { ctx.clearRect(0, 0, l.width, l.height); m.assets.scene?.(at); drawLayout(ctx, plan, m.assets, bg, frameAt(plan, "rise", at, 5)); });
    })();
    return () => { off = true; close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useLayoutEffect(() => { if (!draw) return; draw(Math.max(0, Math.min(4.99, t))); continueRender(wait); }, [draw, t, wait]);
  return <div ref={box} style={{ aspectRatio: `${format.width} / ${format.height}`, overflow: "hidden", ...style }} />;
};

export const Head: React.FC<{ f: number; at: number; a: string; b: string; size?: number; top?: number; out?: number; color?: string }> = ({ f, at, a, b, size = 112, top = 48, out = 0, color }) => (
  <div style={{ position: "absolute", left: 0, right: 0, top, display: "flex", justifyContent: "center", gap: 24, opacity: 1 - out }}>
    <div style={up(f, at, 50)}><Type size={size} color={color}>{a}</Type></div><div style={up(f, at + 6, 50)}><Type size={size} sun={ALL}>{b}</Type></div>
  </div>
);
/** A thing standing in the room: it comes up from below, leaning back, and comes to stand. */
export const Stand: React.FC<{ f: number; at: number; x: number; y: number; w: number; h: number; turn?: number; extra?: string; children: React.ReactNode }> = ({ f, at, x, y, w, h, turn = 0, extra = "", children }) => {
  const p = pop(f, at, 16);
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, perspective: 1900 }}>
      <div style={{ position: "absolute", inset: 0, transform: `translateY(${(1 - p) * 820}px) rotateX(${(1 - p) * 26}deg) rotateY(${turn - (1 - p) * 16}deg) ${extra}` }}>{children}</div>
    </div>
  );
};
export const Pointer: React.FC<{ x: number; y: number; press?: boolean }> = ({ x, y, press }) => (
  <svg width="74" height="74" viewBox="0 0 24 24" style={{ position: "absolute", left: x, top: y, transform: `scale(${press ? 0.82 : 1})`, filter: "drop-shadow(0 10px 12px rgba(0,0,0,.45))" }}><path d="M4 2.5 20 11l-7 2.2L9.8 20z" fill="#FFFFFF" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" /></svg>
);
export const Pane: React.FC<{ size: number; children: React.ReactNode }> = ({ size, children }) => (
  <div style={{ position: "absolute", inset: 0, borderRadius: 34, background: "#0E0D0D", boxShadow: shadow, fontFamily: MONO, fontWeight: 500, fontSize: size, lineHeight: 1.75, color: C.cream, padding: "44px 56px", boxSizing: "border-box", whiteSpace: "pre", overflow: "hidden" }}>{children}</div>
);
export const Caret: React.FC<{ f: number }> = ({ f }) => <span style={{ opacity: f % 16 < 9 ? 1 : 0, color: C.ember }}>|</span>;
export const Said: React.FC<{ f: number; src: string; a: string; b: string }> = ({ f, src, a, b }) => (
  <AbsoluteFill style={{ overflow: "hidden" }}><Shader src={src} colors={INKS} at={f / 200} style={{ inset: 0, width: 1920, height: 1080 }} /><Shade /><Words f={f} at={4} a={a} b={b} size={150} /></AbsoluteFill>
);

export type Cue = readonly [string, number, number];
/** The video's own opening, the scenes, the end card, the wipes between them and the sound. */
export const film = (end: number, wipes: number[], cues: Cue[], Open: React.FC<{ f: number }>, Body: React.FC<{ f: number }>) => {
  const frames = (end + END_CARD) * 2, first = wipes[0];
  const all: Cue[] = [["flip", 24, 0.35], ["deny", 32, 0.28], ...[...wipes, end].map((at): Cue => ["whoosh", at - 14, 0.3]), ...cues];
  const Film: React.FC = () => {
    const f = useCurrentFrame() / 2;
    return (
      <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
        <style>{FONTS}</style>
        {f < first && <Open f={f} />}
        {f >= first && f < end && <Body f={f} />}
        {f >= end && <Card f={f - end} world={0} />}
        {wipes.map((at, i) => <PixelWipe key={at} f={f} at={at} stops={SUNSET_STOPS} from={i % 2 ? "br" : "l"} />)}
        <PixelWipe f={f} at={end} stops={SUNSET_STOPS} from="c" />
        <Audio src={staticFile("audio/lumeo-alarm-demo.wav")} trimBefore={38 * 60 - frames} volume={(t) => 0.85 * Math.min(1, t / 20)} />
        {all.map(([s, at, volume], i) => <Sequence key={i} from={Math.round(at * 2)} layout="none"><Audio src={staticFile(`v2/sfx/${s}.wav`)} volume={volume} /></Sequence>)}
      </AbsoluteFill>
    );
  };
  return { film: Film, frames };
};

/* ---------- 1. every push, a post: the real pushes of lumeotech/lumeo on 14 December 2026 ---------- */

const PUSH = 62, STUDIO = PUSH + 82, FEED = STUDIO + 86, BEAT = 28;
const PUSHES = [["009ecfa", "Your app's screenshot in your brand's own scene", "glass:12"], ["f6ab846", "The first post from a link, before and now", "silk:56"], ["2abdbe8", "First posts stand on a real GPU node scene", "orbit:40"], ["fc8480c", "GPU scenes open to everyone", "twist:30"]];
const Terminal: React.FC<{ f: number }> = ({ f }) => {
  const t = f - PUSH;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={PUSH + 6} a="You push" b="the code." />
      <Stand f={f} at={PUSH - 2} x={240} y={262} w={1440} h={590} turn={-5 + t / 14}>
        <Pane size={38}>
          <div style={{ display: "flex", gap: 16, marginBottom: 30 }}>{[C.ember, C.amber, C.rose].map((c) => <span key={c} style={{ width: 24, height: 24, borderRadius: 99, background: c }} />)}</div>
          <div style={{ color: "#A49C93" }}>009ecfa <span style={{ color: C.amber }}>(HEAD {"->"} main)</span></div>
          <div>{"studio: your app's screenshot in your brand's own scene"}</div>
          <div style={{ marginTop: 34 }}><span style={{ color: C.ember }}>$ </span>{"git push".slice(0, Math.max(0, Math.floor((t - 22) / 2)))}<Caret f={f} /></div>
          {t > 44 && <div style={{ color: "#A49C93" }}>To github.com/lumeotech/lumeo{"\n"}<span style={{ color: C.cream }}>   f6ab846..009ecfa  main {"->"} main</span></div>}
        </Pane>
      </Stand>
    </AbsoluteFill>
  );
};
/** The live Studio, recorded while that push arrived; the camera goes to the note it shows. The recording is 2576 wide here, its header is left out. */
const NOTE = { x: 1002, y: 1262 - 77, w: 572, h: 147 };
const Arrives: React.FC<{ f: number }> = ({ f }) => {
  const t = f - STUDIO, near = io(t, 22, 48), press = t > 68 && t < 73, s = (0.64 + near * 1.36) * (1 + io(t, 72, 86) * 0.4), go = 1 - io(t, 44, 64);
  // At first the whole window, then the note in the middle.
  const x = 1288 + (NOTE.x + NOTE.w / 2 - 1288) * near, y = 686 + (NOTE.y + NOTE.h / 2 - 686) * near;
  return (
    <AbsoluteFill><Grid /><AbsoluteFill style={{ background: "#0B0A0A", opacity: near }} />
      <div style={{ position: "absolute", left: 960, top: 640 - near * 20, transformOrigin: "0 0", transform: `scale(${s})` }}>
        <div style={{ position: "absolute", left: -x, top: -y, width: 2576, height: 1372, borderRadius: 26, overflow: "hidden", boxShadow: shadow }}>
          <Img src={file("studio-push.png")} style={{ position: "absolute", left: 0, top: -77, width: 2576, height: 1449 }} />
          <div style={{ position: "absolute", left: NOTE.x, top: NOTE.y, width: NOTE.w, height: NOTE.h, borderRadius: 16, boxShadow: `0 0 0 ${5 * near}px ${C.ember}, 0 0 0 4000px rgba(8,7,7,${0.62 * near})` }} />
        </div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 380, background: "linear-gradient(180deg, rgba(8,7,7,.96) 45%, rgba(8,7,7,0))", opacity: near }} />
      <Head f={f} at={STUDIO + 4} a="Studio" b="sees it." color={near > 0.5 ? C.cream : INK} />
      <Pointer x={1320 + go * 460} y={628 + go * 420} press={press} />
    </AbsoluteFill>
  );
};
const Feed: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill><Grid />
    <Head f={f} at={FEED - 4} a="Every push," b="a new post." />
    {PUSHES.map(([hash, title, look], i) => {
      const at = FEED + i * BEAT, age = Math.max(0, f - at - BEAT), back = PUSHES.length - 1 === i ? 0 : io(age, -2, 12) + Math.floor(age / BEAT) * 1;
      if (f < at - 4 || back > 2) return null;
      return (
        <div key={hash} style={{ position: "absolute", inset: 0, transformOrigin: "50% 24%", transform: `translateY(${-back * 30}px) scale(${1 - back * 0.07})` }}>
          <Stand f={f} at={i ? at : at - 14} x={352} y={240} w={1216} h={684} turn={-4 + (f - at) / 18}>
            <Post kit={LUMEO} text={`${title}: New in Lumeo`} scene={`shader:${look}`} t={(f - at) / 30 + 0.9} style={{ borderRadius: 30, boxShadow: shadow }} />
            <div style={{ position: "absolute", left: "50%", bottom: -44, transform: "translateX(-50%)", display: "flex", gap: 18, background: "#FFFFFF", borderRadius: 99, padding: "16px 34px", boxShadow: "0 20px 40px -14px rgba(60,25,10,.5)", fontFamily: MONO, fontWeight: 500, fontSize: 32, color: INK, whiteSpace: "nowrap" }}><span style={{ color: "#B8400F" }}>{hash}</span>pushed Dec 14</div>
          </Stand>
        </div>
      );
    })}
  </AbsoluteFill>
);
const Push = film(FEED + PUSHES.length * BEAT + 26, [PUSH, STUDIO, FEED], [...[0, 2, 4, 6, 8, 10, 12].map((k): Cue => ["key", PUSH + 24 + k, 0.35]), ["tick", PUSH + 45, 0.5], ["riser", STUDIO + 8, 0.25], ["scan", STUDIO + 46, 0.3], ["click", STUDIO + 68, 0.6], ["boom", FEED, 0.45], ...[1, 2, 3].map((i): Cue => ["flip", FEED + i * BEAT, 0.45])],
  OpenPush, ({ f }) => (f < STUDIO ? <Terminal f={f} /> : f < FEED ? <Arrives f={f} /> : <Feed f={f} />));

/* ---------- 2. the first post from a link moves ---------- */

const ASK = 62, PLAY = ASK + 52, OTHERS = PLAY + 100, CUT = 36, SAID = OTHERS + CUT * 3;
const CLIPS: [Kit, string, string][] = [[starter("midnight"), "v2 is live: Open the app and look around", "twist:30"], [starter("candy"), "We open Friday: First table is yours", "silk:22"], [starter("ocean"), "Now in 14 languages: Same app, your words", "orbit:40"]];
const Link: React.FC<{ f: number }> = ({ f }) => {
  const t = f - ASK, site = "lumeo.technology", press = t > 38 && t < 43;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={ASK + 4} a="Paste" b="your link." size={150} top={230} />
      <div style={{ position: "absolute", left: 360, top: 520, width: 1200, height: 136, borderRadius: 999, background: "#FFFFFF", boxShadow: "0 30px 60px -24px rgba(60,25,10,.4), 0 0 0 1.5px rgba(20,18,17,.08)", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 18px 0 56px", boxSizing: "border-box", ...up(f, ASK + 2, 40) }}>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 52, color: INK }}>{site.slice(0, Math.max(0, Math.floor((t - 12) * 0.75)))}<Caret f={f} /></span>
        <span style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 42, letterSpacing: "-0.02em", color: C.cream, background: INK, borderRadius: 999, padding: "26px 48px", transform: `scale(${press ? 0.93 : 1})` }}>Build my kit</span>
      </div>
    </AbsoluteFill>
  );
};
const Playing: React.FC<{ f: number }> = ({ f }) => {
  const t = f - PLAY, sec = Math.max(0, t / 26), press = t > 74 && t < 79, go = 1 - io(t, 50, 70);
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={PLAY + 4} a="Post one" b="already moves." />
      <Stand f={f} at={PLAY - 8} x={320} y={212} w={1280} h={720} turn={-5 + t / 16}>
        <Post kit={LUMEO} text="Everything you show: On-brand. Provable." scene="shader:silk:56" t={sec} style={{ borderRadius: 30, boxShadow: shadow }} />
      </Stand>
      <div style={{ position: "absolute", left: 420, right: 420, top: 978, height: 10, borderRadius: 9, background: "rgba(20,18,17,.14)" }}><div style={{ height: "100%", width: `${Math.min(100, (sec / 5) * 100)}%`, borderRadius: 9, background: ALL }} /></div>
      <div style={{ position: "absolute", left: 1270, top: 808, ...up(f, PLAY + 40, 40) }}><span style={{ display: "block", fontFamily: LIGHT, fontWeight: 600, fontSize: 44, letterSpacing: "-0.02em", color: INK, background: "#FFFFFF", borderRadius: 999, padding: "26px 46px", boxShadow: "0 24px 50px -14px rgba(0,0,0,.6)", transform: `scale(${press ? 0.93 : 1})` }}>Download video</span></div>
      <Pointer x={1540 + go * 300} y={870 + go * 260} press={press} />
    </AbsoluteFill>
  );
};
const Others: React.FC<{ f: number }> = ({ f }) => {
  const i = Math.min(2, Math.floor((f - OTHERS) / CUT)), [kit, text, look] = CLIPS[i], t = f - OTHERS - i * CUT;
  return <AbsoluteFill style={{ overflow: "hidden" }}><Post key={i} kit={kit} text={text} scene={`shader:${look}`} t={0.7 + t / 24} style={{ width: 1920, height: 1080, transform: `scale(${1.06 - 0.05 * io(t, 0, CUT)})` }} /></AbsoluteFill>;
};
const Moving = film(SAID + 54, [ASK, OTHERS, SAID], [...[0, 4, 8, 12, 16, 20].map((k): Cue => ["key", ASK + 13 + k, 0.35]), ["click", ASK + 38, 0.6], ["boom", PLAY, 0.5], ["whoosh", PLAY - 6, 0.35], ["click", PLAY + 74, 0.6], ["flip", OTHERS + CUT, 0.45], ["flip", OTHERS + CUT * 2, 0.45]],
  OpenMoving, ({ f }) => (f < PLAY ? <Link f={f} /> : f < OTHERS ? <Playing f={f} /> : f < SAID ? <Others f={f} /> : <Said f={f - SAID} src="shader:silk:56" a="Paste a link." b="Get a video." />));

/* ---------- 3. a brand's own scene ---------- */

const PICK = 66, EVERY = PICK + 110, OWN = "shader:glass:49";
const TILES = ["silk:56", "twist:30", "orbit:40", "glass:12", "silk:22", "glass:49", "twist:71", "orbit:77"].map((s) => `shader:${s}`), CHOSEN = TILES.indexOf(OWN);
const TW = 400, TH = 290, TG = 28, TX = (1920 - 4 * TW - 3 * TG) / 2, TY = 290;
const Pick: React.FC<{ f: number }> = ({ f }) => {
  const t = f - PICK, grow = io(t, 70, 92), press = t > 56 && t < 61, go = 1 - io(t, 30, 54), at = (i: number) => [TX + (i % 4) * (TW + TG), TY + Math.floor(i / 4) * (TH + TG)], [cx, cy] = at(CHOSEN);
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={PICK + 4} a="Pick a scene." b="Make it yours." size={120} top={72} />
      {TILES.map((src, i) => {
        const own = i === CHOSEN, [x, y] = at(i), g = own ? grow : 0;
        return (
          <div key={src} style={{ position: "absolute", left: x * (1 - g), top: y * (1 - g), width: TW + (1920 - TW) * g, height: TH + (1080 - TH) * g, zIndex: own ? 2 : 1, opacity: own ? 1 : 1 - grow, transform: `translateY(${(1 - pop(f, PICK - 4 + i * 2, 14)) * 700}px) scale(${own && press ? 0.95 : 1})`, borderRadius: 26 * (1 - g), overflow: "hidden", boxShadow: own && t > 58 ? `0 0 0 ${9 * (1 - g)}px #F4F1EA, 0 0 0 ${18 * (1 - g)}px ${C.ember}, ${shadow}` : "0 30px 50px -24px rgba(60,25,10,.5)" }}>
            <Shader src={src} colors={INKS} at={t / 220} size={own ? 1600 : 640} style={{ inset: 0, width: "100%", height: "100%" }} />
          </div>
        );
      })}
      <div style={{ position: "absolute", inset: 0, zIndex: 3, opacity: 1 - grow }}><Pointer x={cx + 230 + go * 700} y={cy + 150 + go * 380} press={press} /></div>
    </AbsoluteFill>
  );
};
const SIZES: [FormatId, string, number, number, number, number][] = [["post-16x9", "Weekend update: v2 is live", 96, 252, 832, 468], ["square", "Weekend update: v2 is live", 966, 252, 468, 468], ["story", "Weekend update: v2 is live", 1474, 252, 350, 622], ["x-banner", "Everything you show: On-brand. Provable.", 96, 758, 1338, 446]];
const Every: React.FC<{ f: number }> = ({ f }) => {
  const t = f - EVERY;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={EVERY + 2} a="One scene." b="Every post." size={130} top={50} />
      <div style={{ position: "absolute", inset: 0, transformOrigin: "50% 220px", transform: "scale(.84)" }}>{SIZES.map(([fmt, text, x, y, w, h], i) => <Stand key={fmt} f={f} at={EVERY - 6 + i * 5} x={x} y={y} w={w} h={h} turn={-2 + t / 40}><Post kit={LUMEO} text={text} scene={OWN} fmt={fmt} t={0.6 + (t - i * 5) / 26} style={{ borderRadius: 24, boxShadow: "0 40px 60px -28px rgba(60,25,10,.5)" }} /></Stand>)}</div>
    </AbsoluteFill>
  );
};
const Signature = film(EVERY + 112, [PICK, EVERY], [...[0, 2, 4, 6].map((k): Cue => ["tick", PICK + k * 2, 0.25]), ["click", PICK + 56, 0.6], ["boom", PICK + 70, 0.45], ...[0, 1, 2, 3].map((i): Cue => ["flip", EVERY + i * 5, 0.35])],
  OpenSignature, ({ f }) => (f < EVERY ? <Pick f={f} /> : <Every f={f} />));

/* ---------- 4. the product shot ---------- */

const FLAT = 62, STANDS = FLAT + 66, PHONE = STANDS + 92, TOLD = PHONE + 80;
const Flat: React.FC<{ f: number }> = ({ f }) => {
  const t = f - FLAT, drag = io(t, 22, 50);
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={FLAT + 4} a="Drop in" b="a screenshot." />
      <div style={{ position: "absolute", left: 360, top: 232, width: 1200, height: 730, borderRadius: 40, border: `5px dashed ${drag > 0.6 ? C.ember : "rgba(20,18,17,.28)"}`, boxSizing: "border-box", ...up(f, FLAT + 4, 40) }} />
      <div style={{ position: "absolute", left: 1500 - 1060 * drag, top: 760 - 488 * drag, width: 1040, height: 650, overflow: "hidden", borderRadius: 18, transform: `rotate(${9 * (1 - drag)}deg) scale(${0.6 + 0.4 * drag})`, transformOrigin: "0 0", boxShadow: shadow }}><Img src={file("app-hub.png")} style={{ width: "100%", display: "block" }} /></div>
      <Pointer x={1720 - 800 * drag} y={930 - 320 * drag} press={t > 18 && t < 50} />
    </AbsoluteFill>
  );
};
const Shot: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill><Grid />
    <Head f={f} at={STANDS + 4} a="It stands" b="in your scene." />
    <Stand f={f} at={STANDS - 8} x={280} y={222} w={1360} h={765} turn={-5 + (f - STANDS) / 14}>
      <Post kit={LUMEO} text="Every brand on one page: The Hub is open" scene="shader:glass:12" shot={file("app-hub.png")} t={(f - STANDS) / 26} style={{ borderRadius: 30, boxShadow: shadow }} />
    </Stand>
  </AbsoluteFill>
);
const PHONES: [Kit, FormatId, string, string, number, number, number, number][] = [[LUMEO, "story", "silk:56", "Whose brand is it: Check it first", 150, 214, 450, 800], [starter("midnight"), "square", "twist:30", "Check a brand: From your phone", 660, 314, 600, 600], [starter("neon"), "story", "orbit:40", "Whose brand is it: Check it first", 1320, 214, 450, 800]];
const Phones: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill><Grid />
    <Head f={f} at={PHONE + 2} a="Phone apps," b="too." />
    {PHONES.map(([kit, fmt, look, text, x, y, w, h], i) => <Stand key={i} f={f} at={PHONE - 6 + i * 5} x={x} y={y} w={w} h={h} turn={-3 + (f - PHONE) / 24}><Post kit={kit} text={text} fmt={fmt} scene={`shader:${look}`} shot={file("app-check-phone.png")} t={0.3 + (f - PHONE - i * 5) / 26} style={{ borderRadius: 28, boxShadow: shadow }} /></Stand>)}
  </AbsoluteFill>
);
const ShotFilm = film(TOLD + 52, [FLAT, STANDS, PHONE, TOLD], [["scan", FLAT + 22, 0.3], ["click", FLAT + 50, 0.55], ["boom", STANDS + 2, 0.5], ...[0, 1, 2].map((i): Cue => ["flip", PHONE + i * 5, 0.35])],
  OpenShot, ({ f }) => (f < STANDS ? <Flat f={f} /> : f < PHONE ? <Shot f={f} /> : f < TOLD ? <Phones f={f} /> : <Said f={f - TOLD} src="shader:glass:12" a="One screenshot." b="Picture or video." />));

/* ---------- 5. the scene on a team's own website ---------- */

const PASTE = 62, SITE = PASTE + 76, TURN = 54;
const SITES: [Kit, string, string, string][] = [[LUMEO, "silk:56", "Everything you show.", "Open Studio"], [starter("midnight"), "twist:30", "Ship in the dark.", "Read the log"], [starter("ocean"), "orbit:40", "Calm by default.", "Take a look"]];
const CODE = sceneEmbed("shader:silk:56", INKS, "https://lumeo.technology").replace("&amp;c=", "\n    &amp;c=").replace(" title=", "\n    title=").replace(" style=\"position:absolute", "\n    style=\"position:absolute").replace(";border:0", ";\n    border:0").split("\n");
const Paste: React.FC<{ f: number }> = ({ f }) => {
  let left = Math.max(0, (f - PASTE - 24) * 16);
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={PASTE + 4} a="Copy. Paste." b="That's it." />
      <Stand f={f} at={PASTE - 2} x={230} y={250} w={1460} h={680} turn={4 - (f - PASTE) / 16}>
        <Pane size={29}>
          <div style={{ color: "#A49C93", marginBottom: 14 }}>index.html</div>
          {CODE.map((l, i) => { const s = l.slice(0, Math.max(0, left)); left -= l.length; return <div key={i} style={{ minHeight: "1.75em", color: /iframe src|&amp;c=/.test(l) ? C.amber : /your section/.test(l) ? "#A49C93" : C.cream }}>{s}</div>; })}
        </Pane>
      </Stand>
    </AbsoluteFill>
  );
};
const Website: React.FC<{ f: number }> = ({ f }) => {
  const t = f - SITE, i = Math.min(2, Math.floor(t / TURN)), [kit, look, line, cta] = SITES[i], s = t - i * TURN, lit = i ? 1 : io(t, 18, 40), ink = lit > 0.5 ? "#FFFFFF" : INK, top = lit > 0.92 ? "#FFFFFF" : INK;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={SITE + 2} a="Your scene," b="on your site." />
      <Stand f={f} at={SITE - 8} x={190} y={210} w={1540} h={830} turn={-4 + t / 20}>
        <div style={{ position: "absolute", inset: 0, borderRadius: 30, overflow: "hidden", background: "#FFFFFF", boxShadow: shadow }}>
          <div style={{ position: "absolute", left: 0, right: 0, top: 64, bottom: 0, clipPath: `inset(${(1 - lit) * 100}% 0 0 0)` }}>
            <Shader key={look} src={`shader:${look}`} colors={colorsOf(kit)} at={s / 150} style={{ inset: 0, width: 1540, height: 766 }} />
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(90deg, rgba(8,7,7,.74), rgba(8,7,7,.06) 78%)" }} />
          </div>
          <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 64, background: "#ECE7DF", display: "flex", alignItems: "center", gap: 14, paddingLeft: 30 }}>{[0, 1, 2].map((k) => <span key={k} style={{ width: 20, height: 20, borderRadius: 99, background: "rgba(20,18,17,.2)" }} />)}</div>
          <div style={{ position: "absolute", left: 76, top: 108, display: "flex", alignItems: "center", gap: 18, fontFamily: LIGHT, fontWeight: 600, fontSize: 40, letterSpacing: "-0.03em", color: top }}><Img src={kit.logo.src} style={{ width: 54, height: 54 }} />{kit.name}</div>
          <div style={{ position: "absolute", left: 68, top: 290, fontFamily: LIGHT, fontWeight: 600, fontSize: 138, lineHeight: 1.04, letterSpacing: "-0.055em", color: ink, width: 1000 }}>{line}</div>
          <span style={{ position: "absolute", left: 76, top: line.length > 18 ? 648 : 500, fontFamily: LIGHT, fontWeight: 600, fontSize: 38, letterSpacing: "-0.02em", color: lit > 0.5 ? INK : "#FFFFFF", background: ink, borderRadius: 999, padding: "24px 44px" }}>{cta}</span>
        </div>
      </Stand>
    </AbsoluteFill>
  );
};
const Web = film(SITE + TURN * 3, [PASTE, SITE], [["click", PASTE + 20, 0.55], ...[0, 6, 12, 18, 24].map((k): Cue => ["key", PASTE + 26 + k, 0.3]), ["riser", SITE + 2, 0.25], ["boom", SITE + 20, 0.45], ["flip", SITE + TURN, 0.45], ["flip", SITE + TURN * 2, 0.45]],
  OpenWebsite, ({ f }) => (f < SITE ? <Paste f={f} /> : <Website f={f} />));

export const FILMS = { Push, Moving, Signature, Shot: ShotFilm, Website: Web };
