import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, Audio, continueRender, delayRender, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { openCast } from "@/lib/cast";
import type { Scene } from "@/lib/finish";
import { openShader } from "@/lib/shader-scene";
import { C, MONO, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { Words } from "./CastFilm";
import { ALL, Grid, INK, Type } from "./HolderFilm";
import { PixelWipe, SUNSET_STOPS } from "./HubFilm";
import { pop, up } from "./IdlexCollab";
import { Coin3D, Env, R } from "./Logo3D";
import { LIGHT } from "./StyleStudy";
import { Card } from "./TechPictures";

/**
 * The first post from a link, before and now. Both cards are Studio's own for lumeo.technology
 * (scripts/record-link-kit.mjs); the scenes are drawn here, frame by frame, by the site's own shader.
 */
/** In thirtieths of a second. */
const LINK = 62, BREAK = LINK + 72, SWEEP = BREAK + 84, LOOKS = SWEEP + 74, CAST = LOOKS + 104, WALL = CAST + 66, END = WALL + 66;
export const LINK_KIT_FRAMES = (END + 84) * 2;
const LUMEO = ["#0B0A0A", "#FF6B35", "#F4F1EA", "#D83791"], SITE = "lumeo.technology";

/** A WebGL scene of the site, drawn for this frame. From 1 up it is drawn twice as fine, and its motion simply goes on. */
const Gl: React.FC<{ open: () => Scene | Promise<Scene>; at: number; style: React.CSSProperties }> = ({ open, at, style }) => {
  const box = useRef<HTMLDivElement>(null), [scene, setScene] = useState<Scene | null>(null), [wait] = useState(() => delayRender("scene"));
  useEffect(() => {
    let mine: Scene | null = null, off = false;
    void Promise.resolve(open()).then((s) => { if (off) return s.close(); mine = s; s.canvas.style.cssText = "width:100%;height:100%;object-fit:cover;display:block"; box.current!.replaceChildren(s.canvas); setScene(s); });
    return () => { off = true; mine?.close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useLayoutEffect(() => { if (!scene) return; scene.draw(at); continueRender(wait); }, [scene, at, wait]);
  return <div ref={box} style={{ position: "absolute", overflow: "hidden", ...style }} />;
};
export const Shader: React.FC<{ src: string; colors: string[]; at: number; style: React.CSSProperties; size?: number }> = ({ src, colors, at, style, size = 1920 }) => <Gl open={() => openShader(src, colors, size)} at={1 + at} style={style} />;
/** Dark under the words, so they read on any scene. */
export const Shade: React.FC = () => <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(8,7,7,.96) 8%, rgba(8,7,7,.86) 30%, rgba(8,7,7,0) 62%)" }} />;
const full: React.CSSProperties = { inset: 0, width: 1920, height: 1080 };

/** The problem, told by the coin: it turns once and its color is gone. */
export const Problem: React.FC<{ f: number; a?: string; b?: string; size?: number }> = ({ f, a = "Good brand.", b = "Basic posts.", size = 150 }) => {
  const turn = pop(f, 24, 15), gray = io(f, 26, 40);
  return (
    <AbsoluteFill>
      <Grid />
      <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 50px 44px rgba(60,25,10,.35))" }}>
        <Env /><ambientLight intensity={0.35} /><directionalLight position={[-5, 7, 9]} intensity={1.6} color="#FFFFFF" />
        <group position={[-560, 0, 0]} scale={(340 / R) * (0.7 + 0.3 * pop(f, -6, 14))} rotation={[0.12, -0.55 + f / 160 + turn * Math.PI * 2, 0]}><Coin3D gray={gray} /></group>
      </ThreeCanvas>
      <div style={{ position: "absolute", left: 812, top: 372 }}>
        <div style={up(f, -20, 60)}><Type size={size} sun={ALL}>{a}</Type></div>
        <div style={up(f, 22, 60)}><Type size={size} color="#8B857E">{b}</Type></div>
      </div>
    </AbsoluteFill>
  );
};

const W = 1440, H = 810, LEFT = 240, TOP = 222, CELL = 45, COLS = W / CELL, ROWS = H / CELL;
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const before = staticFile("link-kit/before.png");

/** When the wave reaches a tile, and how far over it is, 0 to 1. */
const over = (i: number, f: number) => { const c = i % COLS, r = Math.floor(i / COLS); return Math.min(1, Math.max(0, (f - ((c / COLS) * 34 + (1 - r / ROWS) * 8 + rnd(i) * 4)) / 15)); };
/** The old card under a wave of pixels: each tile lifts, catches the light, turns over and is gone. What the wave has not reached is one picture. */
const Tiles: React.FC<{ f: number }> = ({ f }) => {
  const all = Array.from({ length: COLS * ROWS }, (_, i) => ({ i, x: (i % COLS) * CELL, y: Math.floor(i / COLS) * CELL, t: over(i, f) })), rest = all.filter((x) => !x.t);
  return (
    <>
      {rest.length > 0 && <Img src={before} style={{ position: "absolute", inset: 0, width: W, height: H, borderRadius: 34, clipPath: `path("${rest.map(({ x, y }) => `M${x - 0.5} ${y - 0.5}h${CELL + 1}v${CELL + 1}h-${CELL + 1}z`).join("")}")` }} />}
      {all.filter((x) => x.t > 0 && x.t < 1).map(({ i, x, y, t }) => {
        const lift = Math.sin(Math.PI * Math.min(1, t * 1.15)), hot = Math.min(1, t * 2.6);
        return (
          <div key={i} style={{
            position: "absolute", left: x, top: y, width: CELL, height: CELL, overflow: "hidden", borderRadius: 3 + 5 * t,
            transform: `translate3d(${t * t * 70}px, ${-lift * (26 + 40 * rnd(i + 400))}px, ${lift * (120 + 150 * rnd(i + 77))}px) rotate3d(0.35, 1, 0, ${t * 190}deg) scale(${1 - t * t * 0.92})`,
            background: `url(${before}) ${-x}px ${-y}px / ${W}px ${H}px`,
          }}>
            <div style={{ position: "absolute", inset: 0, background: `linear-gradient(135deg, #FFF1E0, ${[C.ember, C.rose, "#D83791", "#FF8A5C"][Math.floor(rnd(i + 31) * 4)]} 55%)`, opacity: hot }} />
          </div>
        );
      })}
    </>
  );
};

const Compare: React.FC<{ f: number }> = ({ f }) => {
  const typed = SITE.slice(0, Math.max(0, Math.floor((f - LINK - 6) * 0.75))), press = f >= LINK + 33 && f < LINK + 38, rise = pop(f, LINK + 36, 16), say = f >= BREAK + 8;
  // The line goes in from the right, back, and out again.
  const s = f - SWEEP, line = s < 0 ? 1.02 : 1.02 - 0.74 * io(s, 0, 24) + 0.36 * io(s, 24, 40) - 1.0 * io(s, 40, 56), old = s >= 0 && s < 56;
  const dive = io(f, LOOKS - 16, LOOKS), live = Math.max(0, f - BREAK), tilt = (1 - rise) * 24 + 9 * (1 - io(f, BREAK + 10, BREAK + 46)) * rise;
  return (
    <AbsoluteFill>
      <Grid />
      {!say && (
        <div style={{ position: "absolute", left: 410, top: 478 - 430 * io(f, LINK + 33, LINK + 46), width: 1100, height: 124, borderRadius: 999, background: "#FFFFFF", boxShadow: "0 30px 60px -24px rgba(60,25,10,.4), 0 0 0 1.5px rgba(20,18,17,.08)", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 16px 0 52px", boxSizing: "border-box", ...up(f, LINK - 8, 40), ...(f > LINK + 10 ? { transform: `translateY(${-230 * io(f, BREAK - 6, BREAK + 8)}px)`, opacity: 1, filter: "none" } : {}) }}>
          <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 48, color: INK }}>{typed}<span style={{ opacity: f % 16 < 9 ? 1 : 0, color: C.ember }}>|</span></span>
          <span style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 40, letterSpacing: "-0.02em", color: C.cream, background: INK, borderRadius: 999, padding: "24px 44px", transform: `scale(${press ? 0.94 : 1})` }}>Build my kit</span>
        </div>
      )}
      {say && <div style={{ position: "absolute", left: 0, right: 0, top: 52, display: "flex", justifyContent: "center", opacity: 1 - dive }}>
        <div style={up(f, BREAK + 10, 50)}><Type size={112}>Same link.</Type></div><div style={{ ...up(f, BREAK + 16, 50), marginLeft: 22 }}><Type size={112} sun={ALL}>New first post.</Type></div>
      </div>}
      {f >= LINK + 34 && (
        <div style={{ position: "absolute", left: LEFT, top: TOP, width: W, height: H, perspective: 1900, transformOrigin: "74% 49%", transform: `scale(${1 + dive * 2.75})` }}>
          <div style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d", transform: `translateY(${(1 - rise) * 760}px) rotateX(${tilt}deg) rotateY(${-tilt * 0.8}deg)` }}>
            <div style={{ position: "absolute", inset: 0, borderRadius: 34, overflow: "hidden", boxShadow: "0 60px 90px -34px rgba(60,25,10,.55)", background: "#0B0A0A", visibility: f < BREAK ? "hidden" : "visible" }}>
              <Shader src="shader:silk:56" colors={LUMEO} at={live / 260} style={{ left: W * 0.48 - 2, top: 0, width: W * 0.52 + 2, height: H }} />
              <Img src={staticFile("link-kit/now.png")} style={{ position: "absolute", inset: 0, width: W, height: H, opacity: 1 - dive }} />
              {old && <Img src={before} style={{ position: "absolute", inset: 0, width: W, height: H, clipPath: `inset(0 0 0 ${Math.min(1, Math.max(0, line)) * 100}%)` }} />}
            </div>
            {f < BREAK && <Img src={before} style={{ position: "absolute", inset: 0, width: W, height: H, borderRadius: 34, boxShadow: "0 60px 90px -34px rgba(60,25,10,.55)" }} />}
            {f >= BREAK && f < BREAK + 64 && <div style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d" }}><Tiles f={f - BREAK} /></div>}
            {old && line > 0 && line < 1 && (
              <div style={{ position: "absolute", left: line * W - 4, top: -24, width: 8, height: H + 48, borderRadius: 9, background: "#FFFFFF", boxShadow: "0 0 0 2px rgba(20,18,17,.12), 0 10px 30px rgba(0,0,0,.45)" }}>
                <div style={{ position: "absolute", left: -38, top: H / 2 - 18, width: 84, height: 84, borderRadius: 99, background: "#FFFFFF", boxShadow: "0 14px 34px rgba(0,0,0,.45)", display: "grid", placeItems: "center" }}>
                  <svg width="44" height="30" viewBox="0 0 44 30" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"><path d="M14 4 3 15l11 11M30 4l11 11-11 11" /></svg>
                </div>
                {([["Now", -1], ["Before", 1]] as const).map(([t, side]) => <span key={t} style={{ position: "absolute", top: 56, ...(side < 0 ? { right: 34 } : { left: 34 }), fontFamily: LIGHT, fontWeight: 600, fontSize: 40, letterSpacing: "-0.02em", color: INK, background: "#FFFFFF", borderRadius: 99, padding: "10px 28px", boxShadow: "0 10px 26px rgba(0,0,0,.35)" }}>{t}</span>)}
              </div>
            )}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};

/** Each scene full screen in another brand's colors, cut on the beat. */
const FOUR = [["shader:silk:56", LUMEO], ["shader:twist:30", ["#0D1B2A", "#3DDC97", "#F2F5FA", "#5B8CFF"]], ["shader:glass:12", ["#120B2E", "#FF3D9A", "#F5F3FF", "#00E5FF"]], ["shader:orbit:40", ["#062A3F", "#36C5F0", "#EEF8FC", "#2EC4B6"]]] as const;
const STEP = (CAST - LOOKS) / FOUR.length;
const Looks: React.FC<{ f: number }> = ({ f }) => {
  const i = Math.min(FOUR.length - 1, Math.floor(f / STEP)), [src, colors] = FOUR[i], t = f - i * STEP;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Shader key={src} src={src} colors={[...colors]} at={(i ? 0 : (LOOKS - BREAK) / 260) + t / 130} style={{ ...full, transform: `scale(${1.16 - 0.12 * io(t, 0, STEP)})` }} />
      <div style={{ position: "absolute", inset: 0, opacity: io(f, 0, 12) }}><Shade /></div>
      <Words f={f} at={6} a="Drawn by code," b="in your colors." size={140} />
    </AbsoluteFill>
  );
};

const Chrome: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill style={{ background: "#0B0A0A" }}>
    <Gl open={() => openCast(staticFile("link-kit/lumeo-icon.svg"), { src: staticFile("link-kit/folds.webp"), look: "chrome", back: "shader:glass:12" }, LUMEO, 1500)} at={0.16 + 0.84 * Math.min(1, f / 60)} style={{ left: 820, top: -160, width: 1400, height: 1400 }} />
    <div style={{ position: "absolute", left: 0, top: 0, width: 820, height: 1080, background: "#0B0A0A" }} />
    <div style={{ position: "absolute", left: 90, top: 380 }}>
      <div style={up(f, 2, 50)}><Type size={142} color={C.cream}>Your logo,</Type></div>
      <div style={up(f, 8, 50)}><Type size={142} sun={ALL}>in chrome.</Type></div>
    </div>
  </AbsoluteFill>
);

/** Posts from the ready-made kits, as Studio exported them. */
const ROWS_OF = [["candy", "midnight", "signal", "forest", "neon"], ["ocean", "sunset", "paper", "lime", "mono"], ["neon", "signal", "candy", "midnight", "ocean"]];
const Wall: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill style={{ background: "#0B0A0A", perspective: 2100 }}>
    <div style={{ position: "absolute", left: -560, top: -330, transformStyle: "preserve-3d", transform: `rotateX(34deg) rotateZ(-17deg) scale(${1.3 - 0.16 * io(f, 0, 60)})` }}>
      {ROWS_OF.map((row, r) => (
        <div key={r} style={{ display: "flex", gap: 34, marginBottom: 34, transform: `translateX(${(r % 2 ? -1 : 1) * (f * 3.2 - 90)}px)` }}>
          {row.map((k) => <Img key={k} src={staticFile(`link-kit/kit-${k}.jpg`)} style={{ width: 760, borderRadius: 26, boxShadow: "0 40px 70px rgba(0,0,0,.6)" }} />)}
        </div>
      ))}
    </div>
    <Shade />
    <Words f={f} at={6} a="Any brand." b="Just paste the link." size={140} />
  </AbsoluteFill>
);

export const LinkKitFilm: React.FC = () => {
  const f = useCurrentFrame() / 2;
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      {f < LINK && <Problem f={f} />}
      {f >= LINK && f < LOOKS && <Compare f={f} />}
      {f >= LOOKS && f < CAST && <Looks f={f - LOOKS} />}
      {f >= CAST && f < WALL && <Chrome f={f - CAST} />}
      {f >= WALL && f < END && <Wall f={f - WALL} />}
      {f >= END && <Card f={f - END} world={0} />}
      <PixelWipe f={f} at={LINK} stops={SUNSET_STOPS} from="l" />
      <PixelWipe f={f} at={CAST} stops={SUNSET_STOPS} from="br" />
      <PixelWipe f={f} at={WALL} stops={SUNSET_STOPS} from="l" />
      <PixelWipe f={f} at={END} stops={SUNSET_STOPS} from="c" />
      <Audio src={staticFile("audio/lumeo-alarm-demo.wav")} trimBefore={38 * 60 - LINK_KIT_FRAMES} volume={(t) => 0.85 * Math.min(1, t / 20)} />
      {([["flip", 24, 0.35], ["deny", 32, 0.28], ["whoosh", LINK - 14, 0.3], ...[0, 4, 8, 12, 16, 20].map((t) => ["key", LINK + 8 + t, 0.35] as const), ["click", LINK + 33, 0.55], ["riser", BREAK - 34, 0.3], ["boom", BREAK + 2, 0.5], ["whoosh", BREAK + 4, 0.4], ["whoosh", SWEEP, 0.28], ["whoosh", SWEEP + 38, 0.28], ["whoosh", LOOKS - 14, 0.4], ...[1, 2, 3].map((i) => ["flip", LOOKS + i * STEP, 0.4] as const), ["whoosh", CAST - 14, 0.3], ["lock", CAST + 10, 0.35], ["whoosh", WALL - 14, 0.3], ["whoosh", END - 14, 0.3]] as const).map(([s, at, volume]) => (
        <Sequence key={`${s}${at}`} from={Math.round(at * 2)} layout="none"><Audio src={staticFile(`v2/sfx/${s}.wav`)} volume={volume} /></Sequence>
      ))}
    </AbsoluteFill>
  );
};
