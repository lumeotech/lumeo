"use client";

import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

/**
 * Remotion scene: one post going through the pipeline, stage by stage. Browser (parse, plan), an idle GPU (render, 25
 * steps), the network (verify), the browser again (compose). A drawing of the design, not live data: the sentence,
 * the 25 steps and the check count match the real job and engine; nothing here is a measured number.
 */

export const FLOW_W = 1600;
export const FLOW_H = 440;
export const FLOW_FRAMES = 270;

const STAGES = [
  { key: "parse", where: "Browser", title: "Parse" },
  { key: "plan", where: "Browser", title: "Plan" },
  { key: "render", where: "Idle GPU", title: "Render" },
  { key: "verify", where: "Network", title: "Verify" },
  { key: "compose", where: "Browser", title: "Compose" },
] as const;

const START = 12, STEP = 46;
const NODE_W = 262, NODE_H = 250, Y = 70;
const xOf = (i: number) => 60 + i * 302;
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.33, 0, 0.2, 1);
const MONO = "var(--font-jetbrains), monospace";
const DISPLAY = "var(--font-display), sans-serif";
const TEXT = "var(--font-text), sans-serif";
const LINE = "$LUMEO is coming to Pons: CA incoming";

function Check({ x, y, s, color = "#34d399" }: { x: number; y: number; s: number; color?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle r={13} fill={color} fillOpacity={0.16} />
      <path d="M-6 0 L-2 4.5 L6.5 -4.5" fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

function Visual({ k, t, frame, x }: { k: (typeof STAGES)[number]["key"]; t: number; frame: number; x: number }) {
  const cx = x + NODE_W / 2, top = Y + 118;
  if (k === "parse") {
    const typed = Math.round(interpolate(t, [0, 0.45], [0, LINE.length], clamp));
    const split = interpolate(t, [0.5, 0.75], [0, 1], { ...clamp, easing: ease });
    return (
      <g>
        <text x={x + 20} y={top + 22} fontSize={17} fill="#F4F1EA" fillOpacity={1 - split * 0.7} style={{ fontFamily: TEXT }}>
          {LINE.slice(0, Math.min(typed, 20))}
          <tspan x={x + 20} dy={22}>{LINE.slice(20, typed)}</tspan>
        </text>
        <g opacity={split} transform={`translate(0 ${(1 - split) * 10})`}>
          <rect x={x + 20} y={top + 62} width={128} height={30} rx={15} fill="#FF6B35" fillOpacity={0.18} />
          <text x={x + 34} y={top + 82} fontSize={14} fill="#ffb38f" style={{ fontFamily: MONO }}>headline</text>
          <rect x={x + 156} y={top + 62} width={88} height={30} rx={15} fill="#7B3FE4" fillOpacity={0.25} />
          <text x={x + 168} y={top + 82} fontSize={14} fill="#c4a8ff" style={{ fontFamily: MONO }}>support</text>
        </g>
      </g>
    );
  }
  if (k === "plan") {
    const p = interpolate(t, [0.05, 0.7], [0, 1], { ...clamp, easing: ease });
    const box = (sx: number, sy: number, tx: number, ty: number, w: number, h: number, c: string) => (
      <rect x={x + 20 + (sx + (tx - sx) * p)} y={top + (sy + (ty - sy) * p)} width={w} height={h} rx={4} fill={c} />
    );
    return (
      <g>
        <rect x={x + 18} y={top - 2} width={NODE_W - 36} height={102} rx={8} fill="none" stroke="#22c55e" strokeOpacity={0.5 * p} strokeDasharray="6 5" />
        {box(150, 60, 10, 8, 26, 26, "#FF6B35")}
        {box(20, 70, 10, 44, 150, 18, "#F4F1EA")}
        {box(120, 4, 10, 70, 96, 10, "#a29d95")}
        {p > 0.98 && <Check x={x + NODE_W - 40} y={top + 20} s={1} />}
      </g>
    );
  }
  if (k === "render") {
    const steps = Math.round(interpolate(t, [0.05, 0.85], [1, 25], clamp));
    const clean = interpolate(t, [0.05, 0.85], [0, 1], clamp);
    return (
      <g>
        <defs>
          <radialGradient id="jf-glow" cx="0.85" cy="0.1" r="0.9">
            <stop offset="0" stopColor="#FF6B35" stopOpacity={0.9} />
            <stop offset="0.6" stopColor="#FF6B35" stopOpacity={0.1} />
            <stop offset="1" stopColor="#FF6B35" stopOpacity={0} />
          </radialGradient>
          <radialGradient id="jf-glow2" cx="0.2" cy="1" r="0.8">
            <stop offset="0" stopColor="#7B3FE4" stopOpacity={0.8} />
            <stop offset="1" stopColor="#7B3FE4" stopOpacity={0} />
          </radialGradient>
          <filter id="jf-noise" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency={0.75} numOctaves={2} seed={(frame % 6) + 1} />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <clipPath id="jf-clip"><rect x={x + 20} y={top} width={136} height={100} rx={8} /></clipPath>
        </defs>
        <g clipPath="url(#jf-clip)">
          <rect x={x + 20} y={top} width={136} height={100} fill="#0B0A0A" />
          <rect x={x + 20} y={top} width={136} height={100} fill="url(#jf-glow)" opacity={clean} />
          <rect x={x + 20} y={top} width={136} height={100} fill="url(#jf-glow2)" opacity={clean} />
          <rect x={x + 20} y={top} width={136} height={100} filter="url(#jf-noise)" opacity={1 - clean} />
        </g>
        <text x={x + 170} y={top + 30} fontSize={14} fill="#a29d95" style={{ fontFamily: MONO }}>step</text>
        <text x={x + 170} y={top + 60} fontSize={26} fontWeight={700} fill="#F4F1EA" style={{ fontFamily: MONO }}>{steps}<tspan fontSize={15} fill="#a29d95">/25</tspan></text>
        <text x={x + 170} y={top + 90} fontSize={14} fill="#a29d95" style={{ fontFamily: MONO }}>sdxl</text>
      </g>
    );
  }
  if (k === "verify") {
    const s = spring({ frame: frame - (START + 3 * STEP + 16), fps: 30, config: { damping: 11 } });
    return (
      <g>
        <g transform={`translate(${x + 62} ${top + 50})`}>
          <path d="M0 -40 L32 -28 L32 2 C32 24 16 38 0 44 C-16 38 -32 24 -32 2 L-32 -28 Z" fill="#34d399" fillOpacity={0.12} stroke="#34d399" strokeOpacity={0.6} strokeWidth={2} />
          <g transform={`scale(${s})`}><path d="M-12 2 L-3 11 L14 -8" fill="none" stroke="#34d399" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" /></g>
        </g>
        <text x={x + 116} y={top + 42} fontSize={18} fontWeight={600} fill="#F4F1EA" opacity={s} style={{ fontFamily: TEXT }}>verified</text>
        <text x={x + 116} y={top + 68} fontSize={14} fill="#a29d95" opacity={s} style={{ fontFamily: MONO }}>then paid</text>
      </g>
    );
  }
  // compose
  const p = interpolate(t, [0.05, 0.5], [0, 1], { ...clamp, easing: ease });
  const checks = Math.floor(interpolate(t, [0.45, 0.9], [0, 6], clamp));
  return (
    <g>
      <g opacity={p} transform={`translate(0 ${(1 - p) * 12})`}>
        <rect x={x + 20} y={top} width={150} height={50} rx={6} fill="#0B0A0A" stroke="#F4F1EA" strokeOpacity={0.15} />
        <rect x={x + 20} y={top} width={150} height={50} rx={6} fill="url(#jf-glow)" opacity={0.8} />
        <image href="/lumeo-icon.svg" x={x + 66} y={top + 6} width={10} height={10} />
        <rect x={x + 66} y={top + 20} width={66} height={8} rx={2} fill="#F4F1EA" />
        <rect x={x + 66} y={top + 33} width={42} height={5} rx={2} fill="#a29d95" />
      </g>
      <text x={x + 20} y={top + 84} fontSize={15} fill={checks === 6 ? "#34d399" : "#a29d95"} style={{ fontFamily: MONO }}>{checks}/6 checks pass</text>
      {checks === 6 && <Check x={x + NODE_W - 40} y={top + 20} s={1} />}
    </g>
  );
}

export function JobFlowScene() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const active = Math.floor((frame - START) / STEP);
  const fadeOut = interpolate(frame, [FLOW_FRAMES - 22, FLOW_FRAMES - 2], [1, 0], clamp);

  // the packet travels along the track between nodes
  const k = Math.max(0, Math.min(STAGES.length - 1, active));
  const local = frame - (START + k * STEP);
  const travel = interpolate(local, [0, 12], [0, 1], { ...clamp, easing: ease });
  const px = k === 0 ? xOf(0) + NODE_W / 2 : xOf(k - 1) + NODE_W / 2 + (xOf(k) - xOf(k - 1)) * travel;
  const trackY = Y + NODE_H + 52;

  return (
    <svg viewBox={`0 0 ${FLOW_W} ${FLOW_H}`} width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" style={{ display: "block" }}>
      <defs>
        <linearGradient id="jf-sunset" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFB627" /><stop offset="0.34" stopColor="#FF6B35" /><stop offset="0.68" stopColor="#E0348C" /><stop offset="1" stopColor="#7B3FE4" />
        </linearGradient>
      </defs>
      <g opacity={fadeOut}>
        {/* track */}
        <line x1={xOf(0) + NODE_W / 2} y1={trackY} x2={xOf(4) + NODE_W / 2} y2={trackY} stroke="#F4F1EA" strokeOpacity={0.12} strokeWidth={3} strokeDasharray="2 10" strokeLinecap="round" />
        <line x1={xOf(0) + NODE_W / 2} y1={trackY} x2={px} y2={trackY} stroke="url(#jf-sunset)" strokeWidth={3} strokeLinecap="round" opacity={frame > START ? 1 : 0} />

        {STAGES.map((s, i) => {
          const x = xOf(i);
          const on = i === active;
          const done = i < active;
          const t = interpolate(frame, [START + i * STEP, START + (i + 1) * STEP], [0, 1], clamp);
          const pop = spring({ frame: frame - (START + i * STEP), fps, config: { damping: 14 } });
          const gpu = s.key === "render";
          return (
            <g key={s.key}>
              <rect x={x} y={Y} width={NODE_W} height={NODE_H} rx={22} fill="#141211" stroke={on ? "url(#jf-sunset)" : done ? "#34d399" : "#F4F1EA"} strokeOpacity={on ? 1 : done ? 0.35 : 0.1} strokeWidth={on ? 3 : 1.5} />
              {on && <rect x={x - 6} y={Y - 6} width={NODE_W + 12} height={NODE_H + 12} rx={26} fill="none" stroke="#FF6B35" strokeOpacity={0.18 * (1 - pop) + 0.06} strokeWidth={8} />}
              <rect x={x + 20} y={Y + 22} width={s.where.length * 9.6 + 22} height={26} rx={13} fill={gpu ? "url(#jf-sunset)" : "#F4F1EA"} fillOpacity={gpu ? 1 : 0.08} />
              <text x={x + 31} y={Y + 40} fontSize={13} letterSpacing="0.08em" fill={gpu ? "#fff" : "#a29d95"} style={{ fontFamily: MONO, textTransform: "uppercase" }}>{s.where.toUpperCase()}</text>
              <text x={x + NODE_W - 22} y={Y + 40} textAnchor="end" fontSize={14} fill="#a29d95" fillOpacity={0.7} style={{ fontFamily: MONO }}>0{i + 1}</text>
              <text x={x + 20} y={Y + 92} fontSize={34} fontWeight={800} letterSpacing="-0.03em" fill="#F4F1EA" fillOpacity={on || done ? 1 : 0.45} style={{ fontFamily: DISPLAY }}>{s.title}</text>
              {(on || done) && <Visual k={s.key} t={done ? 1 : t} frame={frame} x={x} />}
              <circle cx={x + NODE_W / 2} cy={trackY} r={on ? 9 : 7} fill={done ? "#34d399" : on ? "#FF6B35" : "#2a2623"} />
            </g>
          );
        })}

        {/* packet */}
        {frame >= START && (
          <g transform={`translate(${px} ${trackY})`}>
            <circle r={18} fill="#FF6B35" fillOpacity={0.18} />
            <circle r={9} fill="url(#jf-sunset)" />
            <rect x={-62} y={24} width={124} height={28} rx={14} fill="#0B0A0A" stroke="#F4F1EA" strokeOpacity={0.15} />
            <text y={43} textAnchor="middle" fontSize={13} fill="#F4F1EA" style={{ fontFamily: MONO }}>job · 1024×768</text>
          </g>
        )}
      </g>
    </svg>
  );
}
