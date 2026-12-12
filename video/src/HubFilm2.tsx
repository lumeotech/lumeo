import React, { useMemo } from "react";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from "remotion";
import LayoutSvg from "../../src/components/LayoutSvg";
import { chainVisuals } from "../../src/lib/chain-visuals.ts";
import { formatById } from "../../src/lib/formats.ts";
import type { Kit } from "../../src/lib/kit.ts";
import { planLayouts } from "../../src/lib/layout.ts";
import { parseAnnouncement } from "../../src/lib/parse.ts";
import { C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { CA } from "./Demo";
import { Coin, HUB_FPS, Label, PixelWipe, SUNSET, SUNSET_STOPS, Tick, type From } from "./HubFilm";
import { P } from "./IdlexBadges";
import { DARK_CARD, Head, SHADOW, WHITE_CARD, grad, pop, up } from "./IdlexCollab";
import { Eyebrow, Ground, LIGHT } from "./StyleStudy";
import data from "../../brand/video/hub-film-v2/projects.json";

/**
 * Robinhood Chain Hub film, the upgrade (12 Dec 2026), made to quote the first one on X. The same styling rules (paper
 * and grid, numbered mono eyebrow, second line in the sunset, dark cards, pixel wipes, the Hub's own music) with the
 * first film's layout turned over: the title and facts across the top, a hairline, and the object large below it,
 * running off the frame.
 * Nothing here is a mock-up. The visuals are the engine's (src/lib/chain-visuals.ts, drawn by LayoutSvg) in kits read
 * from each project's own site, frozen by scripts/hub-projects.mjs into brand/video/hub-film-v2/projects.json. "Before"
 * is what the first version drew for Pons, from the kit it had then. Unclaimed projects keep the amber label on screen.
 * Render: npx remotion render src/index-hub-film-2.tsx RobinhoodChainHubFilm2 ../brand/video/lumeo-robinhood-chain-hub-v2.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
 */

const BEAT = 15, BAR = 60;
const STARTS = [0, 2, 5, 9, 12, 14, 16].map((b) => b * BAR);
export const HUB2_FRAMES = 19 * BAR;
const WIPES: From[] = ["tl", "c", "l", "br", "tl", "c"];
const INK = P.ink, MUTED = "#8E887F", AMBER = "#F5C451";
const FONT_VARS = { "--font-display": DISPLAY, "--font-text": TEXT, "--font-jetbrains": MONO } as React.CSSProperties;

type Project = (typeof data.projects)[number];
export const by = (symbol: string): Project => { const p = data.projects.find((x) => x.symbol === symbol); if (!p) throw new Error(`no ${symbol} in projects.json`); return p; };
const kitOf = (p: Project, colors = p.colors.map((c) => c.hex)): Kit => ({
  version: 1, name: p.name, ticker: p.symbol, logo: p.logo, colors: colors.map((value, i) => ({ role: (["ground", "accent", "text", "extra"] as const)[i], value })),
  type: { display: (p.fonts?.display ?? "display") as Kit["type"]["display"], text: (p.fonts?.text ?? "text") as Kit["type"]["text"] }, rules: { logoClearSpace: 0.5, minTextContrast: 4.5 },
});
export const setOf = (p: Project, colors?: string[]) => chainVisuals(kitOf(p, colors), { token: p.token, name: p.name, symbol: p.symbol, site: p.site, line: p.line, market: p.market, plate: p.plate });
type Piece = ReturnType<typeof setOf>[number];

export const Art: React.FC<{ v: Piece; p: Project; w: number; style?: React.CSSProperties }> = ({ v, p, w, style }) => (
  <div style={{ width: w, borderRadius: Math.min(22, w * 0.022 + 6), overflow: "hidden", lineHeight: 0, boxShadow: "0 40px 80px -34px rgba(40,25,15,.5), 0 0 0 1px rgba(20,18,17,.08)", ...FONT_VARS, ...style }}>
    <LayoutSvg layout={v.layout} logoSrc={p.logo.src} bg={{ imageUrl: null, palette: [], seed: 0 }} label="" />
  </div>
);

/** The page's own arrangement at any width: 16:9 beside 9:16, 1:1 beside 16:9, then the banner. */
const boxes = (w: number, g: number) => {
  const k = w - g, post = k * 0.7596, h1 = (post * 9) / 16, sq = k * 0.36;
  return [[0, 0, post], [post + g, 0, k * 0.2404], [0, h1 + g, sq], [sq + g, h1 + g, k * 0.64], [0, h1 + sq + 2 * g, w]] as [number, number, number][];
};
const Bento: React.FC<{ p: Project; set: Piece[]; w: number; g: number; at: (i: number) => React.CSSProperties }> = ({ p, set, w, g, at }) => (
  <>{boxes(w, g).map(([x, y, pw], i) => (
    <div key={i} style={{ position: "absolute", left: x, top: y, ...at(i) }}>
      <Art v={set[i]} p={p} w={pw} />
    </div>
  ))}</>
);

/* ---------- the fixed frame: title and facts on top, hairline, object below and off the edge ---------- */

export const TOP = 372;
/** `glow` left out: no glow (McpFilm2.tsx). */
export const Frame: React.FC<{ f: number; g: number; n: string; label: string; a: string; b: string; facts: React.ReactNode; note?: string; glow?: number; children: React.ReactNode }> = ({ f, g, n, label, a, b, facts, note, glow, children }) => {
  const kick = g >= 2 * BAR && g < 16 * BAR ? Math.exp(-((g % BEAT) / BEAT) * 5) : 0, o = 0.17 + kick * 0.04;
  return (
    <AbsoluteFill>
      {glow !== undefined && <AbsoluteFill style={{ background: `radial-gradient(42% 52% at ${glow}% 74%, rgba(255,107,53,${o}), rgba(224,52,140,${o * 0.45}) 55%, transparent 75%)` }} />}
      <div style={{ position: "absolute", left: 0, right: 0, top: TOP, bottom: 0, overflow: "hidden" }}>{children}</div>
      <div style={{ position: "absolute", left: 128, top: TOP - 1, width: 1664, height: 1.5, background: "rgba(20,18,17,.18)", transformOrigin: "0 0", transform: `scaleX(${io(f, 0, 18)})` }} />
      <div style={{ position: "absolute", left: 128, top: 72, display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={up(f, 2)}><Eyebrow n={n} label={label} /></div>
        <Head f={f} a={a} b={b} g={SUNSET} at={6} size={94} />
      </div>
      <div style={{ position: "absolute", right: 128, top: 74, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 14, textAlign: "right", ...up(f, BEAT * 2) }}>{facts}</div>
      {note && (
        <span style={{ position: "absolute", right: 128, top: TOP - 78, display: "inline-flex", alignItems: "center", gap: 10, padding: "9px 17px", borderRadius: 999, background: "#2A2210", boxShadow: "inset 0 0 0 1.5px rgba(245,196,81,.45)", fontFamily: TEXT, fontWeight: 600, fontSize: 21, color: AMBER, opacity: io(f, 6, 18) }}>
          <span style={{ width: 8, height: 8, borderRadius: 99, background: AMBER }} />{note}
        </span>
      )}
    </AbsoluteFill>
  );
};
type S = { f: number; g: number };
const UNCLAIMED = "Unclaimed · made by Lumeo, not by the team";
const UNCLAIMED_ALL = "Unclaimed · made by Lumeo, not by these teams";

/* ---------- 00 open: the wall ---------- */

const WALL = ["HARMONIC", "PONS", "GAGE", "OFFROUTER", "SPORTS", "PLAYR"];
const Open: React.FC<S> = ({ f, g }) => {
  const cols = useMemo(() => WALL.map((s) => ({ p: by(s), set: setOf(by(s)) })), []);
  const w = 620, t = io(f, 0, 50);
  return (
    <Frame f={f} g={g} glow={50} n="00" label="ROBINHOOD CHAIN HUB · V2" a="The Hub," b="upgraded." note={UNCLAIMED_ALL} facts={<><Label color={INK}>Better kits, better visuals</Label><Label>12 Dec 2026</Label></>}>
      <div style={{ position: "absolute", inset: 0, perspective: 1900 }}>
        <div style={{ position: "absolute", left: 960 - (w * 3 + 60) * 0.5 - 330, top: -60, width: 4 * w, height: 1400, transformStyle: "preserve-3d", transform: `translateZ(${(1 - t) * -700}px) rotateX(${34 + (1 - t) * 16}deg) rotateZ(-9deg)`, opacity: io(f, 0, 16) }}>
          {[0, 1, 2, 3].map((c) => (
            <div key={c} style={{ position: "absolute", left: c * (w + 30), top: -260 - (c % 2 ? 1 : -1) * (f * 1.5) - (c % 2 ? -60 : 60) }}>
              {[0, 1].map((r) => {
                const { p, set } = cols[(c + r * 4) % cols.length];
                return <div key={r} style={{ position: "absolute", top: r * (w * 1.112 + 66), width: w, height: w * 1.112 + 36 }}><Bento p={p} set={set} w={w} g={18} at={() => ({})} /></div>;
              })}
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
};

/* ---------- 01 before and after ---------- */

/** The kit version 1 read for Pons: the dark theme's bar as ground, and the price-down orange as a second accent. */
const V1 = ["#0B0B0B", "#00C805", "#F5F5F7", "#FF5000"];
const Before: React.FC<{ format: "post-16x9" | "square"; seed: number; w: number }> = ({ format, seed, w }) => {
  const p = by("PONS"), layout = useMemo(() => { const ls = planLayouts(kitOf(p, V1), formatById(format)!, parseAnnouncement("Pons on Robinhood Chain"), seed, {}); return ls.find((l) => l.pass) ?? ls[0]; }, [format, seed, p]);
  return <div style={{ width: w, borderRadius: 18, overflow: "hidden", lineHeight: 0, boxShadow: "0 30px 60px -30px rgba(40,25,15,.5)", ...FONT_VARS }}><LayoutSvg layout={layout} logoSrc={p.logo.src} bg={{ imageUrl: null, palette: V1, seed }} label="" /></div>;
};

const Tag: React.FC<{ children: React.ReactNode; hot?: boolean }> = ({ children, hot }) => (
  <span style={{ display: "inline-block", fontFamily: MONO, fontWeight: 600, fontSize: 24, letterSpacing: "0.12em", color: hot ? "#FFF" : INK, background: hot ? SUNSET : "#FFF", padding: "10px 18px", borderRadius: 999, boxShadow: hot ? "none" : `inset 0 0 0 1.5px ${P.hair}` }}>{children}</span>
);

const Compare: React.FC<S> = ({ f, g }) => {
  const p = by("PONS"), set = useMemo(() => setOf(p), [p]), go = pop(f, BEAT * 4, 18), w = 1010;
  return (
    <Frame f={f} g={g} glow={66} n="01" label="SAME PROJECT, SAME SITE" a="It used to draw two posts." b="Now it draws the whole set." note={UNCLAIMED} facts={<Label color={INK}>Pons · ponsfamily.com</Label>}>
      <div style={{ position: "absolute", left: 128, top: 44 + go * 110, width: 1300, transformOrigin: "0 0", transform: `translateX(${(1 - go) * 310}px) scale(${0.43 + (1 - go) * 0.46})` }}>
        <div style={{ ...up(f, 4, 30), marginBottom: 24, transformOrigin: "0 0" }}><span style={{ display: "inline-block", transformOrigin: "0 0", transform: `scale(${1 + go * 0.9})`, marginBottom: go * 46 }}><Tag>BEFORE</Tag></span></div>
        <div style={{ display: "flex", gap: 24, ...up(f, 6, 50) }}><Before format="post-16x9" seed={3} w={816} /><Before format="square" seed={5} w={459} /></div>
      </div>
      <div style={{ position: "absolute", left: 1792 - w, top: 44 - io(f, BEAT * 7, BEAT * 12) * 500 }}>
        <div style={{ ...up(f, BEAT * 5, 30), marginBottom: 24 }}><Tag hot>NOW</Tag></div>
        <div style={{ position: "relative" }}>
          <Bento p={p} set={set} w={w} g={22} at={(i) => { const t = pop(f, BEAT * 5 + i * 7, 15); return { opacity: Math.min(1, t * 1.6), transform: `translateY(${(1 - t) * 120}px) scale(${0.9 + t * 0.1})` }; }} />
        </div>
      </div>
    </Frame>
  );
};

/* ---------- 02 the reader: what counts as the brand ---------- */

const FOUND: { hex: string; from: string; as: string; ok: boolean }[] = [
  { hex: "#F5F5F7", from: "theme-color, light", as: "Background", ok: true },
  { hex: "#00C805", from: "--p-accent", as: "Accent", ok: true },
  { hex: "#0C1500", from: "--p-ink", as: "Text", ok: true },
  { hex: "#FF5000", from: "--app-down", as: "A price going down", ok: false },
  { hex: "#0B0B0B", from: "theme-color, dark", as: "The other theme", ok: false },
];
const Reader: React.FC<S> = ({ f, g }) => {
  const p = by("PONS"), was = useMemo(() => setOf(p, V1)[0], [p]), now = useMemo(() => setOf(p)[0], [p]), sweep = io(f, BEAT * 8, BEAT * 10 + 6), w = 960, h = (w * 9) / 16;
  return (
    <Frame f={f} g={g} glow={70} n="02" label="THE KIT READER" a="It reads the brand," b="not the price colors." note={UNCLAIMED} facts={<><Label color={INK}>Pons · ponsfamily.com</Label><Label>Every color names its source</Label></>}>
      <div style={{ position: "absolute", left: 128, top: 52, width: 640, display: "flex", flexDirection: "column", gap: 14 }}>
        {FOUND.map((c, i) => {
          const t = pop(f, BEAT + i * 8, 16), out = c.ok ? 0 : io(f, BEAT * 6 + (i - 3) * 10, BEAT * 6 + 14 + (i - 3) * 10), on = c.ok ? io(f, BEAT * 4 + i * 8, BEAT * 4 + 10 + i * 8) : 0;
          return (
            <div key={c.hex} style={{ ...DARK_CARD, borderRadius: 20, padding: "15px 22px 15px 16px", display: "flex", alignItems: "center", gap: 20, opacity: Math.min(1, t * 1.5) * (1 - out * 0.55), transform: `translateX(${(1 - t) * -80 + out * 34}px)` }}>
              <span style={{ width: 74, height: 74, borderRadius: 14, background: c.hex, boxShadow: "inset 0 0 0 1.5px rgba(255,255,255,.16)", flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 30, color: C.cream, position: "relative", display: "inline-block" }}>{c.as}<span style={{ position: "absolute", left: 0, top: "54%", height: 3, width: `${out * 100}%`, background: C.ember }} /></div>
                <div style={{ marginTop: 3, fontFamily: MONO, fontSize: 21, color: "#B3AEA6" }}>{c.hex} <span style={{ color: AMBER }}>{c.from}</span></div>
              </div>
              {c.ok ? <Tick on={on} /> : <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 19, letterSpacing: "0.08em", color: C.ember, opacity: out }}>LEFT OUT</span>}
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: 832, top: 66, width: w, height: h, ...up(f, BEAT, 60) }}>
        <Art v={was} p={p} w={w} />
        <div style={{ position: "absolute", inset: 0, clipPath: `inset(0 ${(1 - sweep) * 100}% 0 0 round 22px)` }}><Art v={now} p={p} w={w} style={{ boxShadow: "none" }} /></div>
        <div style={{ position: "absolute", top: -14, bottom: -14, left: sweep * w - 3, width: 6, borderRadius: 6, background: SUNSET, opacity: sweep > 0.01 && sweep < 0.99 ? 1 : 0 }} />
      </div>
      <div style={{ position: "absolute", left: 832, top: 66 + h + 22, ...up(f, BEAT * 2, 20) }}><Label color={INK}>{sweep < 0.5 ? "Drawn from the old kit" : "Drawn from the new kit"}</Label></div>
    </Frame>
  );
};

/* ---------- 03 the set, close up ---------- */

const TheSet: React.FC<S> = ({ f, g }) => {
  const p = by("HARMONIC"), set = useMemo(() => setOf(p), [p]), b = boxes(1664, 28);
  // The camera rests on each row for a bar.
  const y = io(f, BAR - 10, BAR + 14) * b[2][1] + io(f, 2 * BAR - 10, 2 * BAR + 14) * (b[4][1] - b[2][1] - 60);
  return (
    <Frame f={f} g={g} glow={50} n="03" label="ONE KIT IN" a="Post, story, square," b="market card, banner." note={UNCLAIMED} facts={<><Label color={INK}>{p.name} · {p.site}</Label><Label>Figures: DEX Screener, {new Date(p.market.checkedAt).toUTCString().slice(5, 16)}</Label></>}>
      <div style={{ position: "absolute", left: 128, top: 44 - y, transformOrigin: `50% ${y + 300}px`, transform: `scale(${1 + Math.sin(f / 60) * 0.006})` }}>
        <Bento p={p} set={set} w={1664} g={28} at={(i) => { const t = pop(f, [2, 8, BAR - 8, BAR - 2, 2 * BAR - 8][i], 16); return { opacity: Math.min(1, t * 1.6), transform: `translateY(${(1 - t) * 90}px)` }; }} />
      </div>
    </Frame>
  );
};

/* ---------- 04 each project its own ---------- */

const SIX = ["GAGE", "OFFROUTER", "SPORTS", "PLAYR", "HEY", "PONS"];
const Each: React.FC<S> = ({ f, g }) => {
  const all = useMemo(() => SIX.map((s) => ({ p: by(s), v: setOf(by(s))[0] })), []);
  const w = 536, gap = 28;
  return (
    <Frame f={f} g={g} glow={50} n="04" label="SHAPES FROM THE TOKEN'S ADDRESS" a="Every kit" b="gets its own look." note={UNCLAIMED_ALL} facts={<><Label color={INK}>{data.listed} projects in the directory</Label><Label>Production, 12 Dec 2026</Label></>}>
      <div style={{ position: "absolute", left: 128, top: 44, perspective: 1800 }}>
        {all.map(({ p, v }, i) => {
          const t = pop(f, 2 + i * 6, 14);
          return <div key={p.symbol} style={{ position: "absolute", left: (i % 3) * (w + gap), top: Math.floor(i / 3) * ((w * 9) / 16 + gap), opacity: Math.min(1, t * 1.6), transform: `rotateY(${(1 - t) * -70}deg) translateZ(${(1 - t) * -200}px)` }}><Art v={v} p={p} w={w} /></div>;
        })}
      </div>
    </Frame>
  );
};

/* ---------- 05 claim ---------- */

const PROOFS = [["Website", "a DNS record or a meta tag"], ["X post", "from the listed account"], ["Wallet", "signed by the launch wallet"]];
const Claim: React.FC<S> = ({ f, g }) => (
  <Frame f={f} g={g} glow={50} n="05" label="CLAIM THIS BRAND" a="Your project?" b="Claim it with one proof." facts={<><Label color={INK}>Then the kit is yours to lock</Label><Label>And the label comes off</Label></>}>
    <div style={{ position: "absolute", left: 128, right: 128, top: 70, display: "flex", gap: 26, perspective: 1800 }}>
      {PROOFS.map(([name, how], i) => {
        const t = pop(f, BEAT + i * 10, 15);
        return (
          <div key={name} style={{ flex: 1, height: 420, ...(i === 1 ? WHITE_CARD : DARK_CARD), padding: "38px 40px", display: "flex", flexDirection: "column", justifyContent: "space-between", opacity: Math.min(1, t * 1.5), transform: `translateY(${(1 - t) * 90}px) rotateX(${(1 - t) * 24}deg)` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><Label color={i === 1 ? MUTED : "#B3AEA6"}>Proof {i + 1}</Label><Tick on={io(f, BEAT * 4 + i * 8, BEAT * 4 + 10 + i * 8)} /></div>
            <div>
              <div style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: 92, letterSpacing: "-0.045em", lineHeight: 1, color: i === 1 ? INK : C.cream }}>{name}</div>
              <div style={{ marginTop: 18, fontFamily: TEXT, fontSize: 32, color: i === 1 ? "#6F6A63" : "#CFCAC2" }}>{how}</div>
            </div>
          </div>
        );
      })}
    </div>
  </Frame>
);

/* ---------- 06 end ---------- */

const End: React.FC<S> = ({ f, g }) => {
  const c = pop(f, 4, 15);
  return (
    <Frame f={f} g={g} glow={50} n="06" label="ROBINHOOD CHAIN HUB · V2" a="Find your project." b="See its new set." facts={
      <span style={{ display: "inline-flex", alignItems: "center", gap: 14, padding: "8px 20px 8px 8px", borderRadius: 999, background: "#FFFFFF", boxShadow: `inset 0 0 0 1.5px ${P.hair}, 0 20px 40px -22px rgba(70,45,25,.35)` }}>
        <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 18, letterSpacing: "0.14em", color: C.cream, background: SUNSET, padding: "7px 14px", borderRadius: 999 }}>$LUMEO CA</span>
        <span style={{ fontFamily: MONO, fontSize: 19, color: INK }}>{CA}</span>
      </span>}>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 48, paddingBottom: 30 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 36 }}>
          <div style={{ opacity: Math.min(1, c * 2) }}><Coin kind="lumeo" size={168} turn={(1 - c) * -200 + Math.sin(f / 36) * 12} /></div>
          <span style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: 160, letterSpacing: "-0.05em", lineHeight: 1.1, color: INK, ...up(f, 10, 50) }}>lumeo<span style={{ color: MUTED }}> / </span><span style={{ ...grad(SUNSET), paddingRight: "0.05em" }}>hub</span></span>
        </div>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 44, color: C.cream, background: INK, padding: "24px 42px", borderRadius: 20, boxShadow: SHADOW, ...up(f, BEAT * 2, 30) }}>lumeo.technology/hub/robinhood</span>
      </div>
    </Frame>
  );
};

export const RobinhoodChainHubFilm2: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Ground />
      {[Open, Compare, Reader, TheSet, Each, Claim, End].map((Scene, i) => {
        const start = STARTS[i], end = STARTS[i + 1] ?? HUB2_FRAMES;
        return f >= start && f < end ? <AbsoluteFill key={i}><Scene f={f - start} g={f} /></AbsoluteFill> : null;
      })}
      {STARTS.slice(1).map((at, i) => <PixelWipe key={at} f={f} at={at} stops={SUNSET_STOPS} from={WIPES[i]} />)}
      <AbsoluteFill style={{ background: P.paper, opacity: io(f, HUB2_FRAMES - 20, HUB2_FRAMES - 4) }} />
      <Audio src={staticFile("audio/robinhood-chain-hub.wav")} />
    </AbsoluteFill>
  );
};

export { HUB_FPS };
