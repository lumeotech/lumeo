import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { CoinShadow, Ground, lift, Layer, pop, Push, Sheen, TopLight } from "./Finish";
import { Coin3D, Env, R } from "./Logo3D";

/**
 * Film 37, /ar, from the live site: lumeo.technology/ar on a desktop, its webcam fed a drawn desk (Chrome's fake camera
 * with a .y4m from video/scripts/fake-desk.py), with a made-up kit (Halvo: an H whose crossbar climbs, coral and teal).
 * The photo and the clip are the page's own saves; the network card is what we logged on the live page from the moment
 * the camera opened. 25 s at 30 fps. Its look is "lens and aluminium": a sage ground engraved with crisp lens rings,
 * the recording in a silver laptop frame with its webcam dot, layered shadows, a top light and a sheen; slow push with
 * parallax, springs; every cut is a shutter of graphite slats that close over one shot and open on the next. The coin
 * is the only 3D we add (the glossy H is the page's own output). No CA, prices or charts.
 */
export const AR_FRAMES = 750;
export const CUTS = [0, 100, 330, 520, 650];
const SLAT = 16;
const INK = "#13201A", SOFT = "rgba(19,32,26,.6)", TINT = "rgba(30,48,38,.24)";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const lin = (f: number, a: number, b: number) => Math.min(1, Math.max(0, (f - a) / (b - a)));
const after = (f: number, at: number, k = 170, d = 13) => (f < at ? 0 : pop(f, at, 30, k, d));
export const HEAD: [string, string] = ["What would your logo look like", "sitting on your desk?"];
// the finishes, as the camera view shows each (clip, start second); 63 frames apiece
export const FINISHES = [["Chrome", "ar-chrome.mp4", 9.4], ["Liquid", "ar-liquid.mp4", 6.2], ["Holo", "ar-holo.mp4", 6.0]] as const;
const EACH = 63;

const CAMERA = { fov: (2 * Math.atan(540 / 2600) * 180) / Math.PI, position: [0, 0, 2600] as [number, number, number], near: 10, far: 14000 };
const Coin: React.FC<{ x: number; y: number; size: number; turn: [number, number] }> = ({ x, y, size, turn }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
    <Env /><ambientLight intensity={0.6} /><directionalLight position={[-1100, 1500, 1500]} intensity={1.9} color="#FFFBF2" /><directionalLight position={[1400, -400, 900]} intensity={0.55} color="#DDF0E2" />
    <group position={[x - 960, 540 - y, 0]} scale={size / R} rotation={[turn[0], turn[1], 0]}><Coin3D /></group>
  </ThreeCanvas>
);

/** Sage ground, lit from the upper left, with the rings of a lens engraved around a point off to the right. */
const Lens: React.FC<{ at?: string; cx?: number; cy?: number; f?: number; children?: React.ReactNode }> = ({ at = "28% 24%", cx = 1700, cy = 860, f = 0, children }) => (
  <Ground base="#C5D0C2" light="#F1F4EC" edge="#94A391" at={at} grain={0.05} vignette={0.2}>
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
      {Array.from({ length: 16 }, (_, k) => 90 + k * 64 + (k > 7 ? (k - 7) * 18 : 0)).map((r, k) => (
        <circle key={k} cx={cx} cy={cy} r={r} fill="none" stroke={k % 4 === 3 ? "rgba(19,32,26,.2)" : "rgba(19,32,26,.09)"} strokeWidth={k % 4 === 3 ? 1.6 : 1} />
      ))}
      <g transform={`rotate(${f * 0.08} ${cx} ${cy})`}>{Array.from({ length: 72 }, (_, k) => { const a = (k * Math.PI) / 36, r0 = 1110, r1 = k % 6 ? 1124 : 1140; return <line key={k} x1={cx + r0 * Math.cos(a)} y1={cy + r0 * Math.sin(a)} x2={cx + r1 * Math.cos(a)} y2={cy + r1 * Math.sin(a)} stroke="rgba(19,32,26,.22)" strokeWidth={1.2} />; })}</g>
    </svg>
    {children}
  </Ground>
);
const Sun: React.FC<{ children: React.ReactNode }> = ({ children }) => <span style={{ backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>{children}</span>;
const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string }> = ({ children, size = 20, color = SOFT }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.08em", textTransform: "uppercase", color }}>{children}</span>
);
const Head: React.FC<{ f: number; kicker: string; lines: [string, string]; size?: number; from?: number; left?: number; top?: number }> = ({ f, kicker, lines, size = 54, from = 8, left = 96, top = 60 }) => {
  const w = (k: number) => io(f, from + k * 5, from + 16 + k * 5);
  return (
    <div style={{ position: "absolute", left, top }}>
      <div style={{ opacity: w(0) }}><Mono size={21} color="#2F6B4C">{kicker}</Mono></div>
      <div style={{ marginTop: 10, fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.04em", color: INK }}>
        {lines.map((l, k) => <div key={k} style={{ overflow: "hidden", paddingBottom: 6 }}><div style={{ transform: `translateY(${(1 - w(k + 1)) * 110}%)` }}>{k ? <Sun>{l}</Sun> : l}</div></div>)}
      </div>
    </div>
  );
};
const Big: React.FC<{ f: number; lines: [string, string]; size: number; from?: number }> = ({ f, lines, size, from = 0 }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.045em", color: INK }}>
    {lines.map((l, k) => <div key={k} style={{ overflow: "hidden", paddingBottom: 8 }}><div style={{ transform: `translateY(${(1 - io(f, from + k * 6, from + k * 6 + 18)) * 110}%)` }}>{k ? <Sun>{l}</Sun> : l}</div></div>)}
  </div>
);

/** A silver laptop lid: brushed aluminium bezel with a webcam dot, a bright top edge, layered shadows, a sheen. */
const Lid: React.FC<{ w: number; sheen?: number; live?: boolean; children: React.ReactNode }> = ({ w, sheen = -1, live = false, children }) => {
  const b = Math.round(w * 0.016), top = Math.round(w * 0.024), h = (w * 9) / 16;
  return (
    <div style={{ position: "relative", width: w + 2 * b, height: h + b + top, borderRadius: b * 1.6, background: "linear-gradient(175deg, #F4F6F3 0%, #D9DEDA 45%, #B9C0BB 100%)", boxShadow: `inset 0 1.5px 0 #FFFFFF, inset 0 0 0 1px rgba(255,255,255,.6), inset 0 -2px 0 rgba(0,0,0,.12), ${lift(TINT, w / 800)}` }}>
      <div style={{ position: "absolute", inset: 0, borderRadius: b * 1.6, background: "repeating-linear-gradient(90deg, rgba(255,255,255,.05) 0 1px, transparent 1px 3px)" }} />
      <div style={{ position: "absolute", left: "50%", top: top / 2 - 5, width: 10, height: 10, marginLeft: -5, borderRadius: 99, background: "radial-gradient(circle at 35% 35%, #4B5A66, #0B0F12 70%)", boxShadow: "0 0 0 2px rgba(0,0,0,.18)" }} />
      {live && <div style={{ position: "absolute", left: "50%", top: top / 2 - 3, width: 6, height: 6, marginLeft: 12, borderRadius: 99, background: "#38D27A", boxShadow: "0 0 6px #38D27A" }} />}
      <div style={{ position: "absolute", left: b, top, width: w, height: h, borderRadius: b * 0.5, overflow: "hidden", background: "#0B0D0C", boxShadow: "0 0 0 1px rgba(0,0,0,.35)" }}>
        {children}
        <TopLight strength={0.08} />
        {sheen >= 0 && sheen <= 1 && <Sheen p={sheen} strength={0.12} width={16} />}
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(160deg, rgba(255,255,255,.08) 0%, transparent 26%)" }} />
      </div>
    </div>
  );
};
const Video: React.FC<{ src: string; from?: number; rate?: number }> = ({ src, from = 0, rate = 1 }) => (
  <OffthreadVideo src={staticFile(`real/${src}`)} trimBefore={Math.round(from * 30)} playbackRate={rate} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
);
const card: React.CSSProperties = { background: "linear-gradient(170deg, #FFFFFF, #F1F4EF)", boxShadow: `inset 0 1.5px 0 #fff, inset 0 0 0 1px rgba(19,32,26,.07), ${lift(TINT, 0.5)}` };
const Chip: React.FC<{ children: React.ReactNode; on?: number; lit?: boolean }> = ({ children, on = 1, lit }) => (
  <div style={{ display: "inline-flex", alignItems: "center", gap: 12, padding: "14px 24px", borderRadius: 999, ...(lit ? { background: `linear-gradient(170deg, #22342A, ${INK})`, boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.25), ${lift(TINT, 0.5)}`, color: "#fff" } : { ...card, color: INK }), fontFamily: TEXT, fontWeight: 600, fontSize: 26, opacity: Math.min(1, on * 2), transform: `translateY(${(1 - on) * 24}px) scale(${(0.92 + 0.08 * on) * (lit ? 1.04 : 1)})`, transformOrigin: "left center", whiteSpace: "nowrap" }}>{children}</div>
);

/* ---------------- 1. the problem ---------------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 110);
  return (
    <Lens f={f} at="74% 30%" cx={1480} cy={300}>
      <Push p={p} to={1.06} at="74% 30%">
        <CoinShadow x={1480} y={300} size={260} color="rgba(30,48,38,.36)" />
        <Coin x={1480} y={300} size={260} turn={[0.22 + Math.sin(f / 26) * 0.05, -0.8 + f * 0.013]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 560, opacity: io(f, 2, 12) }}><Mono size={24} color="#2F6B4C">Lumeo · logo in the room · live on lumeo.technology</Mono></div>
      <div style={{ position: "absolute", left: 96, top: 606 }}><Big f={f} lines={HEAD} size={100} from={4} /></div>
    </Lens>
  );
};

/* ---------------- 2. the page, recorded live: holo picked, cast, camera, place it, photo ---------------- */
const LID = { x: 452, y: 250, w: 1300 };
const Live: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 230), on = after(f, 0, 120, 15);
  return (
    <Lens f={f + 100} at="46% 40%">
      <Push p={p} to={1.05} at="60% 60%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: LID.x, top: LID.y, transform: `translateY(${(1 - on) * 60}px) scale(${0.96 + 0.04 * on})`, transformOrigin: "60% 60%" }}>
            <Lid w={LID.w} sheen={lin(f, 16, 52)} live={f > 98}><Video src="ar-holo.mp4" from={0.6} rate={1.5} /></Lid>
          </div>
        </Layer>
        <Layer p={p} depth={0.6} dx={30}>
          <div style={{ position: "absolute", left: 96, top: 420, display: "flex", flexDirection: "column", gap: 16, alignItems: "flex-start" }}>
            <Chip on={after(f, 26)} lit={f < 98}>1 · Pick a finish</Chip>
            <Chip on={after(f, 34)} lit={f >= 98 && f < 160}>2 · Open the camera</Chip>
            <Chip on={after(f, 42)} lit={f >= 160 && f < 205}>3 · Move it, size it</Chip>
            <Chip on={after(f, 50)} lit={f >= 205}>4 · Photo or clip</Chip>
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Live on lumeo.technology/ar" lines={["Your logo as a glossy object,", "through the camera."]} />
    </Lens>
  );
};

/* ---------------- 3. chrome, liquid, holo ---------------- */
const Finishes: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 190), on = after(f, 0, 120, 15), now = Math.min(2, Math.floor(f / EACH));
  return (
    <Lens f={f + 330} at="46% 40%" cx={260} cy={880}>
      <Push p={p} to={1.05} at="40% 60%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: 96, top: LID.y, transform: `translateY(${(1 - on) * 60}px) scale(${0.96 + 0.04 * on})`, transformOrigin: "40% 60%" }}>
            <Lid w={LID.w} live sheen={lin(f - now * EACH, 4, 34)}>
              {FINISHES.map(([name, src, from], i) => i === now && (
                <Sequence key={name} from={i * EACH} layout="none"><Video src={src} from={from} /></Sequence>
              ))}
              {/* a short slat shutter inside the screen at each change of finish */}
              {[1, 2].map((k) => { const t = f - k * EACH; if (t < -4 || t > 6) return null; const c = 1 - Math.abs(t) / 6; return <div key={k} style={{ position: "absolute", inset: 0, background: `repeating-linear-gradient(180deg, rgba(14,20,17,${0.95 * c}) 0 ${70 * c}px, transparent ${70 * c}px 70px)` }} />; })}
            </Lid>
          </div>
        </Layer>
        <Layer p={p} depth={0.6} dx={30}>
          <div style={{ position: "absolute", left: 1500, top: 420, display: "flex", flexDirection: "column", gap: 16, alignItems: "flex-start" }}>
            <Mono size={18}>Finish</Mono>
            {FINISHES.map(([name], i) => <Chip key={name} on={after(f, 18 + i * 6)} lit={i === now}>{name}</Chip>)}
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Same logo, three finishes" lines={["Chrome, liquid", "or holo."]} size={60} />
    </Lens>
  );
};

/* ---------------- 4. what it saved, and what it sent ---------------- */
// logged on the live page with the DevTools protocol, from the moment the camera opened to the end of the session
const NET: [string, string, string][] = [
  ["GET", "blob:  (made in the page)", "the photo and clip"],
  ["GET", "data:  (made in the page)", "icons"],
  ["GET", "/surfaces/swirls.webp", "Liquid finish"],
  ["GET", "/surfaces/rings.webp", "Holo finish"],
];
const Saved: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 130), a = after(f, 2, 150, 14), b = after(f, 10, 150, 14);
  return (
    <Lens f={f + 520} at="40% 36%" cx={1500} cy={900}>
      <Push p={p} to={1.04} at="50% 60%">
        <Layer p={p} depth={0.7}>
          <div style={{ position: "absolute", left: 96, top: 300, width: 800, padding: "30px 34px", boxSizing: "border-box", borderRadius: 28, background: "linear-gradient(170deg, #1D2A23, #0E1512)", boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.22), inset 0 0 0 1px rgba(255,255,255,.06), ${lift(TINT, 0.9)}`, color: "#fff", opacity: Math.min(1, a * 2), transform: `translateY(${(1 - a) * 50}px)`, overflow: "hidden" }}>
            <Mono size={18} color="rgba(255,255,255,.6)">Network · after the camera opened</Mono>
            <div style={{ marginTop: 18, display: "flex", flexDirection: "column", gap: 10 }}>
              {NET.map(([m, url, what], i) => { const r = after(f, 16 + i * 5, 200, 14); return (
                <div key={url} style={{ display: "flex", alignItems: "center", gap: 16, padding: "12px 16px", borderRadius: 14, background: "rgba(255,255,255,.05)", boxShadow: "inset 0 0 0 1px rgba(255,255,255,.06)", opacity: Math.min(1, r * 2), transform: `translateX(${(1 - r) * 30}px)`, fontSize: 22 }}>
                  <span style={{ fontFamily: MONO, fontWeight: 500, color: "#7FE3A6", width: 52 }}>{m}</span>
                  <span style={{ fontFamily: MONO, fontWeight: 500, flex: 1 }}>{url}</span>
                  <span style={{ fontFamily: TEXT, fontWeight: 500, color: "rgba(255,255,255,.55)" }}>{what}</span>
                </div>
              ); })}
            </div>
            <div style={{ marginTop: 20, display: "flex", gap: 12, flexWrap: "wrap", opacity: io(f, 44, 56) }}>
              {["13 requests, all GET", "0 uploads", "0 POST", "0 sockets"].map((t, i) => (
                <span key={t} style={{ padding: "10px 18px", borderRadius: 999, background: i ? "rgba(127,227,166,.14)" : "rgba(255,255,255,.08)", boxShadow: `inset 0 0 0 1px ${i ? "rgba(127,227,166,.4)" : "rgba(255,255,255,.12)"}`, fontFamily: TEXT, fontWeight: 600, fontSize: 21, color: i ? "#9CF0BD" : "#fff" }}>{t}</span>
              ))}
            </div>
          </div>
        </Layer>
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: 960, top: 250, opacity: Math.min(1, b * 2), transform: `translateY(${(1 - b) * 60}px) rotate(${2 - 1.2 * b}deg)`, transformOrigin: "50% 100%" }}>
            <div style={{ position: "relative", width: 860, height: (860 * 9) / 16, borderRadius: 18, overflow: "hidden", boxShadow: `0 0 0 10px #FBFCF9, 0 0 0 11px rgba(19,32,26,.08), ${lift(TINT, 1.1)}` }}>
              <Img src={staticFile("real/ar-holo-export.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              <TopLight strength={0.12} />
              <Sheen p={lin(f, 30, 70)} strength={0.16} width={18} />
            </div>
            <div style={{ marginTop: 30, display: "flex", gap: 12 }}>
              <Chip on={after(f, 30)}>halvo-in-the-room.jpg · 1920×1080</Chip>
              <Chip on={after(f, 36)}>clip · MP4</Chip>
            </div>
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="The page's own photo, and its network log" lines={["The camera picture", "never leaves your device."]} />
    </Lens>
  );
};

/* ---------------- 5. the end card ---------------- */
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 100), w = (k: number) => after(f, 12 + k * 6), on = after(f, 4, 120, 15);
  return (
    <Lens f={f + 650} at="70% 40%" cx={1420} cy={640}>
      <Push p={p} to={1.04} at="70% 46%">
        <Layer p={p} depth={0.6}>
          <div style={{ position: "absolute", left: 1000, top: 400, opacity: Math.min(1, on * 2), transform: `translateY(${(1 - on) * 50}px)` }}>
            <Lid w={800} live><Video src="ar-liquid-export.mp4" from={0.5} /></Lid>
          </div>
        </Layer>
        <CoinShadow x={1690} y={215} size={150} color="rgba(30,48,38,.36)" />
        <Coin x={1690} y={215} size={150} turn={[0.18 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.012]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 200, display: "flex", alignItems: "baseline", gap: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 52, color: INK, letterSpacing: "-0.03em", opacity: io(f, 4, 14) }}>lumeo<span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: SOFT }}>/ ar</span></div>
      <div style={{ position: "absolute", left: 96, top: 280 }}><Big f={f} lines={["Your logo,", "in the room."]} size={116} from={6} /></div>
      <div style={{ position: "absolute", left: 104, top: 600, opacity: Math.min(1, w(2)), transform: `translateY(${(1 - w(2)) * 24}px) scale(${0.96 + 0.04 * w(2)})`, transformOrigin: "left center", background: `linear-gradient(180deg, #22342A, ${INK})`, boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.28), ${lift(TINT, 0.6)}`, color: "#FFFFFF", fontFamily: DISPLAY, fontWeight: 800, fontSize: 54, letterSpacing: "-0.02em", padding: "22px 46px 26px", borderRadius: 999 }}>lumeo.technology/ar</div>
    </Lens>
  );
};

/**
 * The cut: graphite slats slide in from alternate sides and shut over the last shot, then slide away from the next.
 * The next shot is held back (transparent) until the shutter is closed.
 */
const Shutter: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame(), half = SLAT / 2;
  if (first || f >= SLAT) return <AbsoluteFill>{children}</AbsoluteFill>;
  const closing = f < half, t = closing ? lin(f, 0, half) : 1 - lin(f, half, SLAT), k = t * t * (3 - 2 * t), n = 6, hgt = 1080 / n;
  return (
    <AbsoluteFill>
      {!closing && children}
      {Array.from({ length: n }, (_, i) => {
        const fromLeft = i % 2 === 0, off = (1 - Math.min(1, k * 1.15 - (i % 3) * 0.05)) * 1960;
        return <div key={i} style={{ position: "absolute", top: i * hgt - 1, height: hgt + 2, width: 1960, left: fromLeft ? -off : off - 20, background: "linear-gradient(180deg, #3A4540 0%, #1A211E 55%, #0D1210 100%)", boxShadow: "inset 0 1.5px 0 rgba(255,255,255,.22), inset 0 -1px 0 rgba(0,0,0,.6)" }} />;
      })}
    </AbsoluteFill>
  );
};

const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Live key="l" />, <Finishes key="f" />, <Saved key="s" />, <End key="e" />];
export const RealArFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#94A391", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => {
      const len = (CUTS[i + 1] ?? AR_FRAMES) - CUTS[i] + (i < SHOTS.length - 1 ? SLAT / 2 : 0);
      return <Sequence key={i} from={CUTS[i]} durationInFrames={len}><Shutter first={i === 0}>{shot}</Shutter></Sequence>;
    })}
    <Audio src={staticFile("audio/lumeo-real-ar.wav")} />
  </AbsoluteFill>
);
