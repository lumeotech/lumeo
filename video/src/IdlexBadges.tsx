import React from "react";
import { AbsoluteFill, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont as loadBowlby } from "@remotion/google-fonts/BowlbyOne";
import { loadFont as loadShrikhand } from "@remotion/google-fonts/Shrikhand";
import type { CardSpec } from "../../src/lib/cards.ts";
import { qrFor, qrPathD, QUIET } from "../../src/lib/qr.ts";
import { Burst, MONO, TEXT, io } from "./Ad";
import { CA } from "./Demo";

/**
 * Lumeo × Idlex in a badge style: retro lettering, thick ink outlines, hard extruded shadows and a four-color palette
 * (Idlex lime, ink, cream, Lumeo ember). Each beat is one badge that builds itself, on its own ground, with a circle
 * wipe between grounds. The stats card is drawn in the same style from the card spec in stats.json, so every figure
 * and its source line stay exactly as read (src/lib/idlex-stats.ts).
 */

const BOWLBY = loadBowlby("normal", { weights: ["400"], subsets: ["latin"] }).fontFamily;
const SCRIPT = loadShrikhand("normal", { weights: ["400"], subsets: ["latin"] }).fontFamily;

export const P = { ink: "#0C0E0D", lime: "#86CC23", pale: "#C8F25A", cream: "#F6F7F4", paper: "#EFEADF", ember: "#FF6B35", white: "#FFFFFF" };
const LINE = 10;

/* ---------- the Idlex mark, petal by petal (the site's own geometry) ---------- */

function capsule(deg: number) {
  const r = 11, rad = (deg * Math.PI) / 180;
  const rot = (x: number, y: number) => [50 + (x - 50) * Math.cos(rad) - (y - 50) * Math.sin(rad), 50 + (x - 50) * Math.sin(rad) + (y - 50) * Math.cos(rad)];
  const [ax, ay] = rot(50, 12), [bx, by] = rot(50, 20);
  const len = Math.hypot(bx - ax, by - ay), nx = (-(by - ay) / len) * r, ny = ((bx - ax) / len) * r;
  const f = (n: number) => n.toFixed(3);
  return `M${f(ax + nx)} ${f(ay + ny)}L${f(bx + nx)} ${f(by + ny)}A${r} ${r} 0 0 0 ${f(bx - nx)} ${f(by - ny)}L${f(ax - nx)} ${f(ay - ny)}A${r} ${r} 0 0 0 ${f(ax + nx)} ${f(ay + ny)}Z`;
}
const PETALS = [45, 135, 225, 315].map(capsule);
const CORE = "M61 50A11 11 0 1 1 39 50A11 11 0 1 1 61 50Z";

/** The mark in a 100-unit box; `fly` 0..1 brings the petals in from outside and spins them into place. */
const Mark: React.FC<{ size: number; color?: string; outline?: string; fly?: number }> = ({ size, color = P.ink, outline, fly = 1 }) => (
  <svg width={size} height={size} viewBox="-10 -10 120 120" style={{ overflow: "visible" }}>
    {PETALS.map((d, i) => {
      const a = ((45 + i * 90) * Math.PI) / 180, k = 1 - fly;
      return <path key={i} d={d} fill={color} stroke={outline} strokeWidth={outline ? 4 : 0} strokeLinejoin="round"
        transform={`translate(${Math.sin(a) * 160 * k} ${-Math.cos(a) * 160 * k}) rotate(${k * 200} 50 50)`} opacity={Math.min(1, fly * 3)} />;
    })}
    <path d={CORE} fill={color} stroke={outline} strokeWidth={outline ? 4 : 0} transform={`translate(50 50) scale(${Math.min(1, Math.max(0, fly * 1.4 - 0.4))}) translate(-50 -50)`} />
  </svg>
);

/* ---------- lettering ---------- */

/** SVG text with an ink outline and a hard extrusion down-right (`depth` steps of `step` units). */
const Letters: React.FC<{ x: number; y: number; size: number; fill: string; children: string; family?: string; depth?: number; step?: number; anchor?: "start" | "middle" | "end"; stroke?: number; ls?: number }> =
  ({ x, y, size, fill, children, family = BOWLBY, depth = 8, step = 1.4, anchor = "start", stroke = LINE, ls = 0 }) => {
    const common = { fontFamily: family, fontSize: size, textAnchor: anchor, letterSpacing: ls, strokeLinejoin: "round" as const, paintOrder: "stroke" as const };
    return (
      <g>
        {Array.from({ length: depth }, (_, i) => <text key={i} x={x + (depth - i) * step} y={y + (depth - i) * step} fill={P.ink} stroke={P.ink} strokeWidth={stroke} {...common}>{children}</text>)}
        <text x={x} y={y} fill={fill} stroke={P.ink} strokeWidth={stroke} {...common}>{children}</text>
      </g>
    );
  };

/** Words that drop in letter by letter with a little bounce, from frame `at`. */
const DropWord: React.FC<{ text: string; size: number; fill: string; at: number; family?: string; gap?: number }> = ({ text, size, fill, at, family = BOWLBY, gap = 0.02 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <span style={{ display: "inline-flex", fontFamily: family, fontSize: size, lineHeight: 1, letterSpacing: `${gap}em` }}>
      {[...text].map((ch, i) => {
        const s = spring({ frame: f - at - i * 2.2, fps, config: { damping: 11, stiffness: 160 } });
        return (
          <span key={i} style={{
            display: "inline-block", whiteSpace: "pre", color: fill, transform: `translateY(${(1 - s) * -size * 1.4}px) rotate(${(1 - s) * (i % 2 ? 14 : -14)}deg)`, opacity: Math.min(1, s * 2),
            WebkitTextStroke: `${size * 0.075}px ${P.ink}`, paintOrder: "stroke fill", textShadow: Array.from({ length: 7 }, (_, k) => `${(k + 1) * size * 0.012}px ${(k + 1) * size * 0.012}px 0 ${P.ink}`).join(","),
          }}>{ch}</span>
        );
      })}
    </span>
  );
};

/* ---------- pieces ---------- */

const pop = (f: number, fps: number, at: number, damping = 10) => spring({ frame: f - at, fps, config: { damping, stiffness: 140 } });
const box = (fill: string, radius: number, extra: React.CSSProperties = {}): React.CSSProperties =>
  ({ background: fill, border: `${LINE}px solid ${P.ink}`, borderRadius: radius, boxShadow: `14px 14px 0 ${P.ink}`, ...extra });

const LumeoDot: React.FC<{ size: number; grow?: number; spin?: number }> = ({ size, grow = 1, spin = 0 }) => (
  <div style={{ ...box(P.ink, 999, { boxShadow: "none" }), width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center" }}>
    <Burst size={size * 0.72} grow={grow} spin={spin} color={P.ember} />
  </div>
);
const IdlexDot: React.FC<{ size: number; fly?: number }> = ({ size, fly = 1 }) => (
  <div style={{ ...box(P.pale, 999, { boxShadow: "none" }), width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center" }}>
    <Mark size={size * 0.6} fly={fly} />
  </div>
);

/** Circle wipe in from the centre on a scene's own ground. */
const WIPE = 14;
const Scene: React.FC<{ ground: string; children: React.ReactNode; first?: boolean }> = ({ ground, children, first }) => {
  const f = useCurrentFrame();
  const r = first ? 100 : interpolate(f, [0, WIPE], [0, 80], { extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ background: ground, clipPath: `circle(${r}% at 50% 50%)` }}>{children}</AbsoluteFill>;
};

const Caption: React.FC<{ text: string; color?: string; at?: number }> = ({ text, color = P.ink, at = 18 }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 940, display: "flex", justifyContent: "center", gap: "0.28em", fontFamily: TEXT, fontWeight: 600, fontSize: 44, color }}>
      {text.split(" ").map((w, k) => {
        const t = io(f, at + k * 2.5, at + k * 2.5 + 14);
        return <span key={k} style={{ display: "inline-block", opacity: t, transform: `translateY(${(1 - t) * 16}px)` }}>{w}</span>;
      })}
    </div>
  );
};

/* ---------- 1. the lockup badge builds itself ---------- */

const LockupBeat: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = pop(f, fps, 24, 12), fly = io(f, 0, 30), grow = io(f, 4, 34);
  return (
    <Scene ground={P.paper} first>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ ...box(P.lime, 220), display: "flex", alignItems: "center", gap: 42, padding: "40px 56px", transform: `scale(${0.6 + 0.4 * b}) rotate(${(1 - b) * -6}deg)`, opacity: Math.min(1, b * 2) }}>
          <LumeoDot size={190} grow={grow} spin={(1 - grow) * -60} />
          <DropWord text="LUMEO × IDLEX" size={132} fill={P.cream} at={36} />
          <IdlexDot size={190} fly={fly} />
        </div>
        <div style={{ position: "absolute", top: 760, fontFamily: MONO, fontSize: 30, letterSpacing: "0.2em", color: P.ink, opacity: io(f, 70, 86) }}>LUMEO.TECHNOLOGY · IDLEX.NETWORK</div>
      </AbsoluteFill>
    </Scene>
  );
};

/* ---------- 2. "same team" round badge ---------- */

const RING = "SAME TEAM · LUMEO × IDLEX · SAME TEAM · LUMEO × IDLEX · ";
/** The ring text spread over the whole circle (r 265), so it meets itself without overlapping. */
const RING_LEN = Math.round(2 * Math.PI * 265) - 8;
const SameTeamBeat: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = pop(f, fps, 8, 9);
  return (
    <Scene ground={P.ink}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", marginTop: -60 }}>
        <svg width={720} height={720} viewBox="0 0 720 720" style={{ transform: `scale(${s}) rotate(${(1 - s) * -90}deg)`, overflow: "visible" }}>
          <defs><path id="ring" d="M360 360m-265 0a265 265 0 1 1 530 0a265 265 0 1 1 -530 0" /></defs>
          <circle cx={374} cy={374} r={340} fill={P.ember} />
          <circle cx={360} cy={360} r={340} fill={P.lime} stroke={P.ink} strokeWidth={LINE} />
          <circle cx={360} cy={360} r={210} fill={P.cream} stroke={P.ink} strokeWidth={LINE} />
          <g transform={`rotate(${f * 0.8} 360 360)`}>
            <text fontFamily={BOWLBY} fontSize={50} fill={P.ink}><textPath href="#ring" textLength={RING_LEN} lengthAdjust="spacing">{RING}</textPath></text>
          </g>
        </svg>
        <div style={{ position: "absolute", display: "flex", alignItems: "center", gap: 18, transform: `scale(${pop(f, fps, 22, 9)})` }}>
          <LumeoDot size={150} grow={io(f, 22, 50)} />
          <IdlexDot size={150} fly={io(f, 26, 54)} />
        </div>
      </AbsoluteFill>
      <Caption text="Lumeo and Idlex are built by the same team" color={P.cream} />
    </Scene>
  );
};

/* ---------- 3. the kit, as a paint-chip badge ---------- */

const KitBeat: React.FC<{ colors: string[] }> = ({ colors }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = pop(f, fps, 6, 11);
  const names = ["Ground", "Primary", "Text", "Accent"];
  return (
    <Scene ground={P.paper}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", marginTop: -70 }}>
        <div style={{ ...box(P.cream, 48), width: 1240, padding: "44px 56px 52px", transform: `scale(${0.7 + 0.3 * s}) rotate(${-2.5 + (1 - s) * -8}deg)`, opacity: Math.min(1, s * 2) }}>
          <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
            <IdlexDot size={120} fly={io(f, 10, 34)} />
            <div>
              <div style={{ fontFamily: MONO, fontSize: 26, letterSpacing: "0.2em", color: P.ink }}>KIT FROM ONE LINK</div>
              <DropWord text="IDLEX.NETWORK" size={84} fill={P.lime} at={14} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 26, marginTop: 44 }}>
            {colors.map((c, i) => {
              const t = pop(f, fps, 40 + i * 6, 9);
              return (
                <div key={c} style={{ flex: 1, transform: `translateY(${(1 - t) * 60}px) scale(${t})` }}>
                  <div style={{ height: 150, ...box(c, 28, { boxShadow: `10px 10px 0 ${P.ink}` }) }} />
                  <div style={{ marginTop: 18, fontFamily: BOWLBY, fontSize: 30, color: P.ink }}>{names[i].toUpperCase()}</div>
                  <div style={{ fontFamily: MONO, fontSize: 24, color: P.ink }}>{c}</div>
                </div>
              );
            })}
          </div>
        </div>
      </AbsoluteFill>
      <Caption text="Idlex's brand kit, built from one link" at={30} />
    </Scene>
  );
};

/* ---------- 4. "rendered on Idlex" stamp ---------- */

const StampBeat: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - 10, fps, config: { damping: 8, stiffness: 220, mass: 0.7 } });
  const shake = f > 16 && f < 26 ? Math.sin(f * 3) * (26 - f) * 0.8 : 0;
  const t = pop(f, fps, 34, 10);
  return (
    <Scene ground={P.lime}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", marginTop: -80, transform: `translate(${shake}px, ${shake * 0.6}px)` }}>
        <div style={{ ...box(P.cream, 40), padding: "36px 70px 46px", textAlign: "center", transform: `scale(${2.2 - 1.2 * s}) rotate(${-4 + (1 - s) * 10}deg)`, opacity: Math.min(1, s * 3) }}>
          <div style={{ fontFamily: BOWLBY, fontSize: 64, color: P.ink, letterSpacing: "0.06em" }}>RENDERED ON</div>
          <svg width={900} height={230} viewBox="0 0 900 230" style={{ overflow: "visible", display: "block" }}>
            <Letters x={450} y={200} size={230} fill={P.lime} anchor="middle" depth={10} step={1.6} ls={6}>IDLEX</Letters>
          </svg>
        </div>
        <div style={{ position: "absolute", top: 730, display: "flex", gap: 24, transform: `translateY(${(1 - t) * 80}px) rotate(3deg)`, opacity: Math.min(1, t * 2) }}>
          <span style={{ ...box(P.ember, 999, { boxShadow: `10px 10px 0 ${P.ink}` }), padding: "14px 34px", fontFamily: BOWLBY, fontSize: 40, color: P.cream, WebkitTextStroke: `2px ${P.ink}` }}>SD15 BACKGROUNDS</span>
          <span style={{ ...box(P.cream, 999, { boxShadow: `10px 10px 0 ${P.ink}` }), padding: "14px 34px", fontFamily: BOWLBY, fontSize: 40, color: P.ink }}>CHECK IT ON THE EXPLORER</span>
        </div>
      </AbsoluteFill>
      <Caption text="Lumeo's sd15 backgrounds now render on Idlex" at={40} />
    </Scene>
  );
};

/* ---------- the stats card, badge style ---------- */

/** A number that counts up with progress `t` while keeping the spec's own formatting (grouping, decimals). */
const countUp = (value: string, t: number) => {
  if (t >= 1) return value;
  const n = Number(value.replace(/,/g, ""));
  if (!Number.isFinite(n)) return value;
  const places = (value.split(".")[1] ?? "").length;
  return (n * t).toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places });
};
const fitSize = (text: string, width: number, max: number, em = 0.74) => Math.min(max, width / (em * Math.max(1, text.length)));

const Qr: React.FC<{ x: number; y: number; size: number; text: string }> = ({ x, y, size, text }) => {
  const m = qrFor(text), n = m.size + QUIET * 2;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={10} y={10} width={size} height={size} rx={22} fill={P.ink} />
      <rect width={size} height={size} rx={22} fill={P.white} stroke={P.ink} strokeWidth={LINE * 0.7} />
      <g transform={`translate(${size * 0.06} ${size * 0.06}) scale(${(size * 0.88) / n})`}><path d={qrPathD(m)} fill={P.ink} shapeRendering="crispEdges" /></g>
    </g>
  );
};

/**
 * The Idlex stats card as a badge: kicker chip, the figure in extruded lettering, one pill per sealed epoch, the four
 * tiles as stickers (dashed and starred when the figure is from the Idlex API), and the proof QR with its line.
 * `wide` is a 1680×880 card for 16:9; otherwise a 1000×1300 card for square and story. `t` counts the figures up.
 */
export const StatsBadge: React.FC<{ spec: CardSpec; wide: boolean; t?: number; bars?: number }> = ({ spec, wide, t = 1, bars = 1 }) => {
  const W = wide ? 1680 : 1000, H = wide ? 880 : 1300, pad = wide ? 72 : 64;
  const series = spec.chart?.series ?? [];
  const max = Math.max(1, ...series);
  const tiles = spec.tiles ?? [];
  const hero = countUp(spec.hero, t);
  const heroSize = wide ? 250 : 210;
  // chart box and tile grid per layout
  const chart = wide ? { x: 1060, y: 150, w: 548, h: 330 } : { x: pad, y: 480, w: W - pad * 2, h: 210 };
  const tileBox = wide ? { x: pad, y: 560, w: W - pad * 2 - 300, cols: 4, h: 150 } : { x: pad, y: 776, w: W - pad * 2, cols: 2, h: 138 };
  const tw = (tileBox.w - (tileBox.cols - 1) * 26) / tileBox.cols;
  const bw = chart.w / Math.max(1, series.length);
  const foot = wide ? { x: pad, y: 770 } : { x: pad, y: 1150 };
  return (
    <svg viewBox={`-20 -20 ${W + 60} ${H + 60}`} width="100%" height="100%" style={{ overflow: "visible" }}>
      <rect x={18} y={18} width={W} height={H} rx={56} fill={P.ink} />
      <rect width={W} height={H} rx={56} fill={P.cream} stroke={P.ink} strokeWidth={LINE} />
      {/* kicker chip */}
      <g transform={`translate(${pad} ${pad - 8})`}>
        <rect width={wide ? 290 : 270} height={74} rx={37} fill={P.ink} />
        <g transform="translate(14 7)"><svg width={60} height={60} viewBox="-10 -10 120 120">{PETALS.map((d, i) => <path key={i} d={d} fill={P.lime} />)}<path d={CORE} fill={P.lime} /></svg></g>
        <text x={88} y={52} fontFamily={BOWLBY} fontSize={38} fill={P.cream} letterSpacing={3}>IDLEX</text>
        <text x={(wide ? 290 : 270) + 24} y={48} fontFamily={MONO} fontSize={wide ? 26 : 22} fill={P.ink} letterSpacing={3}>{spec.kicker.replace(/^Idlex · /, "").toUpperCase()}</text>
      </g>
      {/* the figure */}
      <Letters x={pad} y={pad + 90 + heroSize * 0.82} size={heroSize} fill={P.lime} depth={10} step={1.5} stroke={12} ls={4}>{hero}</Letters>
      <text x={pad} y={pad + 90 + heroSize + 64} fontFamily={BOWLBY} fontSize={wide ? 50 : 44} fill={P.ink}>{(spec.sub ?? "").split(" in ")[0].toUpperCase()}</text>
      <text x={pad} y={pad + 90 + heroSize + 116} fontFamily={TEXT} fontWeight={600} fontSize={wide ? 34 : 32} fill={P.ink}>{spec.sub?.includes(" in ") ? `in ${spec.sub.split(" in ").slice(1).join(" in ")}` : ""}</text>
      {/* one pill per epoch */}
      <g>
        {series.map((v, i) => {
          const h = Math.max(bw * 0.62, (v / max) * chart.h * Math.min(1, Math.max(0, bars * 1.6 - i * 0.05)));
          const last = i === series.length - 1;
          return <rect key={i} x={chart.x + i * bw + bw * 0.16} y={chart.y + chart.h - h} width={bw * 0.68} height={h} rx={bw * 0.34} fill={last ? P.ember : P.lime} stroke={P.ink} strokeWidth={LINE * 0.6} />;
        })}
        <text x={chart.x} y={chart.y + chart.h + 46} fontFamily={MONO} fontSize={24} fill={P.ink} letterSpacing={2}>JOBS PER EPOCH · LAST {series.length}</text>
      </g>
      {/* tiles as stickers */}
      {tiles.map((tile, i) => {
        const col = i % tileBox.cols, row = Math.floor(i / tileBox.cols);
        const x = tileBox.x + col * (tw + 26), y = tileBox.y + row * (tileBox.h + 26);
        const fill = [P.pale, P.white, P.white, P.white][i] ?? P.white;
        const value = countUp(tile.value, t);
        return (
          <g key={tile.label} transform={`translate(${x} ${y})`}>
            {!tile.typed ? <rect x={8} y={8} width={tw} height={tileBox.h} rx={26} fill={P.ink} /> : null}
            <rect width={tw} height={tileBox.h} rx={26} fill={fill} stroke={P.ink} strokeWidth={LINE * 0.6} strokeDasharray={tile.typed ? "16 12" : undefined} />
            <text x={26} y={46} fontFamily={BOWLBY} fontSize={fitSize(tile.label + "  *", tw - 52, 24, 0.66)} fill={P.ink} letterSpacing={1}>{`${tile.label.toUpperCase()}${tile.typed ? " *" : ""}`}</text>
            <text x={26} y={tileBox.h - 30} fontFamily={BOWLBY} fontSize={fitSize(tile.value, tw - 52, 56)} fill={P.ink}>{value}</text>
          </g>
        );
      })}
      {/* QR (wide: beside the tiles; tall: beside the footer) */}
      {wide ? <Qr x={W - pad - 250} y={560} size={250} text={spec.proof.qr ?? ""} /> : <Qr x={W - pad - 190} y={1086} size={190} text={spec.proof.qr ?? ""} />}
      {/* footer: where the figures come from */}
      <g fontFamily={MONO} fill={P.ink}>
        <text x={foot.x} y={foot.y} fontSize={wide ? 24 : 21}>{spec.footer}</text>
        <text x={foot.x} y={foot.y + (wide ? 36 : 32)} fontSize={wide ? 22 : 19}>{wide ? spec.proof.line : spec.proof.line.split(" · ")[0]}</text>
        {wide ? null : <text x={foot.x} y={foot.y + 62} fontSize={19}>{spec.proof.line.split(" · ").slice(1).join(" · ")}</text>}
        <text x={foot.x} y={foot.y + (wide ? 72 : 94)} fontSize={wide ? 22 : 19}>{spec.disclaimer}</text>
      </g>
    </svg>
  );
};

const StatsBeat: React.FC<{ spec: CardSpec }> = ({ spec }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = pop(f, fps, 6, 12);
  return (
    <Scene ground={P.paper}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", marginTop: -70 }}>
        <div style={{ width: 1500, height: 800, transform: `scale(${0.75 + 0.25 * s}) rotate(${(1 - s) * 6}deg)`, opacity: Math.min(1, s * 2) }}>
          <StatsBadge spec={spec} wide t={io(f, 16, 70)} bars={io(f, 20, 80)} />
        </div>
      </AbsoluteFill>
      <Caption text="Idlex stats cards, every figure with its source" at={40} />
    </Scene>
  );
};

/* ---------- 5. end card: the tagline as lettering, links and the CA ---------- */

const EndBeat: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const chip = (at: number) => { const t = pop(f, fps, at, 12); return { opacity: Math.min(1, t * 2), transform: `translateY(${(1 - t) * 30}px)` }; };
  return (
    <Scene ground={P.paper}>
      <div style={{ position: "absolute", left: 120, top: 120, ...chip(4) }}>
        <div style={{ ...box(P.lime, 999, { boxShadow: `10px 10px 0 ${P.ink}` }), display: "inline-flex", alignItems: "center", gap: 18, padding: "10px 30px 10px 12px" }}>
          <LumeoDot size={70} /><IdlexDot size={70} />
          <span style={{ fontFamily: BOWLBY, fontSize: 40, color: P.ink }}>LUMEO × IDLEX</span>
        </div>
      </div>
      <div style={{ position: "absolute", left: 112, top: 300, display: "flex", flexDirection: "column", gap: 6 }}>
        <DropWord text="Designed in Lumeo." size={128} fill={P.ember} at={12} family={SCRIPT} gap={0} />
        <DropWord text="Rendered on Idlex." size={128} fill={P.lime} at={30} family={SCRIPT} gap={0} />
      </div>
      <div style={{ position: "absolute", left: 120, bottom: 100, display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ display: "flex", gap: 16, ...chip(56) }}>
          <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 30, color: P.cream, background: P.ink, padding: "14px 28px", borderRadius: 16 }}>lumeo.technology</span>
          <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 30, color: P.ink, border: `4px solid ${P.ink}`, padding: "10px 24px", borderRadius: 16 }}>idlex.network</span>
        </div>
        <div style={chip(64)}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 14, padding: "6px 20px 6px 6px", borderRadius: 999, background: P.white, border: `4px solid ${P.ink}` }}>
            <span style={{ padding: "6px 14px", borderRadius: 999, background: P.ember, fontFamily: BOWLBY, fontSize: 20, letterSpacing: "0.1em", color: P.cream }}>CA</span>
            <span style={{ fontFamily: MONO, fontSize: 22, color: P.ink }}>{CA}</span>
          </span>
        </div>
      </div>
      {/* the badges, settled as a small wall */}
      <div style={{ position: "absolute", left: 1290, top: 560, transform: `scale(${pop(f, fps, 40, 10)}) rotate(${8 + Math.sin(f / 30) * 2}deg)` }}>
        <svg width={420} height={420} viewBox="0 0 720 720" style={{ overflow: "visible" }}>
          <defs><path id="ring2" d="M360 360m-265 0a265 265 0 1 1 530 0a265 265 0 1 1 -530 0" /></defs>
          <circle cx={378} cy={378} r={340} fill={P.ink} />
          <circle cx={360} cy={360} r={340} fill={P.lime} stroke={P.ink} strokeWidth={LINE * 1.6} />
          <circle cx={360} cy={360} r={210} fill={P.cream} stroke={P.ink} strokeWidth={LINE * 1.6} />
          <g transform={`rotate(${f * 0.6} 360 360)`}><text fontFamily={BOWLBY} fontSize={50} fill={P.ink}><textPath href="#ring2" textLength={RING_LEN} lengthAdjust="spacing">{RING}</textPath></text></g>
          <g transform="translate(250 250) scale(2.2)"><path d={PETALS.join("") + CORE} fill={P.ink} /></g>
        </svg>
      </div>
      <div style={{ position: "absolute", left: 1500, top: 300, transform: `scale(${pop(f, fps, 48, 10)}) rotate(${-7 + Math.sin(f / 26) * 2}deg)` }}>
        <span style={{ ...box(P.ember, 28, { boxShadow: `10px 10px 0 ${P.ink}` }), display: "inline-block", padding: "16px 30px", fontFamily: BOWLBY, fontSize: 38, lineHeight: 1.05, color: P.cream, WebkitTextStroke: `2px ${P.ink}`, textAlign: "center" }}>SD15<br />ON IDLEX</span>
      </div>
    </Scene>
  );
};

/* ---------- timeline ---------- */

export const BADGE_FPS = 30;
const BEATS = [110, 110, 120, 110, 150, 160];
const starts = BEATS.reduce<number[]>((a, _, i) => [...a, i ? a[i - 1] + BEATS[i - 1] - WIPE : 0], []);
export const BADGE_FRAMES = starts[starts.length - 1] + BEATS[BEATS.length - 1];
/** Frames for stills: the lockup built, the stats card counted up, the end card settled. */
export const BADGE_STILLS = { lockup: starts[0] + 96, stats: starts[4] + 110, end: BADGE_FRAMES - 10 };

export type BadgeProps = { colors: string[]; spec: CardSpec };

export const LumeoXIdlexBadges: React.FC<BadgeProps> = ({ colors, spec }) => {
  const beats = [<LockupBeat key="l" />, <SameTeamBeat key="s" />, <KitBeat key="k" colors={colors} />, <StampBeat key="r" />, <StatsBeat key="c" spec={spec} />, <EndBeat key="e" />];
  return (
    <AbsoluteFill style={{ background: P.paper }}>
      {beats.map((b, i) => <Sequence key={i} from={starts[i]} durationInFrames={BEATS[i] + (i < beats.length - 1 ? WIPE : 0)}>{b}</Sequence>)}
    </AbsoluteFill>
  );
};

/** One stats card export on the paper ground: wide for 16:9, tall for square and story. */
export const StatsBadgeStill: React.FC<{ spec: CardSpec; format: string }> = ({ spec, format }) => {
  const wide = format === "post-16x9";
  return (
    <AbsoluteFill style={{ background: P.paper, alignItems: "center", justifyContent: "center" }}>
      <div style={wide ? { width: 1720, height: 920 } : format === "square" ? { width: 760, height: 990 } : { width: 960, height: 1250 }}>
        <StatsBadge spec={spec} wide={wide} />
      </div>
    </AbsoluteFill>
  );
};
