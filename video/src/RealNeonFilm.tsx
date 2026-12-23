import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { CoinShadow, Ground, lift, Push, Layer, pop, Sheen, TopLight } from "./Finish";
import { Coin3D, Env, R } from "./Logo3D";

/**
 * Film 35, /neon, from the live site: lumeo.technology/neon recorded with a made-up kit (Halvo: an H whose crossbar
 * climbs, coral and teal), and the page's own exports (the PNG for each wall and the 6 s MP4 loop). 25 s at 30 fps.
 * Its look is "reeded glass after hours": a near-black wall of fluted glass, each flute catching a crisp hairline of the
 * sign's coral and teal; the recording sits in a glossy window with a two-colour edge light, a top light, a sheen and
 * layered shadows; slow push with parallax, springs; every cut is a power cut to black and the next shot strikes on
 * like a tube. The glossy coin is the only 3D. No CA, prices or charts.
 */
export const NEON_FRAMES = 750;
export const CUTS = [0, 100, 370, 545, 640];
const CORAL = "#FF6A4A", TEAL = "#3FE0D0", CREAM = "#F4F1EA", MUTED = "rgba(244,241,234,.6)", TINT = "rgba(0,0,0,.6)";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const lin = (f: number, a: number, b: number) => Math.min(1, Math.max(0, (f - a) / (b - a)));
const after = (f: number, at: number, k = 170, d = 13) => (f < at ? 0 : pop(f, at, 30, k, d));
export const HEAD: [string, string] = ["Your logo is a flat file.", "It could be a sign that glows."];
// the maker recording: from 2.6 s at 1.6x; the walls switch at 7.6, 10.6, 13.7 and 16.7 s of the clip
const MAKE_FROM = 2.6, RATE = 1.6;
const clipAt = (t: number) => Math.round(((t - MAKE_FROM) / RATE) * 30);
export const WALLS = [["Brick", 0], ["Concrete", clipAt(7.6)], ["Tile", clipAt(10.6)], ["Dark glass", clipAt(13.7)], ["Brick", clipAt(16.7)]] as const;

const CAMERA = { fov: (2 * Math.atan(540 / 2600) * 180) / Math.PI, position: [0, 0, 2600] as [number, number, number], near: 10, far: 14000 };
const Coin: React.FC<{ x: number; y: number; size: number; turn: [number, number] }> = ({ x, y, size, turn }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
    <Env /><ambientLight intensity={0.5} /><directionalLight position={[-900, 1400, 1500]} intensity={1.8} color="#FFF0E6" /><directionalLight position={[1500, -300, 700]} intensity={0.7} color="#9FF3EA" />
    <group position={[x - 960, 540 - y, 0]} scale={size / R} rotation={[turn[0], turn[1], 0]}><Coin3D /></group>
  </ThreeCanvas>
);

/** The wall: fluted glass, dark, lit from the upper right, each flute with a crisp edge; two hairline reflections of the sign. */
const Reeded: React.FC<{ at?: string; children?: React.ReactNode; f?: number }> = ({ at = "64% 40%", children, f = 0 }) => (
  <Ground base="#0B0A0D" light="#24202A" edge="#040305" at={at} grain={0.08} vignette={0.5}
    pattern="repeating-linear-gradient(90deg, rgba(255,255,255,.07) 0 1.5px, rgba(255,255,255,.015) 1.5px 9px, rgba(0,0,0,.32) 9px 22px, rgba(255,255,255,.03) 22px 24px)" patternSize="24px 100%">
    {/* the sign seen through the flutes: two crisp vertical lines, coral and teal, broken into flute widths */}
    {[{ x: 1240 + Math.sin(f / 60) * 8, c: CORAL }, { x: 1302 + Math.sin(f / 60) * 8, c: TEAL }].map((l, i) => (
      <div key={i} style={{ position: "absolute", left: l.x, top: 0, width: 24, height: 1080, background: `repeating-linear-gradient(90deg, ${l.c} 0 2px, transparent 2px 24px)`, opacity: 0.35, WebkitMaskImage: "linear-gradient(180deg, transparent, #000 30%, #000 70%, transparent)", maskImage: "linear-gradient(180deg, transparent, #000 30%, #000 70%, transparent)" }} />
    ))}
    {children}
  </Ground>
);
const Sun: React.FC<{ children: React.ReactNode }> = ({ children }) => <span style={{ backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", filter: "drop-shadow(0 6px 18px rgba(0,0,0,.5))" }}>{children}</span>;
const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string }> = ({ children, size = 20, color = MUTED }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.08em", textTransform: "uppercase", color }}>{children}</span>
);
const Head: React.FC<{ f: number; kicker: string; lines: [string, string]; size?: number; from?: number; left?: number; top?: number }> = ({ f, kicker, lines, size = 62, from = 8, left = 96, top = 64 }) => {
  const w = (k: number) => io(f, from + k * 5, from + 16 + k * 5);
  return (
    <div style={{ position: "absolute", left, top }}>
      <div style={{ opacity: w(0) }}><Mono size={21} color={TEAL}>{kicker}</Mono></div>
      <div style={{ marginTop: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.04em", color: CREAM, textShadow: "0 6px 24px rgba(0,0,0,.5)" }}>
        {lines.map((l, k) => <div key={k} style={{ overflow: "hidden", paddingBottom: 6 }}><div style={{ transform: `translateY(${(1 - w(k + 1)) * 110}%)` }}>{k ? <Sun>{l}</Sun> : l}</div></div>)}
      </div>
    </div>
  );
};

/** A glossy dark browser window: a two-colour edge light (coral to teal), a top light, a sheen, layered shadows. */
const Window: React.FC<{ w: number; url: string; sheen?: number; children: React.ReactNode }> = ({ w, url, sheen = -1, children }) => {
  const h = (w * 9) / 16, bar = Math.round(w * 0.032);
  return (
    <div style={{ position: "relative", width: w, height: h + bar, borderRadius: 18, padding: 1.5, background: `linear-gradient(120deg, ${CORAL}, rgba(255,255,255,.25) 40%, rgba(255,255,255,.12) 60%, ${TEAL})`, boxShadow: lift(TINT, w / 900) }}>
      <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 16.5, overflow: "hidden", background: "linear-gradient(180deg, #1D1A20, #0E0C10)" }}>
        <div style={{ height: bar, display: "flex", alignItems: "center", gap: 10, padding: "0 18px", background: "linear-gradient(180deg, #2A2630, #18151B)", boxShadow: "inset 0 1.5px 0 rgba(255,255,255,.16), inset 0 -1px 0 rgba(0,0,0,.6)" }}>
          {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => <div key={c} style={{ width: bar * 0.3, height: bar * 0.3, borderRadius: 99, background: c, boxShadow: "inset 0 1px 0 rgba(255,255,255,.4)" }} />)}
          <div style={{ marginLeft: 18, flex: 1, maxWidth: w * 0.42, height: bar * 0.62, borderRadius: 99, background: "rgba(0,0,0,.35)", boxShadow: "inset 0 1px 2px rgba(0,0,0,.5), inset 0 0 0 1px rgba(255,255,255,.06)", display: "flex", alignItems: "center", gap: 8, padding: "0 14px", fontFamily: TEXT, fontWeight: 500, fontSize: bar * 0.38, color: "rgba(244,241,234,.75)" }}>
            <svg width={bar * 0.3} height={bar * 0.3} viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2.4" /><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="2.4" /></svg>{url}
          </div>
        </div>
        <div style={{ position: "relative", width: w, height: h, overflow: "hidden" }}>{children}</div>
        <TopLight strength={0.08} />
        {sheen >= 0 && sheen <= 1 && <Sheen p={sheen} strength={0.12} width={18} />}
        <div style={{ position: "absolute", inset: 0, borderRadius: 16.5, boxShadow: "inset 0 1.5px 0 rgba(255,255,255,.28), inset 0 0 0 1px rgba(255,255,255,.07)", pointerEvents: "none" }} />
      </div>
    </div>
  );
};
const Video: React.FC<{ src: string; from?: number; rate?: number }> = ({ src, from = 0, rate = 1 }) => (
  <OffthreadVideo src={staticFile(`real/${src}`)} trimBefore={Math.round(from * 30)} playbackRate={rate} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
);
/** A small glossy chip, for a fact about the file. */
const Chip: React.FC<{ children: React.ReactNode; on?: number; lit?: string }> = ({ children, on = 1, lit }) => (
  <div style={{ display: "inline-flex", alignItems: "center", gap: 12, padding: "14px 22px", borderRadius: 999, background: "linear-gradient(170deg, rgba(255,255,255,.14), rgba(255,255,255,.04))", boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.3), inset 0 0 0 ${lit ? 2 : 1}px ${lit ?? "rgba(255,255,255,.12)"}, ${lift(TINT, 0.5)}`, fontFamily: TEXT, fontWeight: 600, fontSize: 24, color: CREAM, opacity: Math.min(1, on * 2), transform: `translateY(${(1 - on) * 24}px) scale(${0.92 + 0.08 * on})`, transformOrigin: "left center", whiteSpace: "nowrap" }}>{children}</div>
);
const Big: React.FC<{ f: number; lines: [string, string]; size: number; from?: number }> = ({ f, lines, size, from = 0 }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.045em", color: CREAM, textShadow: "0 10px 34px rgba(0,0,0,.55)" }}>
    {lines.map((l, k) => <div key={k} style={{ overflow: "hidden", paddingBottom: 8 }}><div style={{ transform: `translateY(${(1 - io(f, from + k * 6, from + k * 6 + 18)) * 110}%)` }}>{k ? <Sun>{l}</Sun> : l}</div></div>)}
  </div>
);

/* ---------------- 1. the problem ---------------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 110);
  return (
    <Reeded f={f} at="72% 34%">
      <Push p={p} to={1.06} at="74% 30%">
        <CoinShadow x={1480} y={300} size={260} color="rgba(0,0,0,.7)" />
        <Coin x={1480} y={300} size={260} turn={[0.22 + Math.sin(f / 26) * 0.05, -0.8 + f * 0.013]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 560, opacity: io(f, 2, 12) }}><Mono size={24} color={TEAL}>Lumeo · neon sign · live on lumeo.technology</Mono></div>
      <div style={{ position: "absolute", left: 96, top: 606 }}><Big f={f} lines={HEAD} size={100} from={4} /></div>
    </Reeded>
  );
};

/* ---------------- 2. the maker, recorded live ---------------- */
const WIN = { x: 548, y: 214, w: 1290 };
const Maker: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 270), on = after(f, 0, 120, 15);
  const now = WALLS.reduce((k, w, i) => (f >= w[1] ? i : k), 0);
  return (
    <Reeded f={f + 100} at="66% 46%">
      <Push p={p} to={1.05} at="62% 58%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: WIN.x, top: WIN.y, transform: `translateY(${(1 - on) * 60}px) scale(${0.96 + 0.04 * on})`, transformOrigin: "60% 60%" }}>
            <Window w={WIN.w} url="lumeo.technology/neon" sheen={lin(f, 20, 60)}><Video src="neon-make.mp4" from={MAKE_FROM} rate={RATE} /></Window>
          </div>
        </Layer>
        <Layer p={p} depth={0.6} dx={30}>
          <div style={{ position: "absolute", left: 96, top: 420, display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ marginBottom: 4 }}><Mono size={18}>Wall</Mono></div>
            {["Brick", "Concrete", "Tile", "Dark glass"].map((w, i) => {
              const lit = WALLS[now][0] === w, at = WALLS.find((x) => x[0] === w)![1];
              return <Chip key={w} on={after(f, 30 + i * 6, 170, 14)} lit={lit ? (i % 2 ? TEAL : CORAL) : undefined}><span style={{ width: 12, height: 12, borderRadius: 99, background: lit ? (i % 2 ? TEAL : CORAL) : "rgba(255,255,255,.18)", boxShadow: lit ? `0 0 12px ${i % 2 ? TEAL : CORAL}` : "none", transform: `scale(${lit && f >= at ? 0.7 + 0.3 * after(f, at, 260, 12) : 1})` }} />{w}</Chip>;
            })}
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Live on lumeo.technology/neon" lines={["Type your name.", "Pick the wall."]} />
    </Reeded>
  );
};

/* ---------------- 3. the loop the page saved ---------------- */
const Loop: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 175), on = after(f, 0, 120, 15);
  return (
    <Reeded f={f + 370} at="64% 48%">
      <Push p={p} to={1.06} at="62% 56%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: WIN.x, top: WIN.y, transform: `translateY(${(1 - on) * 60}px) scale(${0.96 + 0.04 * on})`, transformOrigin: "60% 60%" }}>
            <Window w={WIN.w} url="halvo-neon-16x9.mp4" sheen={lin(f, 110, 150)}><Video src="neon-brick.mp4" /></Window>
          </div>
        </Layer>
        <Layer p={p} depth={0.6} dx={30}>
          <div style={{ position: "absolute", left: 96, top: 440, display: "flex", flexDirection: "column", gap: 16, alignItems: "flex-start" }}>
            <Chip on={after(f, 26)}>MP4 · 1920 × 1080</Chip>
            <Chip on={after(f, 32)}>6 second loop</Chip>
            <Chip on={after(f, 38)}>Made in the browser</Chip>
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Saved from the page, as it came out" lines={["A looping video", "for the reply."]} />
    </Reeded>
  );
};

/* ---------------- 4. a still for every wall ---------------- */
const STILLS = ["brick", "concrete", "tile", "dark-glass"], NAMES = ["Brick", "Concrete", "Tile", "Dark glass"];
const Walls: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 95), W = 650, G = 24, X0 = 556, Y0 = 170;
  return (
    <Reeded f={f + 545} at="50% 55%">
      <Push p={p} to={1.04} at="66% 55%">
        {STILLS.map((s, i) => {
          const on = after(f, 4 + i * 6, 180, 13), x = X0 + (i % 2) * (W + G), y = Y0 + Math.floor(i / 2) * ((W * 9) / 16 + G);
          return (
            <Layer key={s} p={p} depth={0.7 + (i % 2) * 0.3}>
              <div style={{ position: "absolute", left: x, top: y, opacity: Math.min(1, on * 2), transform: `translateY(${(1 - on) * 50}px) scale(${0.94 + 0.06 * on})` }}>
                <div style={{ position: "relative", width: W, height: (W * 9) / 16, borderRadius: 14, overflow: "hidden", boxShadow: `0 0 0 1.5px rgba(255,255,255,.16), ${lift(TINT, 0.8)}` }}>
                  <Img src={staticFile(`real/neon-${s}.png`)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  <TopLight strength={0.1} />
                  <Sheen p={lin(f, 20 + i * 6, 50 + i * 6)} strength={0.12} width={18} />
                  <div style={{ position: "absolute", left: 18, bottom: 16, padding: "8px 16px", borderRadius: 99, background: "rgba(10,8,12,.6)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.2), inset 0 0 0 1px rgba(255,255,255,.1)", fontFamily: TEXT, fontWeight: 600, fontSize: 21, color: CREAM }}>{NAMES[i]}</div>
                </div>
              </div>
            </Layer>
          );
        })}
      </Push>
      <Head f={f} kicker="PNG stills · from the page" lines={["Brick, concrete,", "tile or dark glass."]} size={50} top={330} />
    </Reeded>
  );
};

/* ---------------- 5. the end card ---------------- */
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 110), w = (k: number) => after(f, 12 + k * 6), on = after(f, 4, 120, 15);
  return (
    <Reeded f={f + 640} at="70% 44%">
      <Push p={p} to={1.04} at="70% 44%">
        <Layer p={p} depth={0.6}>
          <div style={{ position: "absolute", left: 1010, top: 400, opacity: Math.min(1, on * 2), transform: `translateY(${(1 - on) * 50}px)` }}>
            <Window w={820} url="lumeo.technology/neon"><Video src="neon-viewer-glass.mp4" from={0.4} /></Window>
          </div>
        </Layer>
        <CoinShadow x={1690} y={215} size={150} color="rgba(0,0,0,.7)" />
        <Coin x={1690} y={215} size={150} turn={[0.18 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.012]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 200, display: "flex", alignItems: "baseline", gap: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 52, color: CREAM, letterSpacing: "-0.03em", opacity: io(f, 4, 14) }}>lumeo<span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: MUTED }}>/ neon</span></div>
      <div style={{ position: "absolute", left: 96, top: 280 }}><Big f={f} lines={["Your brand,", "bent in neon."]} size={116} from={6} /></div>
      <div style={{ position: "absolute", left: 104, top: 600, opacity: Math.min(1, w(2)), transform: `translateY(${(1 - w(2)) * 24}px) scale(${0.96 + 0.04 * w(2)})`, transformOrigin: "left center", background: "linear-gradient(180deg, #FFFFFF, #ECE6DA)", boxShadow: `inset 0 1.5px 0 #fff, ${lift(TINT, 0.6)}`, color: "#0B0A0A", fontFamily: DISPLAY, fontWeight: 800, fontSize: 54, letterSpacing: "-0.02em", padding: "22px 46px 26px", borderRadius: 999 }}>lumeo.technology/neon</div>
    </Reeded>
  );
};

/** The cut: the last shot goes out at once (power cut), the next one strikes on like a tube, with two short flickers. */
const STRIKE = [0, 0, 0, 0.85, 0.1, 0, 0.55, 1, 0.3, 0.9, 1];
const Strike: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame(), k = first || f >= STRIKE.length ? 1 : STRIKE[f];
  return <AbsoluteFill style={{ opacity: k, filter: k < 1 && k > 0 ? `brightness(${0.7 + 0.6 * k})` : undefined }}>{children}</AbsoluteFill>;
};

const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Maker key="m" />, <Loop key="l" />, <Walls key="w" />, <End key="e" />];
export const RealNeonFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#020203", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => (
      <Sequence key={i} from={CUTS[i]} durationInFrames={(CUTS[i + 1] ?? NEON_FRAMES) - CUTS[i]}><Strike first={i === 0}>{shot}</Strike></Sequence>
    ))}
    <Audio src={staticFile("audio/lumeo-real-neon.wav")} />
  </AbsoluteFill>
);
