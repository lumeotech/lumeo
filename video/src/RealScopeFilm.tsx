import React from "react";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY, MONO, TEXT, io } from "./Ad";
import { CoinShadow, pop } from "./Finish";
import { Coin, lin } from "./RealShared";
import takes from "./real-scope-takes.json";

/**
 * Logo in sound (/scope), from a real take of the page with a made-up kit, Mezzo, and the video the page saved
 * (scripts/record-real-scope.mjs). 15 s at 30 frames a second. Its look is an instrument bench: a machined dark steel
 * face with engraved lines, knobs and lamps under one hard light, and curved glass. Every beam the film draws itself goes
 * through the first samples of the WAV the page saved, and so does the cut: that sound's left channel sweeps down the
 * frame as a glowing line. The coin is the only 3D.
 */
const T = takes as unknown as { scope: Record<string, number>; mp4: { name: string }; hz: number; trip: number[] };
export const SCOPE_FRAMES = 450, SCOPE_CUTS = [0, 86, 236, 350], SWEEP = 16;
const N = T.trip.length / 2, LEFT = Array.from({ length: N }, (_, i) => T.trip[i * 2]), RIGHT = Array.from({ length: N }, (_, i) => T.trip[i * 2 + 1]);
const GREEN = "#3DFF8B", AMBER = "#FFB84A", ENGRAVED = "#C9D3DA";
const after = (f: number, at: number, k = 170, d = 15) => (f < at ? 0 : pop(f, at, 30, k, d));

/** The steel face: brushed sideways, two hard slabs of light, a milled line round the edge and a screw in each corner. */
const Steel: React.FC<{ f: number; children: React.ReactNode }> = ({ f, children }) => {
  const s = 380 + f * 1.6;
  return (
    <AbsoluteFill style={{ background: "repeating-linear-gradient(0deg, rgba(255,255,255,.028) 0 1px, rgba(0,0,0,.05) 1px 2px, transparent 2px 4px), linear-gradient(100deg, #2D343B 0%, #20262C 38%, #171B20 70%, #252B32 100%)" }}>
      <div style={{ position: "absolute", inset: 0, background: "rgba(214,232,245,.075)", clipPath: `polygon(${s}px 0, ${s + 330}px 0, ${s - 190}px 100%, ${s - 520}px 100%)` }} />
      <div style={{ position: "absolute", inset: 0, background: "rgba(214,232,245,.055)", clipPath: `polygon(${s + 400}px 0, ${s + 460}px 0, ${s - 60}px 100%, ${s - 120}px 100%)` }} />
      <div style={{ position: "absolute", inset: 18, borderRadius: 26, boxShadow: "inset 0 0 0 2px #0C0E11, inset 0 0 0 3px rgba(255,255,255,.17)" }} />
      {[[52, 52], [1868, 52], [52, 1028], [1868, 1028]].map(([x, y], i) => (
        <div key={i} style={{ position: "absolute", left: x - 13, top: y - 13, width: 26, height: 26, borderRadius: 99, background: "linear-gradient(135deg, #E8EEF2 0 18%, #8D979F 18% 60%, #3B4248 60%)", boxShadow: "0 0 0 3px #0E1114, 0 2px 3px #000" }}><div style={{ position: "absolute", left: 3, top: 11, width: 20, height: 4, background: "#15181B", transform: `rotate(${30 + i * 47}deg)` }} /></div>
      ))}
      {children}
    </AbsoluteFill>
  );
};
/** A curved screen set into the steel: a machined ring, dark glass, an engraved graticule and a hard reflection. */
const Glass: React.FC<{ x: number; y: number; w: number; h: number; color?: string; children: React.ReactNode }> = ({ x, y, w, h, color = GREEN, children }) => {
  const step = h / 8, cols = Math.floor(w / 2 / step), rgb = color === GREEN ? "61,255,139" : "255,184,74";
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, borderRadius: "46px / 40px", boxShadow: "0 0 0 3px #050607, 0 0 0 20px #3A424A, 0 0 0 21px #7F8B95, 0 0 0 24px #0A0C0E, 0 34px 60px rgba(0,0,0,.65)" }}>
      <div style={{ position: "absolute", inset: 0, borderRadius: "46px / 40px", overflow: "hidden", background: color === GREEN ? "#03150D" : "#170E03", boxShadow: "inset 0 0 0 2px rgba(255,255,255,.1), inset 0 18px 50px #000, inset 0 -8px 40px rgba(0,0,0,.8)" }}>
        <svg width={w} height={h} style={{ position: "absolute", inset: 0 }}>
          {Array.from({ length: cols * 2 + 1 }, (_, i) => <line key={`v${i}`} x1={w / 2 + (i - cols) * step} x2={w / 2 + (i - cols) * step} y1={0} y2={h} stroke={`rgba(${rgb},${i === cols ? 0.42 : 0.16})`} strokeWidth={1.5} />)}
          {Array.from({ length: 7 }, (_, i) => <line key={`h${i}`} x1={0} x2={w} y1={(i + 1) * step} y2={(i + 1) * step} stroke={`rgba(${rgb},${i === 3 ? 0.42 : 0.16})`} strokeWidth={1.5} />)}
          {Array.from({ length: cols * 10 + 1 }, (_, i) => { const px = w / 2 + (i - cols * 5) * step * 0.2; return <line key={`t${i}`} x1={px} x2={px} y1={h / 2 - 6} y2={h / 2 + 6} stroke={`rgba(${rgb},.42)`} strokeWidth={1.5} />; })}
        </svg>
        {children}
        <div style={{ position: "absolute", inset: 0, background: "rgba(225,255,240,.06)", clipPath: "polygon(54% 0, 74% 0, 44% 100%, 24% 100%)" }} />
        <div style={{ position: "absolute", inset: 0, background: "rgba(225,255,240,.045)", clipPath: "polygon(78% 0, 81% 0, 51% 100%, 48% 100%)" }} />
        <div style={{ position: "absolute", left: 40, right: 40, top: 10, height: 3, borderRadius: 9, background: "rgba(255,255,255,.35)" }} />
      </div>
    </div>
  );
};
/** The beam through the samples: x is the left channel, y the right one. `lit` of the trip is drawn, the newest part brightest. */
const Beam: React.FC<{ w: number; h: number; size: number; f: number; turn?: number; color?: string; lit?: number }> = ({ w, h, size, f, turn = 0, color = GREEN, lit = 1 }) => {
  const c = Math.cos(turn), z = Math.sin(turn), at = (i: number) => { const k = ((i % N) + N) % N, x = LEFT[k], y = -RIGHT[k]; return `${(w / 2 + (x * c - y * z) * size).toFixed(1)} ${(h / 2 + (x * z + y * c) * size).toFixed(1)}`; };
  const count = Math.max(2, Math.round(N * lit)), path = `M${Array.from({ length: count }, (_, i) => at(i)).join("L")}${lit >= 1 ? "Z" : ""}`, head = lit >= 1 ? Math.round(f * 21) : count - 1, tail = `M${Array.from({ length: Math.min(count, 90) }, (_, i) => at(head - i)).join("L")}`;
  return (
    <svg width={w} height={h} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
      <g fill="none" strokeLinejoin="round" strokeLinecap="round">
        <path d={path} stroke={color} strokeWidth={26} opacity={0.12} /><path d={path} stroke={color} strokeWidth={14} opacity={0.28} /><path d={path} stroke={color} strokeWidth={6} /><path d={path} stroke="#F2FFF7" strokeWidth={2.4} />
        <path d={tail} stroke="#FFFFFF" strokeWidth={7} opacity={0.9} />
      </g>
    </svg>
  );
};
const Knob: React.FC<{ x: number; y: number; size: number; turn: number; label: string }> = ({ x, y, size, turn, label }) => (
  <div style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size }}>
    <svg width={size * 1.5} height={size * 1.5} style={{ position: "absolute", left: -size / 4, top: -size / 4 }}>{Array.from({ length: 11 }, (_, i) => { const a = ((-140 + i * 28 - 90) * Math.PI) / 180, c = size * 0.75; return <line key={i} x1={c + Math.cos(a) * size * 0.58} y1={c + Math.sin(a) * size * 0.58} x2={c + Math.cos(a) * size * 0.68} y2={c + Math.sin(a) * size * 0.68} stroke={ENGRAVED} strokeWidth={3} />; })}</svg>
    <div style={{ position: "absolute", inset: 0, borderRadius: 999, background: "conic-gradient(from 20deg, #0D1013, #5F6A73 8%, #15191D 16%, #0D1013 30%, #7C8891 42%, #15191D 52%, #0D1013 66%, #4C565E 76%, #0D1013 88%)", boxShadow: "0 0 0 3px #07090A, 0 22px 30px rgba(0,0,0,.65), 0 3px 0 4px rgba(255,255,255,.12)" }} />
    <div style={{ position: "absolute", inset: size * 0.15, borderRadius: 999, background: "linear-gradient(135deg, #F2F6F8 0 12%, #A6B1B9 12% 46%, #7B868F 46% 72%, #4B545B 72%)", boxShadow: "inset 0 2px 0 #fff, 0 3px 6px rgba(0,0,0,.6)", transform: "rotate(0deg)" }} />
    <div style={{ position: "absolute", inset: 0, transform: `rotate(${turn}deg)` }}><div style={{ position: "absolute", left: size / 2 - 5, top: size * 0.04, width: 10, height: size * 0.32, borderRadius: 5, background: "#FF7A2F", boxShadow: "0 0 0 2px #0B0D0F" }} /></div>
    <div style={{ position: "absolute", left: -80, right: -80, top: size * 1.2, textAlign: "center", fontFamily: MONO, fontWeight: 500, fontSize: 26, letterSpacing: "0.08em", color: ENGRAVED, textShadow: "0 -1px 0 #000" }}>{label}</div>
  </div>
);
const Lamp: React.FC<{ x: number; y: number; on: boolean; label: string }> = ({ x, y, on, label }) => (
  <div style={{ position: "absolute", left: x, top: y, display: "flex", alignItems: "center", gap: 18, fontFamily: MONO, fontWeight: 500, fontSize: 30, letterSpacing: "0.06em", color: ENGRAVED, textShadow: "0 -1px 0 #000" }}>
    <div style={{ width: 30, height: 30, borderRadius: 99, background: on ? "radial-gradient(circle at 35% 30%, #FFFFFF 0 16%, #3DFF8B 17% 100%)" : "radial-gradient(circle at 35% 30%, #90A69A 0 16%, #183326 17% 100%)", boxShadow: `0 0 0 4px #0A0C0E, 0 0 0 5px rgba(255,255,255,.25)${on ? ", 0 0 22px rgba(61,255,139,.7)" : ""}` }} />{label}
  </div>
);
const Two: React.FC<{ f: number; lines: string[]; size: number; from?: number; second?: string }> = ({ f, lines, size, from = 0, second = GREEN }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.04, letterSpacing: "-0.04em", whiteSpace: "nowrap", textShadow: "0 3px 0 rgba(0,0,0,.55)" }}>
    {lines.map((l, k) => <div key={k} style={{ overflow: "hidden", paddingBottom: size * 0.1 }}><div style={{ color: k ? second : "#F6FAFB", transform: `translateY(${(1 - io(f, from + k * 5, from + k * 5 + 16)) * 115}%)` }}>{l}</div></div>)}
  </div>
);

/* 1. The question. */
const Opening: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <Steel f={f}>
      <Glass x={690} y={84} w={1130} h={590}><Beam w={1130} h={590} size={390} f={f + 8} /></Glass>
      <CoinShadow x={360} y={376} size={218} color="rgba(0,0,0,.6)" />
      <Coin x={360} y={376} size={218} turn={[0.18 + Math.sin(f / 24) * 0.05, -0.7 + f * 0.015]} warm="#F4FFF9" />
      <div style={{ position: "absolute", left: 100, top: 742 }}><Two f={f + 18} lines={["What does your logo sound like?", "A buzz that draws it."]} size={114} /></div>
    </Steel>
  );
};

/* 2. The real page: the motion and the beam's color change the sound and the picture together. */
const FROM = T.scope.scroll - 8, RATE = 1.6, onFilm = (mark: number, late: number) => (mark + late - FROM) / RATE;
const TURNS = onFilm(T.scope.rotate, 20), TINTS = onFilm(T.scope.color, 18);
const Page: React.FC = () => {
  const f = useCurrentFrame(), W = 1296, H = (W * 9) / 16, up = after(f, 0, 120, 18);
  return (
    <Steel f={f + 86}>
      <div style={{ position: "absolute", left: 92, top: 44 }}><Two f={f} from={4} lines={["Left moves the beam sideways.", "Right moves it up and down."]} size={80} /></div>
      <div style={{ position: "absolute", left: 96, top: 262 + (1 - up) * 70, width: W, height: H, borderRadius: 14, overflow: "hidden", boxShadow: "0 0 0 3px #050607, 0 0 0 18px #39414A, 0 0 0 19px #8A96A0, 0 0 0 22px #0A0C0E, 0 40px 70px rgba(0,0,0,.65)" }}>
        <OffthreadVideo src={staticFile("rec/real/scope.mp4")} trimBefore={FROM} playbackRate={RATE} muted style={{ width: "100%", height: "100%", display: "block" }} />
      </div>
      <Lamp x={1500} y={84} on label="XY MODE" /><Lamp x={1500} y={144} on={f > TURNS} label="ROTATE" />
      <Knob x={1642} y={392} size={210} turn={-20} label={`${T.hz} HZ`} />
      <Knob x={1642} y={778} size={210} turn={-110 + io(f, TURNS, TURNS + 14) * 120 + io(f, TINTS, TINTS + 14) * 60} label={f > TINTS ? "KIT COLOR" : f > TURNS ? "ROTATE" : "STILL"} />
    </Steel>
  );
};

/* 3. The video the page saved, as it is. */
const Saved: React.FC = () => {
  const f = useCurrentFrame(), W = 1456, H = (W * 9) / 16, up = after(f, 0, 120, 18);
  return (
    <Steel f={f + 236}>
      <div style={{ position: "absolute", left: (1920 - W) / 2, top: 70 + (1 - up) * 60, width: W, height: H, borderRadius: 34, overflow: "hidden", boxShadow: "0 0 0 3px #050607, 0 0 0 20px #39414A, 0 0 0 21px #8A96A0, 0 0 0 24px #0A0C0E, 0 40px 70px rgba(0,0,0,.65)" }}>
        <OffthreadVideo src={staticFile("rec/real/scope-saved.mp4")} muted style={{ width: "100%", height: "100%", display: "block", transform: "scale(1.012)" }} />
      </div>
      <div style={{ position: "absolute", left: (1920 - W) / 2 - 18, right: (1920 - W) / 2 - 18, top: 930, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <Two f={f} from={5} lines={["Save the WAV, or this video."]} size={78} />
        <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: AMBER, opacity: io(f, 14, 26) }}>{T.mp4.name}</div>
      </div>
    </Steel>
  );
};

/* 4. The end card. */
const End: React.FC = () => {
  const f = useCurrentFrame(), pill = after(f, 20);
  return (
    <Steel f={f + 350}>
      <Glass x={96} y={120} w={800} h={800}><Beam w={800} h={800} size={400} f={f} turn={-0.5 + io(f, 0, 70) * 0.5} lit={lin(f, 6, 34)} /></Glass>
      <CoinShadow x={1090} y={214} size={104} color="rgba(0,0,0,.6)" />
      <Coin x={1090} y={214} size={104} turn={[0.18, -0.55 + f * 0.014]} warm="#F4FFF9" />
      <div style={{ position: "absolute", left: 980, top: 356 }}><Two f={f} from={3} lines={["Your logo,", "as a sound."]} size={150} /></div>
      <div style={{ position: "absolute", left: 980, top: 730, opacity: Math.min(1, pill * 1.6), transform: `translateY(${(1 - pill) * 26}px)` }}>
        <div style={{ display: "inline-block", borderRadius: 18, padding: "20px 38px 25px", background: "linear-gradient(177deg, #8BFFBB 0 6%, #3DFF8B 6% 50%, #1FE070 50% 100%)", boxShadow: "inset 0 2px 0 #fff, 0 0 0 4px #08110C, 0 0 0 5px rgba(255,255,255,.4), 0 24px 40px rgba(0,0,0,.6)", fontFamily: DISPLAY, fontWeight: 800, fontSize: 56, letterSpacing: "-0.025em", color: "#03150D" }}>lumeo.technology/scope</div>
        <div style={{ marginTop: 34, fontFamily: TEXT, fontWeight: 600, fontSize: 30, color: ENGRAVED }}>Not tried on a hardware oscilloscope yet.</div>
      </div>
    </Steel>
  );
};

/** The cut: the sound's left channel, as a glowing line, sweeps down the frame with the next shot above it. */
const POINTS = Array.from({ length: 121 }, (_, i) => [i * 16, LEFT[Math.floor((i / 121) * 2 * N) % N]] as const);
const Sweep: React.FC<{ first: boolean; children: React.ReactNode }> = ({ first, children }) => {
  const f = useCurrentFrame(), k = first ? 1 : lin(f, 0, SWEEP), y = -190 + k * 1460, line = (at: number) => POINTS.map(([x, v]) => `${x},${(at - v * 210).toFixed(1)}`).join(" ");
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: k >= 1 ? undefined : `polygon(0 -400px, 1920px -400px, ${[...POINTS].reverse().map(([x, v]) => `${x}px ${(y - v * 210).toFixed(1)}px`).join(", ")})` }}>{children}</AbsoluteFill>
      {k < 1 && (
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          <g fill="none" stroke={GREEN} strokeLinejoin="round">{[3, 2, 1].map((j) => <polyline key={j} points={line(y - j * 44)} strokeWidth={5} opacity={0.5 - j * 0.13} />)}<polyline points={line(y)} strokeWidth={34} opacity={0.22} /><polyline points={line(y)} strokeWidth={16} opacity={0.5} /><polyline points={line(y)} strokeWidth={7} stroke="#F2FFF7" /></g>
        </svg>
      )}
    </AbsoluteFill>
  );
};

const SHOTS = [<Opening key="o" />, <Page key="p" />, <Saved key="s" />, <End key="e" />];
export const RealScopeFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => (
      <Sequence key={i} from={SCOPE_CUTS[i]} durationInFrames={(SCOPE_CUTS[i + 1] ?? SCOPE_FRAMES) - SCOPE_CUTS[i] + (i < SHOTS.length - 1 ? SWEEP : 0)}><Sweep first={!i}>{shot}</Sweep></Sequence>
    ))}
    <Audio src={staticFile("audio/lumeo-real-scope.wav")} />
  </AbsoluteFill>
);
