import React from "react";
import { AbsoluteFill, interpolate, interpolateColors, random, useCurrentFrame } from "remotion";
import { Burst, C, MONO, TEXT, io } from "./Ad";

/**
 * Update 40, your own rules as a seventh check, as an animated explainer in the dark pixel look the owner picked on
 * 12 Dec: a near-black grid of squares that flicker, white isometric line art with small lights in the sunset, mono
 * labels, dark UI cards, sunset pills, a diagonal pixel sweep between scenes, one subtitle sentence at a time that
 * settles out of scrambled letters, and the mark alone at the end with the URL and the CA chip. No sound.
 * Everything shown is what Studio does (the sample sentence "Weekend update: v2 sends exports to the moon", the reasons
 * as Studio words them).
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const BG = "#0F0E0D";
const LINE = "rgba(255,255,255,.86)";
const DIM = "rgba(244,241,234,.46)";
const SUN = [C.amber, C.ember, C.rose, C.violet];
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const sunAt = (t: number) => interpolateColors(Math.max(0, Math.min(1, t)), [0, 0.34, 0.68, 1], SUN);

/** Scene windows in frames; each fades over 14 frames at both ends. */
const SC = { kit: [0, 330], checks: [322, 548], fix: [548, 790], saved: [782, 912], end: [904, 1050] } as const;
const SWEEPS = [[300, 352], [760, 812], [884, 936]] as const;
export const UPDATE_40_PIXEL_FRAMES = 1050;

const SUBS: [number, number, string][] = [
  [0, 140, "Every Lumeo post passes six brand checks."],
  [146, 232, "Now your team can add its own rules."],
  [238, 318, "Banned words, a line every post carries, a handle, a logo size."],
  [338, 438, "Every post runs them as a seventh check."],
  [444, 544, "If one fails, it tells you why."],
  [556, 660, "Banned words get flagged. The new word is yours."],
  [666, 780, "Auto-fix adds the missing line and grows a small logo."],
  [796, 900, "The rules are saved with your kit."],
  [918, 1050, "Your rules, on every post."],
];

// ---------- background and transitions ----------

const CELL = 48;
const COLS = Math.ceil(1920 / CELL);
const ROWS = Math.ceil(1080 / CELL);

/** The square grid; a few squares glow and fade, a soft warm light sits off-center. */
const Grid: React.FC<{ f: number }> = ({ f }) => (
  <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
    <defs>
      <radialGradient id="g40-glow" cx="58%" cy="40%" r="60%"><stop offset="0" stopColor="#2A2320" /><stop offset="1" stopColor={BG} /></radialGradient>
    </defs>
    <rect width={1920} height={1080} fill="url(#g40-glow)" />
    {Array.from({ length: COLS * ROWS }, (_, n) => {
      const i = n % COLS, j = Math.floor(n / COLS);
      const r = random(`c${n}`);
      const lit = r > 0.94 ? Math.max(0, Math.sin((f / 30) * (0.6 + r) + r * 40)) : 0;
      const tint = random(`t${n}`) > 0.75 ? sunAt(random(`h${n}`)) : "#F4F1EA";
      return (
        <rect key={n} x={i * CELL + 4} y={j * CELL + 4} width={CELL - 8} height={CELL - 8} rx={2}
          fill={lit > 0 ? tint : "#FFFFFF"} opacity={lit > 0 ? 0.03 + lit * 0.1 : 0.022} />
      );
    })}
  </svg>
);

/** A diagonal band of sunset squares that sweeps from the lower left to the upper right over [a, b]. */
const Sweep: React.FC<{ f: number; a: number; b: number }> = ({ f, a, b }) => {
  if (f < a || f > b) return null;
  const p = (f - a) / (b - a);
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
      {Array.from({ length: COLS * ROWS }, (_, n) => {
        const i = n % COLS, j = Math.floor(n / COLS);
        const diag = (i / COLS + (1 - j / ROWS)) / 2;
        const k = Math.max(0, Math.min(1, p * 2.4 - diag * 1.4 + (random(`w${n}`) - 0.5) * 0.12));
        const s = Math.sin(k * Math.PI);
        if (s <= 0.02) return null;
        const size = (CELL - 6) * s;
        return <rect key={n} x={i * CELL + (CELL - size) / 2} y={j * CELL + (CELL - size) / 2} width={size} height={size} rx={2} fill={sunAt(i / COLS)} opacity={0.92} />;
      })}
    </svg>
  );
};

// ---------- type ----------

const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&*+=<>/";
/** One sentence at the bottom; each letter shows scrambled for a few frames, then settles, left to right. */
const Subtitle: React.FC<{ f: number }> = ({ f }) => {
  const cur = SUBS.find(([a, b]) => f >= a && f < b);
  if (!cur) return null;
  const [a, b, text] = cur;
  const t = f - a;
  const out = io(f, b - 8, b);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 930, textAlign: "center", fontFamily: TEXT, fontWeight: 500, fontSize: 46, letterSpacing: "-0.01em", color: "#FFFFFF", opacity: 1 - out }}>
      {[...text].map((ch, i) => {
        const start = a === 0 ? -99 : i * 0.55;
        if (t < start) return <span key={i} style={{ opacity: 0 }}>{ch}</span>;
        const settled = t >= start + 7 || ch === " ";
        return <span key={i} style={{ opacity: settled ? 1 : 0.75 }}>{settled ? ch : GLYPHS[Math.floor(random(`${a}-${i}-${Math.floor(t / 2)}`) * GLYPHS.length)]}</span>;
      })}
    </div>
  );
};

const Mono: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <span style={{ fontFamily: MONO, fontSize: 15, letterSpacing: "0.14em", textTransform: "uppercase", color: DIM, ...style }}>{children}</span>
);

const Pill: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ display: "inline-block", padding: "7px 16px", borderRadius: 99, background: SUNSET, fontFamily: MONO, fontSize: 15, fontWeight: 500, letterSpacing: "0.12em", textTransform: "uppercase", color: "#160E0B", ...style }}>{children}</div>
);

/** Typed text with a caret, `per` frames a letter from frame `a`. */
const typed = (f: number, a: number, text: string, per = 1.6) => text.slice(0, Math.max(0, Math.min(text.length, Math.floor((f - a) / per))));
const Caret: React.FC<{ on: boolean }> = ({ on }) => <span style={{ display: "inline-block", width: 2, height: "1.05em", marginLeft: 2, marginRight: -4, verticalAlign: "-0.15em", background: on ? C.ember : "transparent" }} />;

// ---------- isometric line art ----------

const COS = Math.cos(Math.PI / 6), SIN = 0.5;
type P = [number, number, number];
const iso = (o: [number, number], [x, y, z]: P) => `${o[0] + (x - y) * COS},${o[1] + (x + y) * SIN - z}`;
const poly = (o: [number, number], pts: P[]) => pts.map((p) => iso(o, p)).join(" ");

/**
 * A box in line art: `o` is the screen point of its back corner on the floor. `draw` 0..1 traces the outline in.
 * `lights` small squares on its right face, lit from the left in the sunset; `vents` lines on its left face.
 */
const IsoBox: React.FC<{ o: [number, number]; w: number; d: number; h: number; draw?: number; lights?: number; lit?: number; vents?: boolean; glow?: number }> = ({ o, w, d, h, draw = 1, lights = 0, lit = 1, vents, glow = 0 }) => {
  const dash = { pathLength: 1, strokeDasharray: 1, strokeDashoffset: 1 - draw } as const;
  const faces: [P[], string][] = [
    [[[0, d, 0], [w, d, 0], [w, d, h], [0, d, h]], "#141211"],
    [[[w, 0, 0], [w, d, 0], [w, d, h], [w, 0, h]], "#181514"],
    [[[0, 0, h], [w, 0, h], [w, d, h], [0, d, h]], glow > 0 ? interpolateColors(glow, [0, 1], ["#1C1918", "#3A2219"]) : "#1C1918"],
  ];
  return (
    <g>
      {faces.map(([pts, fill], n) => <polygon key={n} points={poly(o, pts)} fill={fill} fillOpacity={draw} stroke={LINE} strokeWidth={2} strokeLinejoin="round" {...dash} />)}
      {vents && Array.from({ length: 6 }, (_, k) => {
        const z = h * (0.3 + k * 0.08);
        return <polyline key={k} points={poly(o, [[w * 0.08, d, z], [w * 0.34, d, z]])} stroke={LINE} strokeWidth={1.5} opacity={draw} fill="none" />;
      })}
      {Array.from({ length: lights }, (_, k) => {
        const y0 = d * 0.16 + k * ((d * 0.68) / lights), s = (d * 0.68) / lights - 6, z = h * 0.42;
        const on = Math.max(0, Math.min(1, lit * lights - k));
        return <polygon key={k} points={poly(o, [[w, y0, z], [w, y0 + s, z], [w, y0 + s, z + s * 0.8], [w, y0, z + s * 0.8]])} fill={on > 0 ? sunAt(k / Math.max(1, lights - 1)) : "transparent"} fillOpacity={on} stroke={LINE} strokeWidth={1} opacity={draw} />;
      })}
    </g>
  );
};

const Dashed: React.FC<{ from: [number, number]; to: [number, number]; p: number; bend?: number }> = ({ from, to, p, bend = 60 }) => {
  const mx = (from[0] + to[0]) / 2, my = (from[1] + to[1]) / 2 + bend;
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
      <path d={`M${from[0]},${from[1]} Q${mx},${my} ${to[0]},${to[1]}`} fill="none" stroke="rgba(255,255,255,.5)" strokeWidth={2} strokeDasharray="5 9" pathLength={1000}
        style={{ strokeDashoffset: 0, clipPath: `inset(0 ${(1 - p) * 100}% 0 0)` }} />
    </svg>
  );
};

const Label: React.FC<{ x: number; y: number; children: React.ReactNode; o?: number }> = ({ x, y, children, o = 1 }) => (
  <div style={{ position: "absolute", left: x - 200, width: 400, top: y, textAlign: "center", opacity: o }}><Mono style={{ color: "rgba(244,241,234,.7)" }}>{children}</Mono></div>
);

const Card: React.FC<{ x: number; y: number; w: number; h?: number; left: string; right?: string; children: React.ReactNode; o?: number; lift?: number }> = ({ x, y, w, h, left, right, children, o = 1, lift = 0 }) => (
  <div style={{ position: "absolute", left: x, top: y + lift, width: w, height: h, opacity: o, borderRadius: 16, background: "rgba(24,21,20,.92)", boxShadow: "0 0 0 1px rgba(255,255,255,.1), 0 40px 90px -30px rgba(0,0,0,.8)", padding: "22px 26px", boxSizing: "border-box" }}>
    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 18 }}><Mono>{left}</Mono>{right && <Mono>{right}</Mono>}</div>
    {children}
  </div>
);

const fade = (f: number, [a, b]: readonly [number, number]) => Math.min(io(f, a, a + 14), 1 - io(f, b - 14, b));

// ---------- scenes ----------

/** The kit box and a post with its six checks; then the rules form fills in and a seventh light turns on. */
const KitScene: React.FC<{ f: number }> = ({ f }) => {
  const six = io(f, 18, 110);
  const form = io(f, 150, 176);
  const shift = io(f, 140, 176);
  const seventh = io(f, 300, 318);
  const fields: [string, string, number][] = [
    ["Banned words", "moon, guaranteed, 100x", 186],
    ["Line every post carries", "Not financial advice", 226],
    ["Handle to mention", "@yourteam", 262],
    ["Logo min. width", "12 %", 284],
  ];
  const boxX = interpolate(shift, [0, 1], [560, 1250]);
  return (
    <AbsoluteFill>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <IsoBox o={[boxX, 300]} w={230} d={230} h={150} lights={7} lit={(six * 6 + seventh) / 7} vents glow={seventh} />
      </svg>
      <Label x={boxX} y={640}>Brand kit</Label>
      {/* The post and its six checks, before the rules come in. */}
      <div style={{ opacity: 1 - shift }}>
        <Dashed from={[boxX + 200, 480]} to={[1150, 470]} p={io(f, 10, 50)} bend={50} />
        <div style={{ position: "absolute", left: 1170, top: 330, width: 330, height: 186, borderRadius: 10, boxShadow: `0 0 0 2px ${LINE}`, background: "#141211", padding: 22, boxSizing: "border-box" }}>
          <div style={{ width: 26 }}><Burst size={26} /></div>
          <div style={{ marginTop: 22, fontFamily: TEXT, fontWeight: 600, fontSize: 30, color: "#fff", lineHeight: 1 }}>Weekend update</div>
          <div style={{ marginTop: 10, fontFamily: TEXT, fontSize: 15, color: DIM }}>v2 sends exports to the moon</div>
        </div>
        <div style={{ position: "absolute", left: 1530, top: 330, display: "grid", gap: 8 }}>
          {Array.from({ length: 6 }, (_, k) => {
            const on = Math.max(0, Math.min(1, six * 6 - k));
            return <div key={k} style={{ width: 24, height: 24, borderRadius: 4, boxShadow: `0 0 0 1.5px ${LINE}`, background: on > 0 ? C.green : "transparent", opacity: 0.35 + on * 0.65 }} />;
          })}
        </div>
        <Label x={1335} y={640}>Six checks</Label>
      </div>
      {/* The rules form, like the one next to the kit in Studio. */}
      <Card x={230} y={200} w={720} left="Brand kit · Lumeo sample" right="Your rules" o={form} lift={(1 - form) * 30}>
        <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 34, color: "#fff", marginBottom: 20 }}>Your rules</div>
        {fields.map(([label, value, at]) => {
          const typing = f >= at && f < at + value.length * 1.6 + 6;
          return (
            <div key={label} style={{ marginBottom: 14 }}>
              <div style={{ fontFamily: TEXT, fontSize: 17, color: DIM, marginBottom: 6 }}>{label}</div>
              <div style={{ height: 46, borderRadius: 8, background: "rgba(255,255,255,.04)", boxShadow: `0 0 0 1.5px ${typing ? C.ember : "rgba(255,255,255,.14)"}`, padding: "0 14px", display: "flex", alignItems: "center", fontFamily: TEXT, fontSize: 21, color: "#fff" }}>
                {typed(f, at, value)}<Caret on={typing && Math.floor(f / 8) % 2 === 0} />
              </div>
            </div>
          );
        })}
      </Card>
      <div style={{ position: "absolute", left: 1250 - 170, top: 690, width: 340, textAlign: "center", opacity: seventh }}><Pill>7th check on</Pill></div>
    </AbsoluteFill>
  );
};

const CHECKS = ["Logo integrity", "Clear space", "Color accuracy", "Text contrast", "Safe area", "Text limits", "Own rules"];

/** The post, its seven checks and the reasons; then the word is changed by hand and Auto-fix adds the line. */
const PostScene: React.FC<{ f: number; fixing: boolean }> = ({ f, fixing }) => {
  const enter = io(f, SC.checks[0] + 8, SC.checks[0] + 40);
  const fail = io(f, 430, 452);
  // The writer swaps the banned word (frames 570..640), then Auto-fix adds the line and grows the logo (680..730).
  const strike = io(f, 572, 590);
  const retype = typed(f, 596, "every channel", 1.8);
  const fixed = io(f, 690, 712);
  const line = typed(f, 690, "Not financial advice", 1.4);
  const pass = fixing ? io(f, 726, 740) : 0;
  const logo = interpolate(fixed, [0, 1], [34, 52]);
  const reasons = [
    { text: 'uses "moon", which this kit bans', gone: strike },
    { text: 'the line "Not financial advice" is missing', gone: fixed },
  ];
  const score = pass > 0.5 ? 7 : 6;
  return (
    <AbsoluteFill>
      <Card x={190} y={150} w={560} left="Stack layout" right="Checks" o={enter} lift={(1 - enter) * 30}>
        <div style={{ fontFamily: MONO, fontSize: 96, fontWeight: 500, color: pass > 0.5 ? C.green : "#fff", lineHeight: 1, marginBottom: 22 }}>{score}/7</div>
        {CHECKS.map((c, k) => {
          const own = k === 6;
          const ok = !own || pass > 0.5;
          const show = io(f, SC.checks[0] + 20 + k * 6, SC.checks[0] + 32 + k * 6);
          return (
            <div key={c} style={{ display: "flex", alignItems: "center", gap: 14, height: 40, opacity: show, fontFamily: TEXT, fontSize: 22, color: own ? "#fff" : "rgba(244,241,234,.8)" }}>
              <div style={{ width: 20, height: 20, borderRadius: 4, background: ok ? C.green : "#FF4D4D", opacity: own && !ok ? 0.5 + fail * 0.5 : 1 }} />
              <span style={{ fontWeight: own ? 600 : 500 }}>{c}</span>
              {own && <Mono style={{ marginLeft: "auto", color: ok ? C.green : "#FF8A80" }}>{ok ? "pass" : "fail"}</Mono>}
            </div>
          );
        })}
      </Card>
      {/* The post as it would export, with the banned word marked. */}
      <div style={{ position: "absolute", left: 860, top: 150, width: 860, opacity: enter, transform: `translateY(${(1 - enter) * 30}px)` }}>
        <Mono>Post image · 1600 × 900</Mono>
        <div style={{ marginTop: 14, width: 860, height: 484, borderRadius: 14, overflow: "hidden", position: "relative", boxShadow: `0 0 0 2px ${LINE}`, background: "radial-gradient(120% 120% at 100% 30%, #B4502A 0%, #3A1D14 35%, #141110 62%)" }}>
          <div style={{ position: "absolute", left: 56, top: 50 }}><Burst size={logo} /></div>
          <div style={{ position: "absolute", left: 56, top: 186, width: 40, height: 4, background: C.ember }} />
          <div style={{ position: "absolute", left: 56, top: 206, fontFamily: TEXT, fontWeight: 600, fontSize: 92, letterSpacing: "-0.03em", lineHeight: 1, color: "#F4F1EA" }}>Weekend update</div>
          <div style={{ position: "absolute", left: 56, top: 330, fontFamily: TEXT, fontWeight: 500, fontSize: 26, color: "#F4F1EA", whiteSpace: "nowrap" }}>
            v2 sends exports to{" "}
            <span style={{ position: "relative", display: "inline-block" }}>
              {retype ? <span>{retype}<Caret on={f < 630 && Math.floor(f / 8) % 2 === 0} /></span> : <span style={{ opacity: 1 - strike * 0.6, textDecoration: strike > 0.5 ? "line-through" : undefined }}>the moon</span>}
              {!retype && <span style={{ position: "absolute", inset: "-6px -10px", borderRadius: 6, boxShadow: `0 0 0 2.5px #FF4D4D`, opacity: fail * (1 - strike) }} />}
            </span>
            {line && <span>. {line}<Caret on={f < 726 && Math.floor(f / 8) % 2 === 0} /></span>}
          </div>
        </div>
        {/* The reasons, worded as Studio words them. */}
        <div style={{ marginTop: 26, display: "grid", gap: 10, opacity: fail * (1 - pass) }}>
          {reasons.map((r) => (
            <div key={r.text} style={{ fontFamily: MONO, fontSize: 21, color: interpolateColors(r.gone, [0, 1], ["#FF8A80", "rgba(244,241,234,.35)"]), textDecoration: r.gone > 0.5 ? "line-through" : undefined }}>× {r.text}</div>
          ))}
        </div>
        <div style={{ position: "absolute", top: 650, left: 0, opacity: pass }}><Mono style={{ color: C.green, fontSize: 21, letterSpacing: "0.06em", textTransform: "none" }}>✓ no banned words, "Not financial advice" included</Mono></div>
      </div>
      <div style={{ position: "absolute", left: 190, top: 790 }}>
        {!fixing && <Pill style={{ opacity: fail }}>Pass or fail, with the reason</Pill>}
        {fixing && <Pill style={{ opacity: io(f, 560, 576) * (1 - io(f, 664, 676)), position: "absolute", whiteSpace: "nowrap" }}>Flagged, never rewritten</Pill>}
        {fixing && <Pill style={{ opacity: io(f, 676, 690), position: "absolute", whiteSpace: "nowrap" }}>Auto-fix</Pill>}
      </div>
    </AbsoluteFill>
  );
};

/** The kit box with the rules going to the three places a kit is kept. */
const SavedScene: React.FC<{ f: number }> = ({ f }) => {
  const a = SC.saved[0];
  const spots: [number, string][] = [[520, "This browser"], [960, "Kit file"], [1400, "Your workspace"]];
  return (
    <AbsoluteFill>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <IsoBox o={[960, 150]} w={190} d={190} h={120} lights={7} lit={1} vents glow={1} draw={io(f, a + 4, a + 30)} />
        {spots.map(([x], k) => <IsoBox key={x} o={[x, 600]} w={110} d={110} h={60} draw={io(f, a + 30 + k * 10, a + 56 + k * 10)} lights={3} lit={io(f, a + 70 + k * 10, a + 90 + k * 10)} />)}
      </svg>
      {spots.map(([x, label], k) => (
        <React.Fragment key={x}>
          <Dashed from={[960, 352]} to={[x, 560]} p={io(f, a + 40 + k * 10, a + 70 + k * 10)} bend={-20} />
          <Label x={x} y={830} o={io(f, a + 50 + k * 10, a + 66 + k * 10)}>{label}</Label>
        </React.Fragment>
      ))}
    </AbsoluteFill>
  );
};

/** The mark alone, then the URL pill and the CA chip. */
const EndScene: React.FC<{ f: number }> = ({ f }) => {
  const a = SC.end[0];
  const rest = io(f, a + 50, a + 74);
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <div style={{ position: "absolute", top: 250 }}><Burst size={300} grow={io(f, a + 20, a + 60)} spin={(f - a) * 0.08} /></div>
      <div style={{ position: "absolute", top: 640, display: "flex", flexDirection: "column", alignItems: "center", gap: 18, opacity: rest, transform: `translateY(${(1 - rest) * 16}px)` }}>
        <div style={{ padding: "12px 24px", borderRadius: 12, background: "#F4F1EA", fontFamily: MONO, fontSize: 28, fontWeight: 500, color: "#141211" }}>lumeo.technology/studio</div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 16px 8px 8px", borderRadius: 99, boxShadow: "0 0 0 1px rgba(255,255,255,.16)", background: "rgba(255,255,255,.04)" }}>
          <span style={{ padding: "4px 10px", borderRadius: 99, background: SUNSET, fontFamily: MONO, fontSize: 15, fontWeight: 500, color: "#160E0B" }}>CA</span>
          <span style={{ fontFamily: MONO, fontSize: 19, color: "rgba(244,241,234,.8)" }}>{CA}</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const Update40Pixel: React.FC = () => {
  const f = useCurrentFrame();
  const on = (w: readonly [number, number]) => f >= w[0] && f < w[1];
  return (
    <AbsoluteFill style={{ background: BG }}>
      <Grid f={f} />
      {on(SC.kit) && <div style={{ position: "absolute", inset: 0, opacity: 1 - io(f, SC.kit[1] - 14, SC.kit[1]) }}><KitScene f={f} /></div>}
      {(on(SC.checks) || on(SC.fix)) && <div style={{ position: "absolute", inset: 0, opacity: Math.min(io(f, SC.checks[0], SC.checks[0] + 14), 1 - io(f, SC.fix[1] - 14, SC.fix[1])) }}><PostScene f={f} fixing={f >= SC.fix[0]} /></div>}
      {on(SC.saved) && <div style={{ position: "absolute", inset: 0, opacity: fade(f, SC.saved) }}><SavedScene f={f} /></div>}
      {on(SC.end) && <div style={{ position: "absolute", inset: 0, opacity: io(f, SC.end[0], SC.end[0] + 14) }}><EndScene f={f} /></div>}
      <div style={{ position: "absolute", left: 64, top: 52, display: "flex", alignItems: "center", gap: 12, opacity: 1 - io(f, SC.end[0], SC.end[0] + 14) }}>
        <Burst size={26} /><Mono style={{ color: "rgba(244,241,234,.75)" }}>Lumeo · Update 40 · Your rules</Mono>
      </div>
      {SWEEPS.map(([a, b]) => <Sweep key={a} f={f} a={a} b={b} />)}
      <Subtitle f={f} />
    </AbsoluteFill>
  );
};
