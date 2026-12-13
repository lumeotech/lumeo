import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, DISPLAY, MONO } from "./Ad";
import { Coin, End, MARK, Mat, Wedges, WIPE } from "./BrandAd";
import { CA } from "./Demo";
import { ALL, clamp01, Fly, INK, knock, mix, PAPER, spr, Type, World } from "./HolderFilm";
import { sunsetAt } from "./Logo3D";
import data from "./ecosystem-data.json";

/**
 * The ecosystem update, as a film and as one picture (its last list). The coin stays at the left. For each part of the
 * ecosystem one ray of the mark leaves the coin and becomes the bar that names it, with the real thing above it: the
 * colors of every project in the Hub, the picture a GPU node rendered, a post the MCP server made, an answer from Brand
 * check. At the end all five rays come out at once and are the list. Figures and sources: brand/x/ecosystem/post.md.
 * 120 BPM, so a beat is half a second; scripts/ecosystem-music.mjs has the same times.
 */

const DATE = "December 13, 2026", PAGES = data.kits.length;
const ROWS: [part: string, now: string][] = [
  ["Robinhood Chain Hub", `${PAGES} project pages`],
  ["GPU backgrounds", "first jobs verified"],
  ["AI assistants, by MCP", "4 tools live"],
  ["Brand check", "new"],
  ["Holder access", "7 days early"],
];
const S = { parts: 2, list: 17, end: 21 }, LEN = 3, FPS = 60;
export const ECO_FRAMES = 25 * FPS;
const at = (i: number) => S.parts + i * LEN;
const COIN = { x: 392, y: 540, r: 372 };
const ink = (i: number) => (i === ROWS.length - 1 ? C.cream : INK);

/* ---------- the rays ---------- */

type Bar = { x: number; y: number; w: number; h: number };
/** Where the ray lies on the coin before it leaves. */
const HOME: Bar = { x: COIN.x + 94, y: COIN.y, w: 176, h: 52 };
const FULL: Bar = { x: 820, y: 914, w: 1028, h: 132 };
const RIGHT = FULL.x + FULL.w, ROW = { h: 124, top: 372, step: 139 };
/** In the list each bar starts just outside the rim, so the left ends follow the coin. */
const row = (i: number): Bar => { const y = ROW.top + i * ROW.step, x = COIN.x + Math.sqrt((COIN.r + 92) ** 2 - (y - COIN.y) ** 2) - 18; return { x, y, w: RIGHT - x, h: ROW.h }; };
const between = (a: Bar, b: Bar, p: number): Bar => ({ x: mix(a.x, b.x, p), y: mix(a.y, b.y, p), w: Math.max(40, mix(a.w, b.w, p)), h: mix(a.h, b.h, p) });

type Shot = { i: number; bar: Bar; p: number; now: string };
/** The bars out at `t`: one in each part, all five in the list. */
const shots = (t: number): Shot[] => {
  if (t >= S.list) return ROWS.flatMap(([, now], i) => { const p = spr(t, S.list + i * 0.25); return p ? [{ i, p, bar: between(HOME, row(i), p), now }] : []; });
  const i = Math.floor((t - S.parts) / LEN);
  if (i < 0) return [];
  const p = spr(t, at(i) + 0.06) * (1 - clamp01((t - at(i) - LEN + 0.2) / 0.18) ** 2);
  return p > 0 ? [{ i, p, bar: between(HOME, FULL, p), now: i ? ROWS[i][1] : `${landed(t - at(0))} project pages` }] : [];
};

const Bars: React.FC<{ t: number }> = ({ t }) => {
  const list = shots(t);
  return (
    <>
      {/* lit from high up and with nothing to reflect, so the shine runs above the words */}
      <ThreeCanvas width={1920} height={1080} camera={{ fov: (2 * Math.atan(540 / 2600) * 180) / Math.PI, position: [0, 0, 2600], near: 10, far: 6000 }} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 30px 34px rgba(0,0,0,.5))" }}>
        <ambientLight intensity={2.9} />
        <directionalLight position={[-3, 16, 3]} intensity={1.5} color="#FFFFFF" />
        {list.map(({ i, bar: { x, y, w, h } }) => {
          const c = sunsetAt(i / (ROWS.length - 1));
          return <mesh key={i} position={[x + w / 2 - 960, 540 - y, 0]} rotation={[0, 0, Math.PI / 2]}><capsuleGeometry args={[h / 2, Math.max(1, w - h), 24, 64]} /><meshPhysicalMaterial color={c} metalness={0.1} roughness={0.25} clearcoat={1} clearcoatRoughness={0.12} emissive={c} emissiveIntensity={0.12} /></mesh>;
        })}
      </ThreeCanvas>
      {list.map(({ i, bar: { x, y, w, h }, p, now }) => (
        <div key={i} style={{ position: "absolute", left: x, width: w, top: y - h / 2, height: h, boxSizing: "border-box", padding: "0 52px 4px 50px", borderRadius: h / 2, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "space-between", color: ink(i), whiteSpace: "nowrap", opacity: clamp01((p - 0.86) / 0.12) }}>
          <span style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 54, letterSpacing: "-0.02em" }}>{ROWS[i][0]}</span>
          <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 33, letterSpacing: "-0.02em" }}>{now}</span>
        </div>
      ))}
    </>
  );
};

/* ---------- what is above the bar, 1028 x 690 from the top right; `a` is the time since the part opened ---------- */

const BOX = { left: FULL.x, top: 92, width: FULL.w, height: 700 };
const typed = (text: string, a: number, from: number, to: number) => text.slice(0, Math.round(text.length * clamp01((a - from) / (to - from))));
const Caret: React.FC<{ a: number; until: number }> = ({ a, until }) => (a < until ? <span style={{ display: "inline-block", width: 5, height: "1em", marginLeft: 6, background: C.ember, verticalAlign: "-0.14em" }} /> : null);

// 1: one swatch for each project, in the colors read from its own site. The strongest one leads, and the rack runs by hue
const hsl = (hex: string) => { const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255), hi = Math.max(r, g, b), c = hi - Math.min(r, g, b); return { c, h: c ? (((hi === r ? (g - b) / c : hi === g ? 2 + (b - r) / c : 4 + (r - g) / c) * 60) + 360) % 360 : 0 }; };
const RACKED = data.kits.map((colors) => [...colors].sort((a, b) => hsl(b).c - hsl(a).c)).map((colors) => ({ colors, ...(colors[0] ? hsl(colors[0]) : { c: -1, h: 0 }) }))
  .sort((a, b) => Number(b.c > 0.2) - Number(a.c > 0.2) || (a.c > 0.2 ? ((a.h + 20) % 360) - ((b.h + 20) % 360) : b.c - a.c)).map(({ colors }) => colors);
const COLS = 23, RACK = Math.ceil(PAGES / COLS), CW = BOX.width / COLS, CH = BOX.height / RACK;
const lands = (n: number) => 0.12 + Math.floor(n / RACK) * 0.034 + (n % RACK) * 0.05;
const landed = (a: number) => data.kits.filter((_, n) => a >= lands(n) + 0.1).length;
const Swatches: React.FC<{ a: number }> = ({ a }) => (
  <div style={{ position: "absolute", inset: 0, perspective: 1400 }}>
    {RACKED.map((colors, n) => {
      const p = spr(a, lands(n), "snap"), c = Math.floor(n / RACK), r = n % RACK, wave = Math.max(0, 1 - Math.abs(a - 1.75 - c * 0.026 - r * 0.02) / 0.16);
      if (!p) return null;
      return (
        <div key={n} style={{ position: "absolute", left: c * CW + 3, top: r * CH + 3, width: CW - 6, height: CH - 6, borderRadius: 7, overflow: "hidden", display: "flex", flexDirection: "column", transform: `translateY(${-12 * wave}px) rotateY(${(1 - p) * -100}deg) scale(${0.6 + 0.4 * p + wave * 0.07})`, boxShadow: colors.length ? "0 8px 14px -6px rgba(0,0,0,.6), inset 0 0 0 1px rgba(255,255,255,.14)" : "inset 0 0 0 2px rgba(255,255,255,.2)" }}>
          {colors.map((hex, k) => <div key={k} style={{ flex: k ? 1 : 5, background: hex }} />)}
        </div>
      );
    })}
  </div>
);

// 2: the picture of job 0x76c378…, sharper on every half beat, then its hash from the receipt
const STEPS: [file: string, at: number][] = [["job-8", 0.1], ["job-16", 0.5], ["job-32", 0.75], ["job-64", 1], ["job-128", 1.25], ["job", 1.5]];
const Job: React.FC<{ a: number }> = ({ a }) => {
  const p = spr(a, 0.1), n = STEPS.filter(([, s]) => a >= s).length - 1, ok = spr(a, 1.75, "loose");
  if (n < 0) return null;
  return (
    <div style={{ position: "absolute", inset: 0, borderRadius: 26, overflow: "hidden", background: "#171413", boxShadow: "0 40px 70px -30px rgba(0,0,0,.9)", transform: `translateY(${(1 - p) * -500}px)` }}>
      {STEPS.map(([file], i) => <Img key={file} src={staticFile(`ecosystem/${file}.webp`)} style={{ position: "absolute", left: 0, top: 0, width: BOX.width, height: 600, objectFit: i === 5 ? "cover" : "fill", imageRendering: i < 5 ? "pixelated" : "auto", visibility: i === n ? "visible" : "hidden" }} />)}
      <div style={{ position: "absolute", left: 34, right: 30, bottom: 0, height: 100, display: "flex", alignItems: "center", justifyContent: "space-between", fontFamily: MONO, fontSize: 31, letterSpacing: "-0.02em", color: C.cream }}>
        <span>{typed("sha256 b383090f…b2542998", a, 1.45, 1.75)}</span>
        <span style={{ background: C.ember, color: INK, fontWeight: 500, padding: "10px 24px 12px", borderRadius: 999, transform: `scale(${ok})` }}>matches its receipt</span>
      </div>
    </div>
  );
};

// 3: asked in words, made by make_post on the live server, then the same sentence in two other kits
const FLIPS = [1, 1.75, 2.25];
const Made: React.FC<{ a: number }> = ({ a }) => {
  const n = FLIPS.filter((f) => a >= f).length - 1, p = n < 0 ? 0 : spr(a, FLIPS[n], "snap"), ask = spr(a, 0.1, "snap");
  return (
    <div style={{ position: "absolute", inset: 0, perspective: 1800 }}>
      <div style={{ position: "absolute", right: 0, top: 0, width: 846, height: 100, borderRadius: "34px 34px 8px 34px", background: PAPER, color: INK, display: "flex", alignItems: "center", padding: "0 36px", boxSizing: "border-box", fontFamily: DISPLAY, fontWeight: 500, fontSize: 42, letterSpacing: "-0.02em", whiteSpace: "nowrap", transform: `scale(${ask})`, transformOrigin: "100% 100%" }}>
        {typed("Make a post: Testnet opens on Friday", a, 0.2, 0.85)}<Caret a={a} until={1} />
      </div>
      {n >= 0 && <div style={{ position: "absolute", left: 0, top: 122, width: BOX.width, height: 578, borderRadius: 26, overflow: "hidden", boxShadow: "0 40px 70px -30px rgba(0,0,0,.9)", transform: n ? `rotateX(${(1 - p) * 70}deg)` : `scale(${0.25 + 0.75 * p})`, transformOrigin: "86% 0" }} dangerouslySetInnerHTML={{ __html: data.posts[n].replace(/<svg([^>]*?) width="[^"]*" height="[^"]*"/, `<svg$1 width="${BOX.width}" height="578"`) }} />}
    </div>
  );
};

// 4: Lumeo asked about itself; the words are the live answer
const Answer: React.FC<{ a: number }> = ({ a }) => {
  const f = spr(a, 0.1, "snap"), p = spr(a, 1), ok = spr(a, 1.25, "loose");
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 136, borderRadius: 34, background: PAPER, color: INK, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 18px 0 42px", fontFamily: DISPLAY, fontWeight: 500, fontSize: 56, letterSpacing: "-0.02em", transform: `scale(${f})` }}>
        <span>{typed("@lumeotechnology", a, 0.2, 0.75)}<Caret a={a} until={0.85} /></span>
        <span style={{ background: INK, color: C.cream, fontSize: 40, padding: "22px 44px 24px", borderRadius: 24, transform: `scale(${1 - 0.1 * Math.max(0, 1 - Math.abs(a - 0.9) / 0.1)})` }}>Check</span>
      </div>
      {p > 0 && <div style={{ position: "absolute", left: 0, right: 0, top: 168, height: 532, borderRadius: 34, background: "#171413", color: C.cream, padding: "44px 48px", boxSizing: "border-box", boxShadow: "0 40px 70px -30px rgba(0,0,0,.9)", transform: `translateY(${(1 - p) * 260}px)`, opacity: clamp01(p * 3) }}>
        <svg width="112" height="112" viewBox="0 0 112 112" style={{ transform: `scale(${ok}) rotate(${(1 - ok) * -60}deg)` }}><circle cx="56" cy="56" r="56" fill={C.ember} /><path d="M32 58 49 75 81 40" fill="none" stroke={INK} strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="80" strokeDashoffset={80 * (1 - clamp01((a - 1.35) / 0.2))} /></svg>
        <div style={{ fontFamily: DISPLAY, fontWeight: 500, fontSize: 88, lineHeight: 1.04, letterSpacing: "-0.04em", marginTop: 26 }}>This is Lumeo’s<br />own account</div>
        <div style={{ fontFamily: MONO, fontSize: 29, lineHeight: 1.4, letterSpacing: "-0.02em", marginTop: 28, opacity: 0.8 * clamp01((a - 1.6) / 0.15) }}>lumeo.technology links to @lumeotechnology</div>
      </div>}
    </div>
  );
};

// 5: ten days. Holders are in from the first, everyone else from the eighth
const DAYS = 10, EARLY = 7, DAY = BOX.width / DAYS, opens = (d: number) => 0.5 + d * 0.125;
const Days: React.FC<{ a: number }> = ({ a }) => (
  <div style={{ position: "absolute", inset: 0 }}>
    {([["Holders", 0], ["Everyone", EARLY]] as const).map(([who, first], r) => (
      <div key={who} style={{ position: "absolute", left: 0, right: 0, top: r * 360 + 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", color: C.cream, opacity: clamp01((a - 0.1 - r * 0.15) / 0.12), transform: `translateX(${(1 - spr(a, 0.1 + r * 0.15, "snap")) * 160}px)` }}>
          <span style={{ fontFamily: DISPLAY, fontWeight: 500, fontSize: 92, letterSpacing: "-0.04em", lineHeight: 1.1 }}>{who}</span>
          <span style={{ fontFamily: MONO, fontSize: 33, letterSpacing: "-0.02em", opacity: clamp01((a - opens(first)) / 0.1) }}>from day {first + 1}</span>
        </div>
        {Array.from({ length: DAYS }, (_, d) => {
          const on = d >= first ? spr(a, opens(d), "snap") : 0, inn = spr(a, 0.15 + d * 0.02 + r * 0.1, "snap");
          return (
            <div key={d} style={{ position: "absolute", left: d * DAY + 4, top: 122, width: DAY - 8, height: 170, borderRadius: 22, background: "#1D1917", boxShadow: "inset 0 0 0 2px rgba(255,255,255,.12)", transform: `scale(${inn})`, overflow: "hidden" }}>
              <div style={{ position: "absolute", inset: 0, background: r ? C.cream : `#${sunsetAt(d / (DAYS - 1)).getHexString("srgb")}`, transform: `translateY(${(1 - on) * 110}%)` }} />
              <span style={{ position: "absolute", left: 0, right: 0, bottom: 14, textAlign: "center", fontFamily: MONO, fontWeight: 500, fontSize: 34, color: on > 0.5 ? INK : "rgba(246,241,234,.4)" }}>{d + 1}</span>
            </div>
          );
        })}
      </div>
    ))}
  </div>
);

/* ---------- the film ---------- */

const SCENES: [Scene: React.FC<{ a: number }>, world: number][] = [[Swatches, 5], [Job, 8], [Made, 7], [Answer, 3], [Days, 1]];
if (SCENES.length !== ROWS.length || Math.max(...data.kits.map((_, n) => lands(n))) > 1.6) throw new Error("one scene for each bar, and every swatch down before the wave");

/** A world with its calm side at the right, where the words are. */
const Ground: React.FC<{ i: number; t: number }> = ({ i, t }) => <div style={{ position: "absolute", inset: 0, background: C.ink, transform: "scaleX(-1)" }}><Mat i={i} t={t} calm={1190} /></div>;
const Head: React.FC<{ t: number }> = ({ t }) => (
  <World t={t} sway={0}>
    <Fly t={t} at={S.list + 0.02} left kind="snap" to={{ x: -160, y: -374 }} from={{ x: 260 }}><span style={{ display: "flex", gap: 6 }}><Type size={128} color={C.cream}>Ecosystem</Type><Type size={128} sun={ALL}>update</Type></span></Fly>
    <Fly t={t} at={S.list + 1.5} to={{ x: 748, y: 491 }} from={{ y: 60 }}><span style={{ fontFamily: MONO, fontSize: 26, color: "rgba(246,241,234,.72)", whiteSpace: "nowrap" }}>{DATE}</span></Fly>
  </World>
);

const Stage: React.FC<{ t: number }> = ({ t }) => {
  const hits = [1, ...ROWS.map((_, i) => at(i)), S.list], turns = hits.reduce((n, h) => n + spr(t, h - 0.05), 0), hit = [...hits, ...ROWS.map((_, i) => S.list + i * 0.25)].reduce((n, h) => n + knock(t, h, 2.6, 7), 0);
  const far = { x: COIN.x, y: COIN.y };
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <Wedges t={t} at={-1} until={S.parts + WIPE} {...far}>
        <Ground i={0} t={t + 1} />
        <World t={t} sway={0}>{["Ecosystem", "update"].map((w, i) => <div key={w} style={{ position: "absolute", left: -152, top: i * 200 - 214 }}><Type size={212} color={C.cream} sun={i ? ALL : undefined}>{w}</Type></div>)}</World>
      </Wedges>
      {SCENES.map(([Scene, world], i) => <Wedges key={i} t={t} at={at(i)} until={at(i) + LEN + WIPE} {...far}><Ground i={world} t={t - at(i) + 1} /><div style={{ position: "absolute", ...BOX }}><Scene a={t - at(i)} /></div></Wedges>)}
      <Wedges t={t} at={S.list} {...far}><Ground i={0} t={t - S.list + 1} /><Head t={t} /></Wedges>
      <Coin t={t} turns={turns} hit={hit} {...COIN} />
      <Bars t={t} />
    </AbsoluteFill>
  );
};

type Sound = [file: string, at: number, volume: number];
const SFX: Sound[] = [
  ["flip", 1, 0.35], ...ROWS.flatMap((_, i): Sound[] => [["whoosh", at(i) - 0.12, 0.3], ["flip", at(i), 0.45]]),
  ...Array.from({ length: 8 }, (_, i): Sound => ["tick", at(0) + 0.2 + i * 0.125, 0.25]), ...STEPS.slice(1).map(([, s]): Sound => ["click", at(1) + s, 0.4]), ["lock", at(1) + 1.75, 0.4],
  ...Array.from({ length: 6 }, (_, i): Sound => ["key", at(2) + 0.22 + i * 0.105, 0.3]), ...FLIPS.map((f): Sound => ["flip", at(2) + f, 0.4]),
  ...Array.from({ length: 5 }, (_, i): Sound => ["key", at(3) + 0.22 + i * 0.105, 0.3]), ["click", at(3) + 0.9, 0.5], ["lock", at(3) + 1.3, 0.45],
  ...Array.from({ length: DAYS }, (_, d): Sound => ["tick", at(4) + opens(d), 0.3]),
  ["whoosh", S.list - 0.12, 0.35], ...ROWS.map((_, i): Sound => ["click", S.list + 0.1 + i * 0.25, 0.4]), ["whoosh", S.end - 0.3, 0.35], ["boom", S.end, 0.4], ["lock", S.end + 1, 0.35],
];

export const EcosystemFilm: React.FC = () => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      <Audio src={staticFile("audio/lumeo-ecosystem.wav")} volume={0.8} />
      {SFX.map(([file, s, volume], i) => <Sequence key={i} from={Math.round(s * FPS)} layout="none"><Audio src={staticFile(`v2/sfx/${file}.wav`)} volume={volume} /></Sequence>)}
      {t < S.end + WIPE && <Stage t={t} />}
      <Wedges t={t} at={S.end} x={MARK.x} y={MARK.y}><End t={t} a={S.end} ca={CA} /></Wedges>
    </AbsoluteFill>
  );
};

/** The picture: the list with everything at rest. */
export const Ecosystem: React.FC = () => <Stage t={S.end - 0.05} />;
