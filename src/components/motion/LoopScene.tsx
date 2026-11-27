"use client";

import { interpolate, useCurrentFrame } from "remotion";

/**
 * Remotion scene: the planned flywheel as a ring. Jobs travel clockwise past four stops (post, job, earn, repeat);
 * each stop lights up as a job passes. Seamless loop. An illustration of the design: the dots are not a count of
 * anything, and no network is connected.
 */

export const LOOP_SIZE = 720;
export const LOOP_FRAMES = 360;

const C = LOOP_SIZE / 2, R = 248;
const STOPS = ["post", "job", "earn", "repeat"] as const;
const WORDS = ["more posts", "more jobs", "more GPUs earning", "more posts"];
const SUNSET = ["#FFB627", "#FF6B35", "#E0348C", "#7B3FE4"];
const MONO = "var(--font-jetbrains), monospace";
const DISPLAY = "var(--font-display), sans-serif";
const N = 9;

const angleOf = (i: number) => -Math.PI / 2 + (i * Math.PI) / 2; // top, right, bottom, left
const at = (a: number, r = R) => ({ x: C + Math.cos(a) * r, y: C + Math.sin(a) * r });
const wrap = (a: number) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);

export function LoopScene() {
  const frame = useCurrentFrame();
  const turn = (frame / LOOP_FRAMES) * 2 * Math.PI;
  const dots = Array.from({ length: N }, (_, i) => wrap(turn * 2 + (i * 2 * Math.PI) / N - Math.PI / 2));

  // the word in the middle changes every quarter turn, in step with the stops
  const q = LOOP_FRAMES / 4;
  const wi = Math.floor(frame / q) % 4;
  const wt = (frame % q) / q;
  const wordOp = interpolate(wt, [0, 0.12, 0.85, 1], [0, 1, 1, 0]);
  const wordY = interpolate(wt, [0, 0.12], [14, 0], { extrapolateRight: "clamp" });

  return (
    <svg viewBox={`0 0 ${LOOP_SIZE} ${LOOP_SIZE}`} width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" style={{ display: "block" }}>
      <defs>
        <radialGradient id="lp-core"><stop offset="0" stopColor="#FF6B35" stopOpacity={0.22} /><stop offset="1" stopColor="#FF6B35" stopOpacity={0} /></radialGradient>
        <linearGradient id="lp-ring" x1="0" y1="0" x2="1" y2="1">
          {SUNSET.map((c, i) => <stop key={c} offset={i / 3} stopColor={c} />)}
        </linearGradient>
      </defs>
      <circle cx={C} cy={C} r={R * 0.78} fill="url(#lp-core)" />
      <circle cx={C} cy={C} r={R} fill="none" stroke="#F4F1EA" strokeOpacity={0.08} strokeWidth={34} />
      <circle cx={C} cy={C} r={R} fill="none" stroke="url(#lp-ring)" strokeOpacity={0.55} strokeWidth={2} strokeDasharray="3 14" strokeDashoffset={-frame * 0.85} strokeLinecap="round" />

      {/* jobs on the ring, each with a short trail */}
      {dots.map((a, i) => (
        <g key={i}>
          {[0.09, 0.06, 0.03].map((d, j) => {
            const p = at(a - d);
            return <circle key={j} cx={p.x} cy={p.y} r={4 + j * 1.5} fill={SUNSET[i % 4]} fillOpacity={0.12 + j * 0.12} />;
          })}
          {(() => { const p = at(a); return <circle cx={p.x} cy={p.y} r={8} fill={SUNSET[i % 4]} />; })()}
        </g>
      ))}

      {/* the four stops light up as a job passes */}
      {STOPS.map((s, i) => {
        const a = wrap(angleOf(i));
        const near = Math.min(...dots.map((d) => { const diff = Math.abs(d - a); return Math.min(diff, 2 * Math.PI - diff); }));
        const glow = interpolate(near, [0, 0.35], [1, 0], { extrapolateRight: "clamp" });
        const p = at(angleOf(i));
        return (
          <g key={s} transform={`translate(${p.x} ${p.y}) scale(${1 + glow * 0.1})`}>
            <circle r={62} fill="#FF6B35" fillOpacity={glow * 0.16} />
            <circle r={50} fill="#141211" stroke={glow > 0.2 ? "url(#lp-ring)" : "#F4F1EA"} strokeOpacity={0.25 + glow * 0.75} strokeWidth={2 + glow * 2} />
            <text y={-6} textAnchor="middle" fontSize={14} fill="#a29d95" style={{ fontFamily: MONO }}>0{i + 1}</text>
            <text y={18} textAnchor="middle" fontSize={21} fontWeight={700} fill="#F4F1EA" style={{ fontFamily: MONO }}>{s}</text>
          </g>
        );
      })}

      <text x={C} y={C - 22} textAnchor="middle" fontSize={15} letterSpacing="0.14em" fill="#a29d95" style={{ fontFamily: MONO }}>EVERY POST IS A JOB</text>
      <text x={C} y={C + 26 + wordY} textAnchor="middle" fontSize={wi === 2 ? 38 : 46} fontWeight={800} letterSpacing="-0.03em" fill="#F4F1EA" opacity={wordOp} style={{ fontFamily: DISPLAY }}>{WORDS[wi]}</text>
    </svg>
  );
}
