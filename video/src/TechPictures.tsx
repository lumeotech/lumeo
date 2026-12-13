import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill } from "remotion";
import LayoutSvg from "../../src/components/LayoutSvg";
import { look } from "../../src/lib/brand-alarm.ts";
import { chainVisuals } from "../../src/lib/chain-visuals.ts";
import { SAMPLE_KIT, type Kit } from "../../src/lib/kit.ts";
import { proposeKit, readColors } from "../../src/lib/link-kit.ts";
import { translationProblem } from "../../src/lib/translate.ts";
import { C, DISPLAY, MONO, TEXT } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { Mat } from "./BrandAd";
import { ALL, INK, Type } from "./HolderFilm";

/**
 * Five pictures for the tech updates (brand/x/tech-updates/post.md), one system: a world of Lumeo's material, two lines
 * of words, and the rays of the mark carrying the facts. A bright ray is kept, a dark one is refused. What each picture
 * claims is run through the product's own code below, so a picture that stops being true does not draw.
 */

const X = 96, W = 1728;
const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`tech picture: ${what}`); };
const DARK = "#3B332F", FONT_VARS = { "--font-display": DISPLAY, "--font-text": TEXT, "--font-jetbrains": MONO } as React.CSSProperties;
type Ray = { y: number; w: number; h?: number; color: string; left: React.ReactNode; right?: string; out?: string; size?: number };

const Rays: React.FC<{ rays: Ray[] }> = ({ rays }) => (
  <>
    <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 26px 28px rgba(0,0,0,.55))" }}>
      <ambientLight intensity={2.9} />
      <directionalLight position={[-3, 16, 3]} intensity={1.5} color="#FFFFFF" />
      {rays.map(({ y, w, h = 118, color }) => <mesh key={y} position={[X + w / 2 - 960, 540 - y, 0]} rotation={[0, 0, Math.PI / 2]}><capsuleGeometry args={[h / 2, w - h, 24, 64]} /><meshPhysicalMaterial color={color} metalness={0.1} roughness={0.25} clearcoat={1} clearcoatRoughness={0.12} emissive={color} emissiveIntensity={0.12} /></mesh>)}
    </ThreeCanvas>
    {rays.map(({ y, w, h = 118, color, left, right, out, size = 54 }) => (
      <React.Fragment key={y}>
        <div style={{ position: "absolute", left: X, width: w, top: y - h / 2, height: h, boxSizing: "border-box", padding: "0 48px 5px", display: "flex", alignItems: "center", justifyContent: "space-between", color: color === DARK ? C.cream : INK, whiteSpace: "nowrap" }}>
          <span style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: size, letterSpacing: "-0.02em" }}>{left}</span>
          {right && <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 32, letterSpacing: "-0.02em" }}>{right}</span>}
        </div>
        {out && <span style={{ position: "absolute", left: X + w + 34, top: y - 25, fontFamily: MONO, fontWeight: 500, fontSize: 36, color: C.cream, whiteSpace: "nowrap" }}>{out}</span>}
      </React.Fragment>
    ))}
  </>
);

/** The left side of the world is plain ground, where the words are. */
const Page: React.FC<{ world: number; a: string; b: string; note: string; children: React.ReactNode }> = ({ world, a, b, note, children }) => (
  <AbsoluteFill style={{ background: C.ink }}>
    <Mat i={world} t={1} calm={1280} />
    <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(11,10,10,.2) 30%, rgba(11,10,10,.86) 78%, #0B0A0A)" }} />
    <div style={{ position: "absolute", left: X - 8, top: 58 }}><Type size={140} color={C.cream}>{a}</Type><Type size={140} sun={ALL}>{b}</Type></div>
    {children}
    <div style={{ position: "absolute", left: X, right: X, bottom: 40, display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 27, color: "rgba(246,241,234,.8)" }}><span>{note}</span><span>lumeo.technology</span></div>
  </AbsoluteFill>
);

/* ---------- 1: price colors are not the brand ---------- */

const CSS = ":root{--brand:#FF6B35;--price-up:#22C55E;--price-down:#EF4444;--rk-accent:#3B82F6} body{background:#0B0A0A;color:#F4F1EA} .btn{background:var(--brand)} .up{color:#22C55E} .down{color:#EF4444}";
export const Colors: React.FC = () => {
  const kit = proposeKit(readColors({ themeColors: [], theme: null } as unknown as Parameters<typeof readColors>[0], [CSS], null)).colors;
  must(kit[1] === "#FF6B35" && !["#22C55E", "#EF4444", "#3B82F6"].some((c) => kit.includes(c)), "the price colors were read as the brand");
  return (
    <Page world={8} a="Red and green" b="aren't your brand." note="How Lumeo reads a kit from your site. Example colors.">
      <Rays rays={[
        { y: 478, w: W, color: "#FF6B35", left: "Your buttons", right: "--brand, in your kit" },
        { y: 622, w: 1180, color: "#22C55E", left: "Price up", right: "--price-up", out: "left out" },
        { y: 766, w: 1180, color: "#EF4444", left: "Price down", right: "--price-down", out: "left out" },
        { y: 910, w: 1180, color: "#3B82F6", left: "Wallet popup", right: "--rk-accent", out: "left out" },
      ]} />
    </Page>
  );
};

/* ---------- 2: look-alike names ---------- */

/** The last two look the same as the real name in most fonts, so they are drawn with the Latin letter. */
const NAMES: [string, number, string, string?][] = [["Lum3o", 3, "the digit 3"], ["1umeo", 0, "the digit 1"], ["Lum\u0435o", 3, "a Cyrillic letter", "e"], ["Lume\u03bf", 4, "a Greek letter", "o"]];
export const Names: React.FC = () => {
  must(NAMES.every(([n]) => look(n) === look("Lumeo") && n !== "Lumeo"), "a look-alike reads differently");
  return (
    <Page world={3} a="Four fakes." b="One name." note="How Brand alarm compares names">
      <Rays rays={NAMES.map(([n, at, what, drawn = n[at]], i) => ({ y: 478 + i * 144, w: 1010, color: [C.amber, C.ember, "#F0589F", "#A77BFF"][i], size: 76, out: what, left: <>{n.slice(0, at)}<span style={{ textDecoration: "underline", textDecorationThickness: 8, textUnderlineOffset: 8 }}>{drawn}</span>{n.slice(at + 1)}</>, right: `reads as ${look(n)}` }))} />
    </Page>
  );
};

/* ---------- 3: the address picks the shapes ---------- */

const ADDRESSES = ["1f3a…04", "8c71…01", "5a0e…02", "e7b2…03", "43d9…08"].map((a) => `0x${a.replace("…", "0".repeat(34))}`);
const MARK = `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${Array.from({ length: 12 }, (_, i) => `<rect x="45.5" y="4" width="9" height="30" rx="4.5" fill="#F4F1EA" transform="rotate(${i * 30} 50 50)"/>`).join("")}</svg>`)}`;
const KIT: Kit = { ...SAMPLE_KIT, name: "Lumeo", logo: { ...SAMPLE_KIT.logo, src: MARK, aspect: 1 } };
export const Shapes: React.FC = () => {
  const of = (token: string) => chainVisuals(KIT, { token, name: "Your token", symbol: "TOKEN", site: null, line: "One kit, its own shapes.", market: null });
  const sets = ADDRESSES.map(of), plain = (v: ReturnType<typeof of>) => JSON.stringify(v.map((x) => x.layout.layers));
  must(new Set(sets.map(plain)).size === ADDRESSES.length && plain(of(ADDRESSES[0])) === plain(sets[0]), "the shapes do not follow the address");
  return (
    <Page world={0} a="Your address" b="picks the art." note="Same kit, five example addresses. Drawn by Lumeo's engine.">
      <div style={{ position: "absolute", left: X, top: 398, width: W, display: "grid", gridTemplateColumns: "repeat(5, 290px)", justifyContent: "space-between", ...FONT_VARS }}>
        {sets.map((v, i) => (
          <div key={i}>
            <div style={{ borderRadius: 24, overflow: "hidden", lineHeight: 0, boxShadow: "0 30px 50px -10px rgba(0,0,0,.8)" }}><LayoutSvg layout={v.find((x) => x.label === "Story")!.layout} logoSrc={MARK} bg={{ imageUrl: null, palette: [], seed: 0 }} label="" /></div>
            <p style={{ margin: "16px 0 0 4px", fontFamily: MONO, fontWeight: 500, fontSize: 32, color: C.cream }}>{ADDRESSES[i].slice(0, 6)}…{ADDRESSES[i].slice(-2)}</p>
          </div>
        ))}
      </div>
    </Page>
  );
};

/* ---------- 4: the AI can't change a number ---------- */

const SAID = { headline: "Orbit 2.0 is live", support: "Sync is 40% faster" };
const ANSWERS: [string, boolean, string][] = [["La synchro est 40% plus rapide", true, "kept"], ["La synchro est 45% plus rapide", false, "changed: dropped"], ["La synchro est plus rapide", false, "missing: dropped"]];
export const Figures: React.FC = () => {
  must(ANSWERS.every(([support, ok]) => !translationProblem(SAID, { headline: "Orbit 2.0 est en ligne", support }, 60, "fr") === ok), "an answer was judged differently");
  return (
    <Page world={5} a="The AI can't" b="change a number." note="Example translation, English to French">
      <Rays rays={[{ y: 478, w: 1010, color: C.cream, left: SAID.support, right: "you wrote" }, ...ANSWERS.map(([s, ok, what], i): Ray => ({ y: 622 + i * 144, w: ok ? W : 1180, color: ok ? C.amber : DARK, left: s, ...(ok ? { right: what } : { out: what }) }))]} />
    </Page>
  );
};

/* ---------- 5: pages sent as files ---------- */

const MS: [number, string, string][] = [[107, "Drawn again for each new server", "#8D827A"], [32, "", C.amber], [11, "", C.ember]];
export const Speed: React.FC = () => (
  <Page world={1} a="First visit:" b="107 ms to 11." note="Server processor time for a first visit to a page, measured on our own machine">
    <Rays rays={MS.map(([ms, left, color], i) => ({ y: 500 + i * 168, w: (W * ms) / 107, h: 136, color, size: 48, left, ...(i ? { out: i === 1 ? "32 ms, with the page cache uploaded" : "11 ms, sent as a file" } : { right: "107 ms" }) }))} />
  </Page>
);
