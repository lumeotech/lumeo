import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import LayoutSvg from "../../src/components/LayoutSvg";
import { look } from "../../src/lib/brand-alarm.ts";
import { chainVisuals } from "../../src/lib/chain-visuals.ts";
import { SAMPLE_KIT, type Kit } from "../../src/lib/kit.ts";
import { proposeKit, readColors } from "../../src/lib/link-kit.ts";
import { C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { Mat } from "./BrandAd";
import { CA } from "./Demo";
import { ALL, INK, Type } from "./HolderFilm";
import { PixelWipe, SUNSET, SUNSET_STOPS } from "./HubFilm";
import { pop, up } from "./IdlexCollab";
import { Coin3D, Env, R } from "./Logo3D";

/**
 * Five tech updates (brand/x/tech-updates/post.md), each a picture and a 12 s video from the same scene: a world of
 * Lumeo's material, two lines of words, and the rays of the mark carrying the facts. A bright ray is kept, a short one is
 * refused. The claims of Colors, Names and Shapes run through the product's own code below, so they stop drawing when
 * they stop being true; Link is covered by tests/chain-hub.test.ts and Speed is a measurement (commit 87b84f8).
 * Scenes take `f`, thirtieths of a second; the picture is the scene at HOLD.
 */

const X = 96, W = 1728;
const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`tech picture: ${what}`); };
type S = { f: number };
const DARK = "#3B332F", FONT_VARS = { "--font-display": DISPLAY, "--font-text": TEXT, "--font-jetbrains": MONO } as React.CSSProperties;
/** A ray enters at `at` as wide as the frame, and at `cut` takes its own width `w` and its verdict. */
type Ray = { y: number; w: number; h?: number; at: number; cut: number; from?: number; color: string; left: React.ReactNode; right?: string; out?: string; size?: number };

const Rays: React.FC<{ f: number; rays: Ray[] }> = ({ f, rays }) => {
  const wide = ({ w, h = 118, at, cut, from = W }: Ray) => Math.max(h, h + (from - h) * pop(f, at, 17) + (w - from) * pop(f, cut, 15));
  return (
    <>
      <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 26px 28px rgba(0,0,0,.55))" }}>
        <ambientLight intensity={2.9} />
        <directionalLight position={[-3, 16, 3]} intensity={1.5} color="#FFFFFF" />
        {rays.filter((r) => f > r.at).map((r) => { const { y, h = 118, color } = r, w = wide(r); return <mesh key={y} position={[X + w / 2 - 960, 540 - y, 0]} rotation={[0, 0, Math.PI / 2]}><capsuleGeometry args={[h / 2, Math.max(0.1, w - h), 24, 64]} /><meshPhysicalMaterial color={color} metalness={0.1} roughness={0.25} clearcoat={1} clearcoatRoughness={0.12} emissive={color} emissiveIntensity={0.12} /></mesh>; })}
      </ThreeCanvas>
      {rays.map((r) => {
        const { y, h = 118, at, cut, color, left, right, out, size = 54 } = r, w = wide(r);
        return (
          <React.Fragment key={y}>
            <div style={{ position: "absolute", left: X, width: w, top: y - h / 2, height: h, boxSizing: "border-box", padding: "0 48px 5px", display: "flex", alignItems: "center", justifyContent: "space-between", overflow: "hidden", color: color === DARK ? C.cream : INK, whiteSpace: "nowrap", opacity: io(f, at + 4, at + 12) }}>
              <span style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: size, letterSpacing: "-0.02em", lineHeight: 1.4 }}>{left}</span>
              {right && <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 32, letterSpacing: "-0.02em" }}>{right}</span>}
            </div>
            {out && <span style={{ position: "absolute", left: X + w + 34, top: y - 25, fontFamily: MONO, fontWeight: 500, fontSize: 36, color: C.cream, whiteSpace: "nowrap", opacity: io(f, cut + 5, cut + 14) }}>{out}</span>}
          </React.Fragment>
        );
      })}
    </>
  );
};

/** The left side of the world is plain ground, where the words are. */
const Page: React.FC<{ f: number; world: number; a: string; b: string; note: string; children: React.ReactNode }> = ({ f, world, a, b, note, children }) => (
  <AbsoluteFill style={{ background: C.ink }}>
    <Mat i={world} t={f / 30} calm={1280} />
    <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(11,10,10,.2) 30%, rgba(11,10,10,.86) 78%, #0B0A0A)" }} />
    <div style={{ position: "absolute", left: X - 8, top: 58 }}><div style={up(f, -22, 60)}><Type size={140} color={C.cream}>{a}</Type></div><div style={up(f, -14, 60)}><Type size={140} sun={ALL}>{b}</Type></div></div>
    {children}
    <div style={{ position: "absolute", left: X, right: X, bottom: 40, display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 27, color: "rgba(246,241,234,.8)" }}><span>{note}</span><span>lumeo.technology</span></div>
  </AbsoluteFill>
);

/* ---------- 1: price colors are not the brand ---------- */

const CSS = ":root{--brand:#FF6B35;--price-up:#22C55E;--price-down:#EF4444;--rk-accent:#3B82F6} body{background:#0B0A0A;color:#F4F1EA} .btn{background:var(--brand)} .up{color:#22C55E} .down{color:#EF4444}";
export const Colors: React.FC<S> = ({ f }) => {
  const kit = proposeKit(readColors({ themeColors: [], theme: null } as unknown as Parameters<typeof readColors>[0], [CSS], null)).colors;
  must(kit[1] === "#FF6B35" && !["#22C55E", "#EF4444", "#3B82F6"].some((c) => kit.includes(c)), "the price colors were read as the brand");
  return (
    <Page f={f} world={8} a="Red and green" b="aren't your brand." note="How Lumeo reads a kit from your site. Example colors.">
      <Rays f={f} rays={[
        { y: 478, w: W, at: 24, cut: 110, color: "#FF6B35", left: "Your buttons", right: "--brand, in your kit" },
        { y: 622, w: 1180, at: 30, cut: 122, color: "#22C55E", left: "Price up", right: "--price-up", out: "left out" },
        { y: 766, w: 1180, at: 36, cut: 140, color: "#EF4444", left: "Price down", right: "--price-down", out: "left out" },
        { y: 910, w: 1180, at: 42, cut: 158, color: "#3B82F6", left: "Wallet popup", right: "--rk-accent", out: "left out" },
      ]} />
    </Page>
  );
};

/* ---------- 2: look-alike names ---------- */

/** The last two look the same as the real name in most fonts, so they are drawn with the Latin letter. */
const NAMES: [string, number, string, string?][] = [["Lum3o", 3, "the digit 3"], ["1umeo", 0, "the digit 1"], ["Lum\u0435o", 3, "a Cyrillic letter", "e"], ["Lume\u03bf", 4, "a Greek letter", "o"]];
export const Names: React.FC<S> = ({ f }) => {
  must(NAMES.every(([n]) => look(n) === look("Lumeo") && n !== "Lumeo"), "a look-alike reads differently");
  return (
    <Page f={f} world={3} a="Four fakes." b="One name." note="How Brand alarm compares names">
      <Rays f={f} rays={NAMES.map(([n, at, what, drawn = n[at]], i) => {
        // Each name is typed right, then one letter turns over into the other alphabet.
        const cut = 78 + i * 30, turn = io(f, cut - 5, cut + 5), letter = turn < 0.5 ? "Lumeo"[at] : drawn;
        return { y: 478 + i * 144, w: 1010, from: 1010, at: 24 + i * 6, cut, color: [C.amber, C.ember, "#F0589F", "#A77BFF"][i], size: 76, out: what, right: f > cut + 8 ? `reads as ${look(n)}` : "", left: <>{n.slice(0, at)}<span style={{ display: "inline-block", transform: `scaleY(${Math.abs(1 - 2 * turn)})`, textDecoration: turn < 0.5 ? "none" : "underline", textDecorationThickness: 8, textUnderlineOffset: 8 }}>{letter}</span>{n.slice(at + 1)}</> };
      })} />
    </Page>
  );
};

/* ---------- 3: the address picks the shapes ---------- */

const ADDRESSES = ["1f3a…04", "8c71…01", "5a0e…02", "e7b2…03", "43d9…08"].map((a) => `0x${a.replace("…", "0".repeat(34))}`);
const MARK = `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${Array.from({ length: 12 }, (_, i) => `<rect x="45.5" y="4" width="9" height="30" rx="4.5" fill="#F4F1EA" transform="rotate(${i * 30} 50 50)"/>`).join("")}</svg>`)}`;
const KIT: Kit = { ...SAMPLE_KIT, name: "Lumeo", logo: { ...SAMPLE_KIT.logo, src: MARK, aspect: 1 } };
export const Shapes: React.FC<S> = ({ f }) => {
  const of = (token: string) => chainVisuals(KIT, { token, name: "Your token", symbol: "TOKEN", site: null, line: "One kit, its own shapes.", market: null });
  const sets = ADDRESSES.map(of), plain = (v: ReturnType<typeof of>) => JSON.stringify(v.map((x) => x.layout.layers));
  must(new Set(sets.map(plain)).size === ADDRESSES.length && plain(of(ADDRESSES[0])) === plain(sets[0]), "the shapes do not follow the address");
  return (
    <Page f={f} world={0} a="Your address" b="picks the art." note="Same kit, five example addresses. Drawn by Lumeo's engine.">
      <div style={{ position: "absolute", left: X, top: 398, width: W, display: "grid", gridTemplateColumns: "repeat(5, 290px)", justifyContent: "space-between", ...FONT_VARS }}>
        {sets.map((_, i) => {
          // The address runs through the others before it stops; the art on screen is always that address's own.
          const at = 22 + i * 8, stop = 74 + i * 26, k = (i + Math.ceil(Math.max(0, stop - f) / 6)) % 5;
          return (
            <div key={i} style={up(f, at, 90)}>
              <div style={{ borderRadius: 24, overflow: "hidden", lineHeight: 0, boxShadow: "0 30px 50px -10px rgba(0,0,0,.8)", transform: `scale(${1 + 0.05 * io(f, stop - 2, stop + 2) * (1 - io(f, stop + 2, stop + 14))})` }}><LayoutSvg layout={sets[k].find((x) => x.label === "Story")!.layout} logoSrc={MARK} bg={{ imageUrl: null, palette: [], seed: 0 }} label="" /></div>
              <p style={{ margin: "16px 0 0 4px", fontFamily: MONO, fontWeight: 500, fontSize: 32, color: f < stop ? "rgba(246,241,234,.6)" : C.cream }}>{ADDRESSES[k].slice(0, 6)}…{ADDRESSES[k].slice(-2)}</p>
            </div>
          );
        })}
      </div>
    </Page>
  );
};

/* ---------- 4: the link that connects Telegram ---------- */

const TRIES = ["Changed to another page", "Opened an hour later", "Alarm already on"];
export const Link: React.FC<S> = ({ f }) => (
  <Page f={f} world={5} a="Leaked link?" b="Alarm stays put." note="How Brand alarm checks a link that connects Telegram">
    <Rays f={f} rays={[{ y: 478, w: W, at: 24, cut: 110, color: C.amber, left: "Your page, within the hour", right: "connects your group" }, ...TRIES.map((left, i): Ray => ({ y: 622 + i * 144, w: 1180, at: 30 + i * 6, cut: 122 + i * 18, color: DARK, left, out: "refused" }))]} />
  </Page>
);

/* ---------- 5: pages sent as files ---------- */

const MS: [number, string, string][] = [[107, "Drawn again for each new server", "#8D827A"], [32, "", C.amber], [11, "", C.ember]];
const RACE = 40, LAST = 180;
export const Speed: React.FC<S> = ({ f }) => {
  const now = Math.min(107, Math.max(0, ((f - RACE) / (LAST - RACE)) * 107));
  return (
    <Page f={f} world={1} a="First visit:" b="107 ms to 11." note="Server processor time for a first visit to a page, measured on our own machine">
      <Rays f={f} rays={MS.map(([ms, left, color], i): Ray => {
        // All three start together and grow at one speed, so the longest is also the last to finish.
        const t = Math.min(ms, now), w = (W * t) / 107, done = t === ms;
        return { y: 500 + i * 168, w, from: w, at: 18 + i * 4, cut: 24, h: 136, color, size: 48, left: f > 120 ? left : "", ...(i ? { out: `${Math.round(t)} ms${done ? ["", ", with the page cache uploaded", ", sent as a file"][i] : ""}` } : f > 90 ? { right: `${Math.round(t)} ms` } : {}) };
      })} />
    </Page>
  );
};

/* ---------- the pictures and the videos ---------- */

export const SCENES = { Colors, Names, Shapes, Link, Speed };
export type Scene = keyof typeof SCENES;
/** The scene at rest, for the picture; the end card's cut; the whole, in thirtieths. */
const HOLD = 250, CARD = 270;
export const TECH_FRAMES = 360 * 2;
export const Still1: React.FC<{ scene: Scene }> = ({ scene }) => { const Scene = SCENES[scene]; return <Scene f={HOLD} />; };

export const Card: React.FC<{ f: number; world: number }> = ({ f, world }) => {
  const c = pop(f, 2, 14);
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <div style={{ position: "absolute", inset: 0, transform: "scaleX(-1)" }}><Mat i={world} t={9 + f / 30} calm={1190} /></div>
      <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 46px 44px rgba(0,0,0,.6))" }}>
        <Env /><ambientLight intensity={0.25} /><directionalLight position={[-5, 7, 9]} intensity={1.5} color="#FFFFFF" />
        <group position={[400 - 960, 0, 0]} scale={(330 / R) * (0.6 + 0.4 * c)} rotation={[0.12, -0.42 - (1 - c) * 3.2 + f / 260, 0]}><Coin3D /></group>
      </ThreeCanvas>
      <div style={{ position: "absolute", left: 812, top: 286 }}>
        <div style={up(f, 4, 60)}><Type size={150} color={C.cream}>One brand,</Type></div>
        <div style={up(f, 12, 60)}><Type size={150} sun={ALL}>every visual.</Type></div>
        <div style={{ margin: "42px 0 34px 12px", fontFamily: MONO, fontWeight: 500, fontSize: 44, color: C.cream, ...up(f, 20, 30) }}>lumeo.technology</div>
        <span style={{ marginLeft: 8, display: "inline-flex", alignItems: "center", gap: 16, padding: "10px 26px 10px 10px", borderRadius: 999, background: "#FFFFFF", ...up(f, 28, 24) }}>
          <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 22, letterSpacing: "0.12em", color: INK, background: SUNSET, padding: "8px 16px", borderRadius: 999 }}>$LUMEO CA</span>
          <span style={{ fontFamily: MONO, fontSize: 25, color: INK }}>{CA}</span>
        </span>
      </div>
    </AbsoluteFill>
  );
};

type Sound = [file: string, at: number, volume: number];
const REFUSED: Sound[] = [["flip", 24, 0.3], ["lock", 110, 0.4], ["deny", 122, 0.3], ["deny", 140, 0.3], ["deny", 158, 0.3]];
const CUES: Record<Scene, { world: number; sound: Sound[] }> = {
  Colors: { world: 8, sound: REFUSED },
  Names: { world: 3, sound: [["flip", 24, 0.3], ...[78, 108, 138, 168].map((t): Sound => ["click", t, 0.5])] },
  Shapes: { world: 0, sound: [["scan", 24, 0.25], ...[74, 100, 126, 152, 178].map((t): Sound => ["lock", t, 0.35])] },
  Link: { world: 5, sound: REFUSED },
  Speed: { world: 1, sound: [["click", RACE + 14, 0.5], ["click", RACE + 42, 0.5], ["boom", LAST, 0.35]] },
};

/** 26 s into the track, so its drums thin out halfway and its last chord falls inside the end card. */
export const TechVideo: React.FC<{ scene: Scene }> = ({ scene }) => {
  const f = useCurrentFrame() / 2, Scene = SCENES[scene], { world, sound } = CUES[scene];
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      {f < CARD ? <Scene f={f} /> : <Card f={f - CARD} world={world} />}
      <PixelWipe f={f} at={CARD} stops={SUNSET_STOPS} from="l" />
      <Audio src={staticFile("audio/lumeo-alarm-demo.wav")} trimBefore={26 * 60} volume={0.85} />
      {[...sound, ["whoosh", CARD - 14, 0.3] as Sound].map(([file, at, volume], i) => <Sequence key={i} from={at * 2} layout="none"><Audio src={staticFile(`v2/sfx/${file}.wav`)} volume={volume} /></Sequence>)}
    </AbsoluteFill>
  );
};
