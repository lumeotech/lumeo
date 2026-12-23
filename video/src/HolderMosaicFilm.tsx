import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { maskCells, type Mask } from "../../src/lib/holder-mosaic.ts";
import { C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { CoinShadow, darkGloss, Ground, glass, lift, Layer, pop, Push, Sheen, TopLight } from "./Finish";
import { Coin3D, Env, R } from "./Logo3D";

// the coin camera of AlarmPicture.tsx, kept here: that file pulls in site components through BrandAd
const CAMERA = { fov: (2 * Math.atan(540 / 2600) * 180) / Math.PI, position: [0, 0, 2600] as [number, number, number], near: 10, far: 14000 };

/**
 * Holder mosaic on the /design canvas: a token's holders read from the chain and drawn as the brand's logo, one dot
 * per wallet. 25 s at 30 frames a second, 112 beats a minute. Its look is "bead wall": a deep ink stage lit from a low,
 * crisp horizon line, a perforated pegboard that fades out with the light, grain and a vignette; every holder a glossy
 * glass bead with a highlight and a soft shadow; frosted glass panels with an edge light; a slow push with parallax;
 * springs with a little overshoot; and every cut a dot-matrix wipe, the next shot opening through a grid of growing
 * dots. The glossy 3D coin is the only 3D. The dots sit where the site's own maskCells puts them. The brand (Pinto, a
 * P whose bowl is a full ring) is made up. No CA, no prices, no amounts.
 */
export const MOSAIC_FRAMES = 750;
export const CUTS = [0, 105, 405, 540, 660];
const WIPE = 16;
const INK = "#0A0F24", CREAM = "#F2F4FF", MUTED = "rgba(226,232,255,.62)", TINT = "rgba(2,4,14,.6)";
const MINT = "#3BF0C0", MINT_D = "#0E8F70", SUN = "#FFD23F";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const lin = (f: number, a: number, b: number) => Math.min(1, Math.max(0, (f - a) / (b - a)));
const after = (f: number, at: number, k = 170, d = 13) => (f < at ? 0 : pop(f, at, 30, k, d));
let s0 = 27;
const rnd = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return s0 / 4294967296; };

/* ---------------- the made-up brand and its holders ---------------- */
// One idea for the mark: a P whose bowl is a full ring, like a map pin. Drawn as a bitmap so maskCells can place dots in it.
const MW = 300, MH = 400;
const pMask = (): Mask => {
  const on = new Uint8Array(MW * MH);
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const d = Math.hypot(x - 165, y - 135), stem = x >= 30 && x <= 104 && y >= 24 && y <= 384, bowl = d <= 116 && d >= 50 && x >= 60;
    on[y * MW + x] = stem || bowl ? 1 : 0;
  }
  return { w: MW, h: MH, on };
};
const HOLDERS = 412;
const GRID = maskCells(pMask(), HOLDERS + 24, 0x9147);
const CELLS = Array.from({ length: GRID.cells.length / 2 }, (_, i) => ({ x: GRID.cells[2 * i], y: GRID.cells[2 * i + 1] }));
// the new holder takes the empty cell nearest the bowl's top right, where the camera can close in on it
const NEW = CELLS.map((c, i) => ({ i, d: Math.hypot(c.x - 0.78, c.y - 0.18) })).filter((x) => x.i >= HOLDERS).sort((a, b) => a.d - b.d)[0].i;
const ORDER = [...Array.from({ length: HOLDERS }, (_, i) => i), NEW];
// where each wallet starts: scattered across the stage like loose specks
const START = CELLS.map(() => ({ x: rnd() * 1920, y: rnd() * 1080, tw: rnd() * 6.28, lag: rnd() }));
const KIT = [INK, MINT, CREAM, SUN];

/* ---------------- the stage ---------------- */
const Stage: React.FC<{ at?: string; children?: React.ReactNode }> = ({ at = "66% 62%", children }) => (
  <Ground base={INK} light="#24346A" edge="#03050D" at={at} pattern="radial-gradient(circle, rgba(170,195,255,.13) 1.3px, transparent 2px)" patternSize="24px 24px" grain={0.08} vignette={0.5}>
    {/* the low horizon light: a crisp line with its glow rising off it */}
    <div style={{ position: "absolute", left: 0, right: 0, top: 930, height: 150, background: "linear-gradient(180deg, rgba(110,150,255,.14), transparent)" }} />
    <div style={{ position: "absolute", left: "8%", right: "8%", top: 929, height: 2, background: "linear-gradient(90deg, transparent, rgba(200,220,255,.6), transparent)" }} />
    {children}
  </Ground>
);
const Sun: React.FC<{ children: React.ReactNode }> = ({ children }) => <span style={{ backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", filter: "drop-shadow(0 6px 18px rgba(0,0,0,.45))" }}>{children}</span>;
const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string }> = ({ children, size = 20, color = MUTED }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.08em", textTransform: "uppercase", color }}>{children}</span>
);
/** Kicker and a two-line headline, top left; the second line in the sunset. */
const Head: React.FC<{ f: number; kicker: string; lines: [string, string]; size?: number; from?: number; out?: number }> = ({ f, kicker, lines, size = 66, from = 6, out }) => {
  const w = (k: number) => io(f, from + k * 5, from + 16 + k * 5), gone = out === undefined ? 0 : io(f, out, out + 10);
  return (
    <div style={{ position: "absolute", left: 96, top: 62, opacity: 1 - gone, transform: `translateY(${-gone * 20}px)` }}>
      <div style={{ opacity: w(0) }}><Mono size={21} color={C.amber}>{kicker}</Mono></div>
      <div style={{ marginTop: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.04em", color: CREAM, textShadow: "0 6px 24px rgba(0,0,0,.5)" }}>
        {lines.map((l, k) => <div key={k} style={{ overflow: "hidden", paddingBottom: 6 }}><div style={{ transform: `translateY(${(1 - w(k + 1)) * 110}%)` }}>{k ? <Sun>{l}</Sun> : l}</div></div>)}
      </div>
    </div>
  );
};
const Big: React.FC<{ f: number; lines: [string, string]; size: number; from?: number }> = ({ f, lines, size, from = 0 }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.045em", color: CREAM, textShadow: "0 10px 34px rgba(0,0,0,.55)" }}>
    {lines.map((l, k) => <div key={k} style={{ overflow: "hidden", paddingBottom: 8 }}><div style={{ transform: `translateY(${(1 - io(f, from + k * 6, from + k * 6 + 18)) * 110}%)` }}>{k ? <Sun>{l}</Sun> : l}</div></div>)}
  </div>
);
const Coin: React.FC<{ x: number; y: number; size: number; turn: [number, number] }> = ({ x, y, size, turn }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
    <Env /><ambientLight intensity={0.55} /><directionalLight position={[-900, 1400, 1500]} intensity={1.9} color="#F2F4FF" /><directionalLight position={[1400, -500, 900]} intensity={0.7} color="#B8C8FF" />
    <group position={[x - 960, 540 - y, 0]} scale={size / R} rotation={[turn[0], turn[1], 0]}><Coin3D /></group>
  </ThreeCanvas>
);

/* ---------------- the beads ---------------- */
type Box = { x: number; y: number; w: number };
const at = (c: { x: number; y: number }, b: Box) => ({ x: b.x + c.x * b.w, y: b.y + c.y * ((b.w * MH) / MW) });
const BeadDefs: React.FC<{ id: string }> = ({ id }) => (
  <defs>
    <radialGradient id={`${id}m`} cx="36%" cy="30%" r="75%"><stop offset="0" stopColor="#E9FFF8" /><stop offset=".28" stopColor={MINT} /><stop offset="1" stopColor={MINT_D} /></radialGradient>
    <radialGradient id={`${id}y`} cx="36%" cy="30%" r="75%"><stop offset="0" stopColor="#FFFBE6" /><stop offset=".3" stopColor={SUN} /><stop offset="1" stopColor="#C08A00" /></radialGradient>
    <radialGradient id={`${id}e`} cx="40%" cy="35%" r="70%"><stop offset="0" stopColor="rgba(226,234,255,.16)" /><stop offset="1" stopColor="rgba(226,234,255,.05)" /></radialGradient>
  </defs>
);
/** One bead: the glossy body and its highlight. */
const Bead: React.FC<{ x: number; y: number; r: number; fill: string; o?: number; glint?: number }> = ({ x, y, r, fill, o = 1, glint = 0 }) => (
  <g opacity={o}>
    <circle cx={x} cy={y} r={r} fill={fill} />
    {glint > 0.01 && <circle cx={x} cy={y} r={r} fill="#FFFFFF" opacity={0.55 * glint} />}
    <ellipse cx={x - r * 0.32} cy={y - r * 0.38} rx={r * 0.34} ry={r * 0.22} fill="rgba(255,255,255,.75)" />
  </g>
);
/**
 * The mark of beads: empty cells faint, then each holder flying from its speck to its cell on a spring. `land(k)` is
 * when holder k (in fill order) leaves; `upTo` how many holders there are; `hot` lights one bead in the sun yellow.
 */
const Mosaic: React.FC<{ f: number; box: Box; id: string; land?: (k: number) => number; upTo?: number; empty?: number; hot?: { k: number; on: number } | null; sheen?: number }> = ({ f, box, id, land, upTo = HOLDERS, empty = 1, hot = null, sheen = -1 }) => {
  const r = GRID.dot * box.w * 1.06;
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible", filter: "drop-shadow(0 6px 8px rgba(0,0,0,.45)) drop-shadow(0 26px 40px rgba(0,0,12,.45))" }}>
      <BeadDefs id={id} />
      {CELLS.map((c, i) => { const p = at(c, box); return <circle key={i} cx={p.x} cy={p.y} r={r * 0.82} fill={`url(#${id}e)`} stroke="rgba(226,234,255,.08)" strokeWidth={1} opacity={empty} />; })}
      {ORDER.slice(0, upTo).map((cell, k) => {
        const s = START[cell], end = at(CELLS[cell], box), t0 = land ? land(k) : -1e9, fly = land ? after(f, t0, 120, 14) : 1;
        if (land && f < t0 - 40) return null;
        const pre = land ? 0.35 * io(f, t0 - 40, t0) : 0;
        const x = s.x + (end.x - s.x) * fly, y = s.y + (end.y - s.y) * fly - Math.sin(Math.min(1, fly) * Math.PI) * 90 * s.lag;
        const isHot = hot && hot.k === k;
        // a sheen: a slanted line of light crossing the mark, brightening the beads it passes
        const glint = sheen > 0 && sheen < 1 ? Math.max(0, 1 - Math.abs(x + (y - box.y) * 0.35 - (box.x - 150 + sheen * (box.w + 450))) / 70) : 0;
        return <Bead key={k} x={x} y={y} r={r * (0.55 + 0.45 * Math.min(1, fly) + (isHot ? 0.25 * hot.on : 0))} fill={`url(#${id}${isHot && hot.on > 0.05 ? "y" : "m"})`} o={fly > 0 ? 1 : pre} glint={glint} />;
      })}
    </svg>
  );
};

/* ---------------- 1. the problem ---------------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 115);
  return (
    <Stage at="76% 40%">
      {/* loose specks drifting: holders nobody sees */}
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {START.slice(0, 180).map((s, i) => <circle key={i} cx={s.x + Math.sin(f / 40 + s.tw) * 14} cy={s.y + Math.cos(f / 50 + s.tw) * 10} r={2.2 + s.lag * 2} fill={MINT} opacity={0.12 + 0.18 * (0.5 + 0.5 * Math.sin(f / 12 + s.tw))} />)}
      </svg>
      <Push p={p} to={1.06} at="76% 32%">
        <CoinShadow x={1500} y={310} size={260} color="rgba(0,0,10,.65)" />
        <Coin x={1500} y={310} size={260} turn={[0.22 + Math.sin(f / 26) * 0.05, -0.7 + f * 0.012]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 560, opacity: io(f, 2, 12) }}><Mono size={24} color={C.amber}>Lumeo design canvas · holder mosaic</Mono></div>
      <div style={{ position: "absolute", left: 96, top: 606 }}><Big f={f} lines={["Your holders are the brand.", "Your posts never show them."]} size={104} from={4} /></div>
    </Stage>
  );
};

/* ---------------- 2. read the chain, and the holders fly in as the logo ---------------- */
export const READ = { press: 40, done: 92, land: [96, 176] as const, swap: 196 };
const MARK: Box = { x: 1060, y: 120, w: 630 };
const landAt = (k: number) => READ.land[0] + (k / HOLDERS) ** 0.8 * (READ.land[1] - READ.land[0]);
const Panel: React.FC<{ f: number; count: number }> = ({ f, count }) => {
  const on = after(f, 8, 150, 15), pressed = f >= READ.press && f < READ.press + 6, prog = io(f, READ.press + 4, READ.done);
  const row: React.CSSProperties = { marginTop: 18, padding: "16px 20px", borderRadius: 16, background: "rgba(0,0,10,.35)", boxShadow: "inset 0 2px 6px rgba(0,0,0,.45), inset 0 0 0 1px rgba(255,255,255,.08)" };
  return (
    <div style={{ position: "absolute", left: 96, top: 330, width: 560, padding: "28px 32px 32px", boxSizing: "border-box", borderRadius: 28, overflow: "hidden", ...glass(TINT, "rgba(120,150,255,.08)"), backdropFilter: "blur(16px)", opacity: Math.min(1, on * 2), transform: `translateX(${(1 - on) * -90}px)`, fontFamily: TEXT, color: CREAM }}>
      <TopLight strength={0.1} />
      <Mono size={17}>Materials · holder mosaic</Mono>
      <div style={{ ...row, display: "flex", alignItems: "center", gap: 16, fontSize: 30, fontWeight: 600 }}>
        <div style={{ width: 46, height: 46, borderRadius: 12, background: INK, display: "grid", placeItems: "center", boxShadow: "inset 0 1px 0 rgba(255,255,255,.2)" }}><PintoMark size={30} /></div>
        $PINTO<span style={{ fontSize: 22, color: MUTED, fontWeight: 500 }}>Robinhood Chain</span>
      </div>
      <div style={{ ...row, padding: 6, display: "flex", fontSize: 22, fontWeight: 600 }}>
        {["Logo", "Word"].map((x, i) => <div key={x} style={{ flex: 1, textAlign: "center", padding: "10px 0", borderRadius: 12, background: i ? "transparent" : "rgba(255,255,255,.12)", color: i ? MUTED : CREAM }}>{x}</div>)}
      </div>
      <div style={{ marginTop: 18, height: 70, borderRadius: 16, position: "relative", overflow: "hidden", background: "linear-gradient(180deg, #FFFFFF, #E4E8F6)", boxShadow: `inset 0 1.5px 0 #fff, ${lift(TINT, 0.4)}`, transform: `scale(${pressed ? 0.97 : 1})`, display: "grid", placeItems: "center", fontFamily: DISPLAY, fontWeight: 800, fontSize: 30, color: INK, letterSpacing: "-0.02em" }}>
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${prog * 100}%`, background: `linear-gradient(90deg, ${MINT}, #9BFFE4)`, opacity: prog > 0 && prog < 1 ? 1 : 0 }} />
        <span style={{ position: "relative" }}>{f < READ.press ? "Read holders" : prog < 1 ? `Reading the chain · ${Math.round(prog * 100)}%` : "Read holders"}</span>
      </div>
      <div style={{ marginTop: 20, fontSize: 26, lineHeight: 1.35, color: CREAM, opacity: io(f, READ.done, READ.done + 8) }}>
        <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 46, letterSpacing: "-0.03em", color: MINT, fontVariantNumeric: "tabular-nums" }}>{count}</span> holders, one dot each.
      </div>
    </div>
  );
};
const PintoMark: React.FC<{ size: number; color?: string }> = ({ size, color = MINT }) => (
  <svg width={size} height={(size * 4) / 3} viewBox="0 0 300 400"><rect x={30} y={24} width={74} height={360} rx={10} fill={color} /><circle cx={165} cy={135} r={83} fill="none" stroke={color} strokeWidth={66} /></svg>
);
const Read: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 300);
  const count = f < READ.done ? 0 : ORDER.slice(0, HOLDERS).filter((_, k) => f >= landAt(k) + 10).length;
  return (
    <Stage at="68% 52%">
      <Push p={p} to={1.06} at="68% 50%">
        <Layer p={p} depth={0.3}>
          {/* the loose specks, before they are read */}
          <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
            {START.slice(0, HOLDERS).map((s, i) => { const gone = io(f, landAt(i) - 40, landAt(i)); return gone >= 1 ? null : <circle key={i} cx={s.x + Math.sin(f / 40 + s.tw) * 14} cy={s.y + Math.cos(f / 50 + s.tw) * 10} r={2.4 + s.lag * 2} fill={MINT} opacity={(0.14 + 0.2 * (0.5 + 0.5 * Math.sin(f / 12 + s.tw))) * (1 - gone)} />; })}
          </svg>
        </Layer>
        <Layer p={p} depth={1}>
          <Mosaic f={f} box={MARK} id="r" land={landAt} empty={io(f, READ.done - 20, READ.done + 10)} sheen={lin(f, 214, 262)} />
        </Layer>
        <Layer p={p} depth={0.7} dx={40}><Panel f={f} count={count} /></Layer>
      </Push>
      <Head f={f} kicker="Paste your token · read the chain" lines={["Every holder", "becomes one dot."]} out={READ.swap} from={10} />
      {f >= READ.swap + 4 && <Head f={f} kicker="$PINTO · 412 holders" lines={["Your logo, made of", "the people who hold it."]} from={READ.swap + 6} />}
    </Stage>
  );
};

/* ---------------- 3. a new holder ---------------- */
export const JOIN = { refresh: 10, drop: 30, land: 52 };
const Join: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 135);
  const target = at(CELLS[NEW], MARK), zoom = 1.32 + 0.06 * p;
  const fall = after(f, JOIN.drop, 110, 12), landed = f >= JOIN.land;
  const ring = (k: number) => { const t = lin(f, JOIN.land + k * 6, JOIN.land + k * 6 + 34); return t > 0 && t < 1 ? <circle key={k} cx={target.x} cy={target.y} r={GRID.dot * MARK.w * (1.2 + t * 5)} fill="none" stroke={SUN} strokeWidth={3 * (1 - t)} opacity={1 - t} /> : null; };
  const chip = after(f, JOIN.land + 4, 200, 12), btn = f >= JOIN.refresh && f < JOIN.refresh + 6;
  const startY = target.y - 760, y = startY + (target.y - startY) * Math.min(1, fall);
  return (
    <Stage at="60% 34%">
      <AbsoluteFill style={{ transform: `scale(${zoom})`, transformOrigin: `${target.x}px ${target.y + 120}px` }}>
        <Mosaic f={f} box={MARK} id="j" upTo={HOLDERS} hot={null} />
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <BeadDefs id="n" />
          {[0, 1, 2].map(ring)}
          {f >= JOIN.drop && <g style={{ filter: `drop-shadow(0 0 ${landed ? 14 : 6}px rgba(255,210,63,.8))` }}><Bead x={target.x} y={y} r={GRID.dot * MARK.w * (landed ? 1.06 + 0.18 * (1 - io(f, JOIN.land, JOIN.land + 30)) : 1)} fill="url(#ny)" /></g>}
          {/* a falling trail of light above the new bead */}
          {f >= JOIN.drop && !landed && <rect x={target.x - 2} y={y - 160} width={4} height={150} fill="url(#nt)" />}
          <defs><linearGradient id="nt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={SUN} stopOpacity={0} /><stop offset="1" stopColor={SUN} stopOpacity={0.8} /></linearGradient></defs>
        </svg>
      </AbsoluteFill>
      {/* the chip that says what happened, beside the new bead (outside the zoom so it stays sharp) */}
      <div style={{ position: "absolute", left: 96, top: 300, padding: "20px 30px", borderRadius: 999, ...darkGloss(TINT, "#262A40", "#0B0E1C"), display: "flex", alignItems: "center", gap: 14, fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, color: CREAM, letterSpacing: "-0.02em", opacity: Math.min(1, chip * 2), transform: `translateY(${(1 - chip) * 30}px) scale(${0.85 + 0.15 * chip})`, transformOrigin: "left center", boxShadow: `inset 0 0 0 2px rgba(255,210,63,${0.6 * chip}), 0 0 40px rgba(255,210,63,${0.25 * chip}), ${lift(TINT)}` }}>
        <svg width={34} height={34}><circle cx={17} cy={17} r={15} fill={SUN} /><ellipse cx={12} cy={11} rx={5} ry={3.4} fill="rgba(255,255,255,.75)" /></svg>+1 holder
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 24, color: MUTED, letterSpacing: "0.04em" }}>{landed ? "413" : "412"}</span>
      </div>
      <div style={{ position: "absolute", left: 96, top: 860, padding: "16px 26px", borderRadius: 16, ...glass(TINT), display: "flex", alignItems: "center", gap: 12, fontFamily: TEXT, fontWeight: 600, fontSize: 28, color: CREAM, transform: `scale(${btn ? 0.95 : 1})`, opacity: io(f, 0, 8) }}>
        <svg width={28} height={28} viewBox="0 0 24 24" fill="none" stroke={MINT} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" style={{ transform: `rotate(${io(f, JOIN.refresh, JOIN.refresh + 24) * 360}deg)` }}><path d="M3 12a9 9 0 0 1 15-6.7L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15 6.7L3 16" /><path d="M8 16H3v5" /></svg>
        Refresh holders
      </div>
      <Head f={f} kicker="Refresh · only new blocks are read" lines={["Someone new buys in.", "A new dot lights up."]} from={4} />
    </Stage>
  );
};

/* ---------------- 4. the layer drops into a post, in the kit ---------------- */
const POST = { x: 640, y: 262, w: 1180 }, PH = (POST.w * 9) / 16;
const Drop: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 120), card = after(f, 2, 150, 15), drop = after(f, 22, 140, 12);
  const box: Box = { x: POST.x + POST.w - 470, y: POST.y + 70 - (1 - Math.min(1.2, drop)) * 620, w: 400 };
  return (
    <Stage at="62% 52%">
      <Push p={p} to={1.05} at="60% 55%">
        <Layer p={p} depth={0.9}>
          <div style={{ position: "absolute", left: POST.x, top: POST.y + (1 - card) * 80, width: POST.w, height: PH, borderRadius: 26, overflow: "hidden", opacity: Math.min(1, card * 2), background: `linear-gradient(165deg, #16204A 0%, ${INK} 60%, #070B1B 100%)`, boxShadow: `0 0 0 3px rgba(226,234,255,.12), ${lift(TINT, 1.3)}` }}>
            <div style={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(circle, rgba(59,240,192,.09) 1.4px, transparent 2px)", backgroundSize: "26px 26px" }} />
            <div style={{ position: "absolute", left: 70, top: 66, display: "flex", alignItems: "center", gap: 16 }}><PintoMark size={44} /><span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 46, color: CREAM, letterSpacing: "-0.03em" }}>pinto</span></div>
            <div style={{ position: "absolute", left: 70, top: 250, fontFamily: DISPLAY, fontWeight: 800, fontSize: 96, lineHeight: 1, letterSpacing: "-0.045em", color: CREAM }}>413 holders.<br /><span style={{ color: MINT }}>Thank you.</span></div>
            <div style={{ position: "absolute", left: 72, bottom: 64, fontFamily: TEXT, fontWeight: 600, fontSize: 28, color: "rgba(242,244,255,.7)" }}>Every dot is a wallet that holds $PINTO.</div>
            <TopLight strength={0.12} />
            <Sheen p={lin(f, 70, 104)} strength={0.14} width={22} />
            <div style={{ position: "absolute", inset: 0, borderRadius: 26, boxShadow: "inset 0 1.5px 0 rgba(255,255,255,.3), inset 0 0 0 1px rgba(255,255,255,.1)", pointerEvents: "none" }} />
          </div>
        </Layer>
        <Layer p={p} depth={1.2}>
          {f >= 22 && <div style={{ position: "absolute", left: box.x - 18, top: box.y - 18, width: box.w + 36, height: (box.w * MH) / MW + 36, borderRadius: 14, boxShadow: `inset 0 0 0 2px ${drop < 1.02 && f < 60 ? "rgba(59,240,192,.9)" : "rgba(59,240,192,0)"}` }} />}
          <Mosaic f={f} box={box} id="d" upTo={HOLDERS + 1} hot={{ k: HOLDERS, on: 1 - io(f, 40, 90) }} empty={0.9} />
        </Layer>
        <Layer p={p} depth={0.7} dx={40}>
          <div style={{ position: "absolute", left: POST.x + 40, top: POST.y + PH + 34, display: "flex", gap: 12, alignItems: "center", opacity: io(f, 50, 62), transform: `translateY(${(1 - after(f, 50, 220, 13)) * 24}px)` }}>
            <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 19, letterSpacing: "0.08em", color: MUTED, textTransform: "uppercase", marginRight: 6 }}>Pinto kit</span>
            {KIT.map((c) => <div key={c} style={{ width: 44, height: 44, borderRadius: 999, background: c, boxShadow: "inset 0 1.5px 0 rgba(255,255,255,.35), inset 0 0 0 1px rgba(255,255,255,.18), 0 6px 14px rgba(0,0,0,.45)" }} />)}
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="One layer · any post" lines={["Drop it in a post.", "It stays in your kit."]} size={60} />
    </Stage>
  );
};

/* ---------------- 5. the end card ---------------- */
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 90), w = after(f, 24);
  return (
    <Stage at="72% 38%">
      <Push p={p} to={1.04} at="74% 36%">
        <CoinShadow x={1580} y={330} size={230} color="rgba(0,0,10,.65)" />
        <Coin x={1580} y={330} size={230} turn={[0.18 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.009]} />
      </Push>
      {/* two rows of beads standing on the floor, landing as a wave from the left; a few are new holders */}
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 8px 10px rgba(0,0,0,.5))" }}>
        <BeadDefs id="e" />
        {Array.from({ length: 2 * 50 }, (_, k) => {
          const col = k % 50, row = Math.floor(k / 50), on = after(f, 6 + col * 0.7 + row * 4, 200, 12), x = 22 + col * 38.6 + row * 19.3, y = 872 + row * 34;
          return on > 0.01 ? <Bead key={k} x={x} y={y - (1 - Math.min(1, on)) * 60} r={15 * Math.min(1.1, on)} fill={`url(#e${(col * 7 + row * 3) % 17 === 0 ? "y" : "m"})`} glint={Math.max(0, 1 - Math.abs(x - lin(f, 30, 80) * 2200) / 90)} /> : null;
        })}
      </svg>
      <div style={{ position: "absolute", left: 104, top: 150, display: "flex", alignItems: "baseline", gap: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 54, color: CREAM, letterSpacing: "-0.03em", opacity: io(f, 4, 14) }}>lumeo<span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: MUTED }}>/ design</span></div>
      <div style={{ position: "absolute", left: 96, top: 236 }}><Big f={f} lines={["Your holders,", "drawn as your logo."]} size={112} from={6} /></div>
      <div style={{ position: "absolute", left: 104, top: 568, opacity: Math.min(1, w), transform: `translateY(${(1 - w) * 24}px) scale(${0.96 + 0.04 * w})`, transformOrigin: "left center", background: "linear-gradient(180deg, #FFFFFF, #E4E8F6)", boxShadow: `inset 0 1.5px 0 #fff, ${lift(TINT, 0.6)}`, color: INK, fontFamily: DISPLAY, fontWeight: 800, fontSize: 56, letterSpacing: "-0.02em", padding: "22px 48px 26px", borderRadius: 999 }}>lumeo.technology/design</div>
    </Stage>
  );
};

/** The cut: the next shot opens through a grid of dots that grow from the left, cell by cell, a bead for each. */
const DotWipe: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame();
  if (first || f >= WIPE) return <AbsoluteFill>{children}</AbsoluteFill>;
  const S = 60, cols = 32, rows = 18;
  let dots = "";
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const d = (i + j * 0.5) / (cols + rows * 0.5), t = Math.min(1, Math.max(0, (f / WIPE) * 1.6 - d * 0.6)), r = S * 0.72 * t * t * (3 - 2 * t);
    if (r > 0.3) dots += `<circle cx="${i * S + S / 2}" cy="${j * S + S / 2}" r="${r.toFixed(1)}"/>`;
  }
  const mask = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080">${dots}</svg>`)}")`;
  return <AbsoluteFill style={{ WebkitMaskImage: mask, maskImage: mask, WebkitMaskSize: "1920px 1080px", maskSize: "1920px 1080px" }}>{children}</AbsoluteFill>;
};

const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Read key="r" />, <Join key="j" />, <Drop key="d" />, <End key="e" />];
export const HolderMosaicFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#03050D", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => {
      const len = (CUTS[i + 1] ?? MOSAIC_FRAMES) - CUTS[i] + (i < SHOTS.length - 1 ? WIPE : 0);
      return <Sequence key={i} from={CUTS[i]} durationInFrames={len}><DotWipe first={i === 0}>{shot}</DotWipe></Sequence>;
    })}
    <Audio src={staticFile("audio/lumeo-holder-mosaic.wav")} />
  </AbsoluteFill>
);
