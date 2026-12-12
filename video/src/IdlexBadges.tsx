import React from "react";
import { AbsoluteFill, Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { CardSpec } from "../../src/lib/cards.ts";
import { qrFor, qrPathD, QUIET } from "../../src/lib/qr.ts";
import { Burst, C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { CA } from "./Demo";
import { InkSubtitle, PaperGrid, Wipe } from "./Update46Motion";

/**
 * Lumeo × Idlex as badges, in Lumeo's own look: warm paper with the faint pixel grid, Bricolage Grotesque headlines,
 * mono eyebrows and tags, white cards with soft shadows, and the sunset pixel wipe between scenes (Update46Motion).
 * The co-brand rule: what is Lumeo's wears the sunset, what is Idlex's wears the same gradient in Idlex lime.
 * Each scene is one badge that builds itself: the lockup capsule, the "same team" ring, the kit as paint chips, the
 * "rendered on Idlex" stamp, the stats card, and the end card. The stats card draws the spec in stats.json, so every
 * figure and its source line stay exactly as read (src/lib/idlex-stats.ts).
 */

export const P = { ink: "#141211", muted: "#7A746C", paper: "#F7F4EF", field: "#F1EDE6", white: "#FFFFFF", hair: "rgba(20,18,17,.1)", lime: "#86CC23", deep: "#3F6600", tint: "#EEF7DC" };
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
export const LIME = "linear-gradient(100deg, #A6E23A, #86CC23 40%, #5E9410 75%, #3F6600)";
const SHADOW = `0 0 0 1px ${P.hair}, 0 50px 110px -30px rgba(70,45,25,.3)`;
const CARD: React.CSSProperties = { background: P.white, boxShadow: SHADOW };
const gradText = (g: string): React.CSSProperties => ({ backgroundImage: g, WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent", color: "transparent" });
const GLOW = `radial-gradient(40% 50% at 10% 6%, rgba(134,204,35,.16), transparent 70%), radial-gradient(42% 55% at 92% 96%, rgba(255,107,53,.18), transparent 70%), radial-gradient(30% 40% at 68% 100%, rgba(224,52,140,.12), transparent 70%)`;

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
export const Mark: React.FC<{ size: number; color?: string; fly?: number }> = ({ size, color = P.ink, fly = 1 }) => (
  <svg width={size} height={size} viewBox="-10 -10 120 120" style={{ overflow: "visible" }}>
    {PETALS.map((d, i) => {
      const a = ((45 + i * 90) * Math.PI) / 180, k = 1 - fly;
      return <path key={i} d={d} fill={color} transform={`translate(${Math.sin(a) * 160 * k} ${-Math.cos(a) * 160 * k}) rotate(${k * 200} 50 50)`} opacity={Math.min(1, fly * 3)} />;
    })}
    <path d={CORE} fill={color} transform={`translate(50 50) scale(${Math.min(1, Math.max(0, fly * 1.4 - 0.4))}) translate(-50 -50)`} />
  </svg>
);

/* ---------- lettering ---------- */

/** Ink letters that rise into place one by one from frame `at`. */
const Rise: React.FC<{ text: string; size: number; at: number; color?: string }> = ({ text, size, at, color = P.ink }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <span style={{ display: "inline-flex", fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.04, letterSpacing: "-0.04em", color }}>
      {[...text].map((ch, i) => {
        const s = spring({ frame: f - at - i * 1.6, fps, config: { damping: 14, stiffness: 150 } });
        return <span key={i} style={{ display: "inline-block", whiteSpace: "pre", opacity: Math.min(1, s * 1.6), transform: `translateY(${(1 - s) * size * 0.55}px) rotate(${(1 - s) * (i % 2 ? 8 : -8)}deg)` }}>{ch}</span>;
      })}
    </span>
  );
};

/** A word in a brand gradient (sunset for Lumeo, lime for Idlex) that sweeps in from the left. */
const Sweep: React.FC<{ text: string; size: number; at: number; grad: string }> = ({ text, size, at, grad }) => {
  const t = io(useCurrentFrame(), at, at + 22);
  return (
    <span style={{ display: "inline-block", fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.04, letterSpacing: "-0.04em", paddingRight: "0.06em", ...gradText(grad), clipPath: `inset(-20% ${(1 - t) * 100}% -20% 0)`, transform: `translateY(${(1 - t) * size * 0.2}px)` }}>{text}</span>
  );
};

/* ---------- pieces ---------- */

const pop = (f: number, fps: number, at: number, damping = 12) => spring({ frame: f - at, fps, config: { damping, stiffness: 140 } });

export const LumeoDot: React.FC<{ size: number; grow?: number; spin?: number }> = ({ size, grow = 1, spin = 0 }) => (
  <div style={{ width: size, height: size, flexShrink: 0, borderRadius: 999, background: P.ink, display: "flex", alignItems: "center", justifyContent: "center" }}>
    <Burst size={size * 0.7} grow={grow} spin={spin} />
  </div>
);
export const IdlexDot: React.FC<{ size: number; fly?: number }> = ({ size, fly = 1 }) => (
  <div style={{ width: size, height: size, flexShrink: 0, borderRadius: 999, background: "radial-gradient(circle at 35% 30%, #DDF98A, #86CC23 72%)", boxShadow: `inset 0 0 0 1px ${P.hair}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
    <Mark size={size * 0.58} fly={fly} />
  </div>
);

/** A mono tag like the ones on Lumeo's ads; `lead` puts a mark in front and outlines it in that brand's color. */
const Tag: React.FC<{ children: React.ReactNode; lead?: "lumeo" | "idlex"; style?: React.CSSProperties }> = ({ children, lead, style }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 14, padding: lead ? "10px 28px 10px 10px" : "14px 28px", borderRadius: 999, background: P.white, boxShadow: lead ? `inset 0 0 0 2px ${lead === "idlex" ? P.lime : C.ember}, 0 20px 40px -20px rgba(70,45,25,.3)` : `inset 0 0 0 1.5px ${P.hair}, 0 20px 40px -20px rgba(70,45,25,.25)`, fontFamily: MONO, fontWeight: 500, fontSize: 24, letterSpacing: "0.16em", color: P.ink, whiteSpace: "nowrap", ...style }}>
    {lead === "idlex" ? <IdlexDot size={44} /> : lead === "lumeo" ? <LumeoDot size={44} /> : null}
    {children}
  </span>
);

const Eyebrow: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ fontFamily: MONO, fontSize: 22, letterSpacing: "0.22em", color: P.muted, textTransform: "uppercase", ...style }}>{children}</div>
);

/** The "same team" ring: an ink band with the words going round, a sunset rim, white in the middle. */
const RING = "SAME TEAM · LUMEO × IDLEX · SAME TEAM · LUMEO × IDLEX · ";
const RingBadge: React.FC<{ size: number; spin: number; children: React.ReactNode }> = ({ size, spin, children }) => {
  const id = React.useId().replace(/:/g, "");
  return (
    <div style={{ position: "relative", width: size, height: size, filter: "drop-shadow(0 40px 50px rgba(70,45,25,.25))" }}>
      <svg width={size} height={size} viewBox="0 0 720 720" style={{ position: "absolute", inset: 0 }}>
        <defs>
          <path id={`r${id}`} d="M360 360m-242 0a242 242 0 1 1 484 0a242 242 0 1 1 -484 0" />
          <linearGradient id={`s${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={C.amber} /><stop offset="0.35" stopColor={C.ember} /><stop offset="0.7" stopColor={C.rose} /><stop offset="1" stopColor={C.violet} /></linearGradient>
        </defs>
        <circle cx={360} cy={360} r={346} fill="none" stroke={`url(#s${id})`} strokeWidth={10} />
        <circle cx={360} cy={360} r={330} fill={P.ink} />
        <circle cx={360} cy={360} r={192} fill={P.white} />
        <g transform={`rotate(${spin} 360 360)`}>
          <text fontFamily={MONO} fontWeight={500} fontSize={42} fill="#F4F1EA"><textPath href={`#r${id}`} textLength={Math.round(2 * Math.PI * 242) - 10} lengthAdjust="spacing">{RING}</textPath></text>
        </g>
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>{children}</div>
    </div>
  );
};

/* ---------- 1. the lockup builds itself ---------- */

const LockupBeat: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = pop(f, fps, 20, 13);
  return (
    <AbsoluteFill style={{ background: GLOW }}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", marginTop: -30 }}>
        <Eyebrow style={{ marginBottom: 46, opacity: io(f, 4, 20) }}>Collab · 12 Dec 2026</Eyebrow>
        <div style={{ ...CARD, borderRadius: 999, display: "flex", alignItems: "center", gap: 40, padding: "34px 64px 34px 34px", transform: `scale(${0.7 + 0.3 * b}) rotate(${(1 - b) * -4}deg)`, opacity: Math.min(1, b * 2) }}>
          <LumeoDot size={180} grow={io(f, 6, 36)} spin={(1 - io(f, 6, 36)) * -60} />
          <div style={{ display: "flex", alignItems: "baseline", gap: 30 }}>
            <Rise text="Lumeo" size={150} at={30} />
            <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 96, color: P.muted, opacity: io(f, 40, 50) }}>×</span>
            <Rise text="Idlex" size={150} at={44} />
          </div>
          <IdlexDot size={180} fly={io(f, 30, 60)} />
        </div>
        <div style={{ display: "flex", gap: 18, marginTop: 56, opacity: io(f, 66, 82), transform: `translateY(${(1 - io(f, 66, 82)) * 20}px)` }}>
          <Tag lead="lumeo">LUMEO.TECHNOLOGY</Tag>
          <Tag lead="idlex">IDLEX.NETWORK</Tag>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ---------- 2. "same team" ring badge ---------- */

const SameTeamBeat: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = pop(f, fps, 6, 11);
  return (
    <AbsoluteFill style={{ background: GLOW }}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", marginTop: -70 }}>
        <div style={{ transform: `scale(${s}) rotate(${(1 - s) * -60}deg)` }}>
          <RingBadge size={660} spin={f * 0.7}>
            <div style={{ display: "flex", gap: 16, transform: `scale(${pop(f, fps, 20, 10)})` }}>
              <LumeoDot size={140} grow={io(f, 20, 48)} />
              <IdlexDot size={140} fly={io(f, 24, 52)} />
            </div>
          </RingBadge>
        </div>
      </AbsoluteFill>
      <InkSubtitle text="Lumeo and Idlex are built by the same team" from={14} to={110} />
    </AbsoluteFill>
  );
};

/* ---------- 3. the kit, as paint chips on a white card ---------- */

const KitBeat: React.FC<{ colors: string[] }> = ({ colors }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = pop(f, fps, 4, 14);
  const names = ["Ground", "Primary", "Text", "Accent"];
  return (
    <AbsoluteFill style={{ background: GLOW }}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", marginTop: -80 }}>
        <div style={{ ...CARD, borderRadius: 28, width: 1260, padding: "34px 50px 50px", opacity: Math.min(1, s * 2), transform: `perspective(2200px) rotateY(${-7 + Math.sin(f / 50) * 1.5}deg) rotateX(${3 + (1 - s) * 14}deg) translateY(${(1 - s) * 50}px)` }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 18, letterSpacing: "0.2em", color: P.muted }}><span>KIT FROM ONE LINK</span><span>LUMEO KIT · IDLEX</span></div>
          <div style={{ display: "flex", alignItems: "center", gap: 26, marginTop: 26 }}>
            <IdlexDot size={110} fly={io(f, 8, 32)} />
            <div style={{ display: "flex", alignItems: "baseline" }}>
              <Rise text="idlex" size={96} at={12} />
              <Rise text=".network" size={96} at={20} color={P.muted} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 24, marginTop: 40 }}>
            {colors.map((c, i) => {
              const t = pop(f, fps, 36 + i * 6, 11);
              return (
                <div key={c} style={{ flex: 1, opacity: Math.min(1, t * 2), transform: `translateY(${(1 - t) * 50}px)` }}>
                  <div style={{ height: 160, borderRadius: 20, background: c, boxShadow: `inset 0 0 0 1px ${P.hair}, 0 24px 40px -24px rgba(70,45,25,.35)` }} />
                  <div style={{ marginTop: 18, fontFamily: TEXT, fontWeight: 600, fontSize: 28, color: P.ink }}>{names[i]}</div>
                  <div style={{ fontFamily: MONO, fontSize: 22, color: P.muted }}>{c}</div>
                </div>
              );
            })}
          </div>
        </div>
      </AbsoluteFill>
      <InkSubtitle text="Idlex's brand kit, built from one link" from={26} to={120} />
    </AbsoluteFill>
  );
};

/* ---------- 4. "rendered on Idlex" stamp ---------- */

const StampBeat: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - 6, fps, config: { damping: 10, stiffness: 200, mass: 0.7 } });
  const shake = f > 12 && f < 22 ? Math.sin(f * 3) * (22 - f) * 0.6 : 0;
  const t = pop(f, fps, 40, 12);
  return (
    <AbsoluteFill style={{ background: GLOW }}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", marginTop: -90, transform: `translate(${shake}px, ${shake * 0.6}px)` }}>
        <div style={{ ...CARD, borderRadius: 36, padding: "40px 90px 56px", textAlign: "center", transform: `scale(${1.5 - 0.5 * s}) rotate(${-3 + (1 - s) * 8}deg)`, opacity: Math.min(1, s * 3) }}>
          <Eyebrow style={{ marginBottom: 8 }}>sd15 · on the network today</Eyebrow>
          <div><Rise text="Rendered on" size={104} at={10} /></div>
          <div style={{ marginTop: -8 }}><Sweep text="Idlex." size={250} at={20} grad={LIME} /></div>
        </div>
        <div style={{ position: "absolute", top: 760, display: "flex", gap: 20, opacity: Math.min(1, t * 2), transform: `translateY(${(1 - t) * 40}px)` }}>
          <Tag lead="idlex">SD15 BACKGROUNDS</Tag>
          <Tag>CHECK IT ON THE EXPLORER</Tag>
        </div>
      </AbsoluteFill>
      <InkSubtitle text="Lumeo's sd15 backgrounds now render on Idlex" from={30} to={110} />
    </AbsoluteFill>
  );
};

/* ---------- the stats card ---------- */

/** A number that counts up with progress `t` while keeping the spec's own formatting (grouping, decimals). */
const countUp = (value: string, t: number) => {
  if (t >= 1) return value;
  const n = Number(value.replace(/,/g, ""));
  if (!Number.isFinite(n)) return value;
  const places = (value.split(".")[1] ?? "").length;
  return (n * t).toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places });
};
const fitSize = (text: string, width: number, max: number, em = 0.62) => Math.min(max, width / (em * Math.max(1, text.length)));

const Qr: React.FC<{ x: number; y: number; size: number; text: string; shadow: string }> = ({ x, y, size, text, shadow }) => {
  const m = qrFor(text), n = m.size + QUIET * 2;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width={size} height={size} rx={24} fill={P.white} stroke={P.hair} strokeWidth={2} filter={`url(#${shadow})`} />
      <g transform={`translate(${size * 0.06} ${size * 0.06}) scale(${(size * 0.88) / n})`}><path d={qrPathD(m)} fill={P.ink} shapeRendering="crispEdges" /></g>
    </g>
  );
};

/**
 * The Idlex stats card on a white Lumeo card: the Idlex chip and a mono kicker, the figure in Bricolage, one lime pill
 * per sealed epoch (the latest in ink), the four tiles (dashed and starred when the figure is from the Idlex API), and
 * the proof QR with its line. `wide` is a 1680×880 card for 16:9; otherwise 1000×1300 for square and story.
 * `t` counts the figures up and `bars` grows the pills, for the video.
 */
export const StatsBadge: React.FC<{ spec: CardSpec; wide: boolean; t?: number; bars?: number }> = ({ spec, wide, t = 1, bars = 1 }) => {
  const id = React.useId().replace(/:/g, "");
  const W = wide ? 1680 : 1000, H = wide ? 880 : 1300, pad = wide ? 72 : 64;
  const series = spec.chart?.series ?? [];
  const max = Math.max(1, ...series);
  const tiles = spec.tiles ?? [];
  const hero = countUp(spec.hero, t);
  const heroSize = wide ? 250 : 210;
  const chart = wide ? { x: 1060, y: 150, w: 548, h: 330 } : { x: pad, y: 480, w: W - pad * 2, h: 210 };
  const tileBox = wide ? { x: pad, y: 560, w: W - pad * 2 - 300, cols: 4, h: 150 } : { x: pad, y: 776, w: W - pad * 2, cols: 2, h: 138 };
  const tw = (tileBox.w - (tileBox.cols - 1) * 24) / tileBox.cols;
  const bw = chart.w / Math.max(1, series.length);
  const foot = wide ? { x: pad, y: 770 } : { x: pad, y: 1150 };
  const [subMain, ...subRest] = (spec.sub ?? "").split(" in ");
  const chip = wide ? 250 : 236;
  return (
    <svg viewBox={`-40 -40 ${W + 80} ${H + 100}`} width="100%" height="100%" style={{ overflow: "visible" }}>
      <defs>
        <filter id={`d${id}`} x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx={0} dy={40} stdDeviation={36} floodColor="#46301A" floodOpacity={0.22} /></filter>
        <filter id={`q${id}`} x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx={0} dy={14} stdDeviation={14} floodColor="#46301A" floodOpacity={0.14} /></filter>
        <linearGradient id={`b${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#A6E23A" /><stop offset="1" stopColor="#5E9410" /></linearGradient>
      </defs>
      <rect width={W} height={H} rx={44} fill={P.white} stroke={P.hair} strokeWidth={2} filter={`url(#d${id})`} />
      {/* Idlex chip and kicker */}
      <g transform={`translate(${pad} ${pad - 8})`}>
        <rect width={chip} height={72} rx={36} fill={P.ink} />
        <g transform="translate(12 6)"><svg width={60} height={60} viewBox="-10 -10 120 120">{PETALS.map((d, i) => <path key={i} d={d} fill={P.lime} />)}<path d={CORE} fill={P.lime} /></svg></g>
        <text x={86} y={50} fontFamily={DISPLAY} fontWeight={800} fontSize={38} fill={P.white} letterSpacing={-1}>Idlex</text>
        <text x={chip + 26} y={46} fontFamily={MONO} fontSize={wide ? 24 : 20} fill={P.muted} letterSpacing={3.5}>{spec.kicker.replace(/^Idlex · /, "").toUpperCase()}</text>
      </g>
      {/* the figure */}
      <text x={pad - 6} y={pad + 90 + heroSize * 0.8} fontFamily={DISPLAY} fontWeight={800} fontSize={heroSize} fill={P.ink} letterSpacing={-heroSize * 0.045}>{hero}</text>
      <text x={pad} y={pad + 90 + heroSize + 46} fontFamily={TEXT} fontWeight={600} fontSize={wide ? 48 : 42} fill={P.ink} letterSpacing={-0.5}>{subMain.charAt(0).toUpperCase() + subMain.slice(1)}</text>
      <text x={pad} y={pad + 90 + heroSize + 100} fontFamily={TEXT} fontWeight={500} fontSize={wide ? 34 : 30} fill={P.muted}>{subRest.length ? `in ${subRest.join(" in ")}` : ""}</text>
      {/* one pill per epoch, the latest in ink */}
      <g>
        {series.map((v, i) => {
          const h = Math.max(bw * 0.62, (v / max) * chart.h * Math.min(1, Math.max(0, bars * 1.6 - i * 0.05)));
          const last = i === series.length - 1;
          return <rect key={i} x={chart.x + i * bw + bw * 0.16} y={chart.y + chart.h - h} width={bw * 0.68} height={h} rx={bw * 0.34} fill={last ? P.ink : `url(#b${id})`} />;
        })}
        <text x={chart.x} y={chart.y + chart.h + 46} fontFamily={MONO} fontSize={22} fill={P.muted} letterSpacing={2.5}>JOBS PER EPOCH · LAST {series.length}</text>
      </g>
      {/* tiles */}
      {tiles.map((tile, i) => {
        const col = i % tileBox.cols, row = Math.floor(i / tileBox.cols);
        const x = tileBox.x + col * (tw + 24), y = tileBox.y + row * (tileBox.h + 24);
        const first = i === 0;
        const label = `${tile.label.toUpperCase()}${tile.typed ? " *" : ""}`;
        return (
          <g key={tile.label} transform={`translate(${x} ${y})`}>
            <rect width={tw} height={tileBox.h} rx={22} fill={tile.typed ? P.white : first ? P.tint : P.field} stroke={tile.typed ? "rgba(20,18,17,.28)" : first ? "rgba(134,204,35,.55)" : "none"} strokeWidth={2} strokeDasharray={tile.typed ? "10 8" : undefined} />
            <text x={24} y={44} fontFamily={MONO} fontSize={fitSize(label, tw - 48, 19, 0.72)} fill={first ? P.deep : P.muted} letterSpacing={1.5}>{label}</text>
            <text x={22} y={tileBox.h - 30} fontFamily={DISPLAY} fontWeight={800} fontSize={fitSize(tile.value, tw - 48, 58)} fill={P.ink} letterSpacing={-1.5}>{countUp(tile.value, t)}</text>
          </g>
        );
      })}
      {wide ? <Qr x={W - pad - 250} y={560} size={250} text={spec.proof.qr ?? ""} shadow={`q${id}`} /> : <Qr x={W - pad - 190} y={1086} size={190} text={spec.proof.qr ?? ""} shadow={`q${id}`} />}
      {/* footer: where the figures come from */}
      <g fontFamily={MONO} fill={P.muted}>
        <text x={foot.x} y={foot.y} fontSize={wide ? 23 : 20} fill={P.ink}>{spec.footer}</text>
        <text x={foot.x} y={foot.y + (wide ? 36 : 32)} fontSize={wide ? 21 : 18}>{wide ? spec.proof.line : spec.proof.line.split(" · ")[0]}</text>
        {wide ? null : <text x={foot.x} y={foot.y + 62} fontSize={18}>{spec.proof.line.split(" · ").slice(1).join(" · ")}</text>}
        <text x={foot.x} y={foot.y + (wide ? 72 : 94)} fontSize={wide ? 21 : 18}>{spec.disclaimer}</text>
      </g>
    </svg>
  );
};

const StatsBeat: React.FC<{ spec: CardSpec }> = ({ spec }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = pop(f, fps, 4, 14);
  return (
    <AbsoluteFill style={{ background: GLOW }}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", marginTop: -80 }}>
        <div style={{ width: 1460, height: 790, opacity: Math.min(1, s * 2), transform: `perspective(2600px) rotateX(${(1 - s) * 16}deg) rotateY(${Math.sin(f / 60) * 1.2}deg) translateY(${(1 - s) * 50}px)` }}>
          <StatsBadge spec={spec} wide t={io(f, 14, 70)} bars={io(f, 18, 80)} />
        </div>
      </AbsoluteFill>
      <InkSubtitle text="Idlex stats cards, every figure with its source" from={30} to={150} />
    </AbsoluteFill>
  );
};

/* ---------- 5. end card: the tagline, links, the CA and the badges ---------- */

const EndBeat: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const up = (at: number) => { const t = pop(f, fps, at); return { opacity: Math.min(1, t * 2), transform: `translateY(${(1 - t) * 26}px)` }; };
  return (
    <AbsoluteFill style={{ background: GLOW }}>
      <div style={{ position: "absolute", left: 120, top: 110, display: "flex", gap: 16, ...up(2) }}>
        <Tag lead="lumeo">LUMEO × IDLEX</Tag>
        <Tag>SAME TEAM</Tag>
      </div>
      <div style={{ position: "absolute", left: 112, top: 270, display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 34 }}><Rise text="Designed in" size={132} at={8} /><Sweep text="Lumeo." size={132} at={24} grad={SUNSET} /></div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 34 }}><Rise text="Rendered on" size={132} at={22} /><Sweep text="Idlex." size={132} at={38} grad={LIME} /></div>
      </div>
      <div style={{ position: "absolute", left: 120, bottom: 110, display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", gap: 14, ...up(54) }}>
          <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 30, color: "#F4F1EA", background: P.ink, padding: "16px 30px", borderRadius: 999 }}>lumeo.technology</span>
          <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 30, color: P.ink, background: P.white, boxShadow: `inset 0 0 0 2px ${P.lime}`, padding: "16px 30px", borderRadius: 999 }}>idlex.network</span>
        </div>
        <div style={up(62)}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 14, padding: "6px 22px 6px 6px", borderRadius: 999, background: P.white, boxShadow: `inset 0 0 0 1.5px ${P.hair}` }}>
            <span style={{ padding: "6px 14px", borderRadius: 999, backgroundImage: SUNSET, fontFamily: MONO, fontWeight: 500, fontSize: 20, letterSpacing: "0.12em", color: P.white }}>CA</span>
            <span style={{ fontFamily: MONO, fontSize: 22, color: P.ink }}>{CA}</span>
          </span>
        </div>
      </div>
      <div style={{ position: "absolute", left: 1400, top: 560, transform: `scale(${pop(f, fps, 40, 11)}) rotate(${8 + Math.sin(f / 30) * 2}deg)` }}>
        <RingBadge size={400} spin={f * 0.6}><Mark size={130} /></RingBadge>
      </div>
      <div style={{ position: "absolute", left: 1430, top: 250, transform: `scale(${pop(f, fps, 48, 11)}) rotate(${-6 + Math.sin(f / 26) * 1.5}deg)` }}>
        <div style={{ ...CARD, borderRadius: 26, padding: "22px 30px", display: "flex", alignItems: "center", gap: 18 }}>
          <IdlexDot size={70} />
          <div>
            <div style={{ fontFamily: MONO, fontSize: 17, letterSpacing: "0.2em", color: P.muted }}>BACKGROUNDS</div>
            <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 42, letterSpacing: "-0.03em", color: P.ink, lineHeight: 1.05 }}>sd15 on Idlex</div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- timeline ---------- */

export const BADGE_FPS = 30;
const BEATS = [110, 110, 120, 110, 150, 160];
const starts = BEATS.reduce<number[]>((a, _, i) => [...a, i ? a[i - 1] + BEATS[i - 1] : 0], []);
export const BADGE_FRAMES = starts[starts.length - 1] + BEATS[BEATS.length - 1];
/** Frames for stills: the same-team badge, the stats card counted up, the end card settled. */
export const BADGE_STILLS = { team: starts[1] + 60, stats: starts[4] + 110, end: BADGE_FRAMES - 10 };

export type BadgeProps = { colors: string[]; spec: CardSpec };

export const LumeoXIdlexBadges: React.FC<BadgeProps> = ({ colors, spec }) => {
  const beats = [<LockupBeat key="l" />, <SameTeamBeat key="s" />, <KitBeat key="k" colors={colors} />, <StampBeat key="r" />, <StatsBeat key="c" spec={spec} />, <EndBeat key="e" />];
  return (
    <AbsoluteFill>
      <PaperGrid />
      {beats.map((b, i) => <Sequence key={i} from={starts[i]} durationInFrames={BEATS[i]}>{b}</Sequence>)}
      <Wipe cuts={starts.slice(1)} />
    </AbsoluteFill>
  );
};

/** One stats card export on Lumeo's paper with its glows: wide for 16:9, tall for square and story. */
export const StatsBadgeStill: React.FC<{ spec: CardSpec; format: string }> = ({ spec, format }) => {
  const wide = format === "post-16x9";
  return (
    <AbsoluteFill style={{ background: `${GLOW}, ${P.paper}`, alignItems: "center", justifyContent: "center" }}>
      <div style={wide ? { width: 1720, height: 920 } : format === "square" ? { width: 760, height: 990 } : { width: 960, height: 1250 }}>
        <StatsBadge spec={spec} wide={wide} />
      </div>
    </AbsoluteFill>
  );
};
