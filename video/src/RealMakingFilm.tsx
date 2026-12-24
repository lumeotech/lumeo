import React from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY, MONO, TEXT, io } from "./Ad";
import { CoinShadow, Ground, pop, Sheen } from "./Finish";
import { Coin, lin } from "./RealShared";
import takes from "./real-making-takes.json";

/**
 * Making-of (/design), from a real session in the editor with a made-up kit, Veer (scripts/record-real-making.mjs): the
 * dialog playing the steps, then the very MP4 it saved, run through the gate of a film strip. 15 s at 30 frames a second.
 * Its look is a "cutting room": a blue-black desk, a light table burning white under glossy film, a machined jog wheel;
 * every cut is a splice, the next shot butted against the last on a slant and taped. The glossy coin is the only 3D.
 */
const T = takes as unknown as { making: Record<string, number>; mp4: { name: string }; steps: { at: number; name: string }[] };
export const MAKING_FRAMES = 450;
export const MAKING_CUTS = [0, 92, 232, 350];
export const SPLICE = 16;
/** The dialog's own play is shown 3 times as fast, the saved MP4 2.6 times; both start after the starting frame. */
export const PLAY_AT = 44, PLAY_RATE = 3, GATE_FROM = 27, GATE_RATE = 2.4;
const DESK = "#0B1224", CREAM = "#F2F5FC", MUTED = "rgba(214,226,250,.72)", ICE = "#8FD8FF";
const LINE2 = "linear-gradient(100deg, #C9F0FF, #6FC4FF 45%, #3F8BFF)";
const after = (f: number, at: number, k = 170, d = 14) => (f < at ? 0 : pop(f, at, 30, k, d));
const step = (i: number) => staticFile(`rec/real/making-step-${i}.png`);

const Desk: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <Ground base={DESK} light="#1D2C52" edge="#050914" at="30% 18%" grain={0.08} vignette={0.5}>
    {/* a hard band of light across the lacquered desk */}
    <div style={{ position: "absolute", inset: 0, background: "rgba(170,205,255,.055)", clipPath: "polygon(8% 0, 30% 0, 2% 100%, -20% 100%)" }} />
    <div style={{ position: "absolute", inset: 0, background: "rgba(170,205,255,.04)", clipPath: "polygon(36% 0, 41% 0, 13% 100%, 8% 100%)" }} />
    {children}
  </Ground>
);
/** The light table: a glass plate lit from below, in a dark steel frame. */
const Table: React.FC<{ x: number; y: number; w: number; h: number; r?: number; children?: React.ReactNode }> = ({ x, y, w, h, r = 0, children }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, transform: `rotate(${r}deg)`, borderRadius: 26, background: "linear-gradient(178deg, #4A5674 0%, #222B42 6%, #161D30 94%, #0B101E 100%)", boxShadow: "inset 0 2px 0 rgba(255,255,255,.35), 0 50px 90px rgba(0,0,0,.6), 0 0 120px rgba(120,190,255,.16)" }}>
    <div style={{ position: "absolute", inset: 22, borderRadius: 10, overflow: "hidden", background: "linear-gradient(180deg, #FFFFFF 0%, #EEF6FF 55%, #D3E6FF 100%)", boxShadow: "inset 0 0 0 2px #fff, inset 0 0 60px rgba(90,150,230,.35)" }}>{children}</div>
  </div>
);
/** A strip of 35 mm film: glossy black base, square holes with the light coming through, edge print. */
const Film: React.FC<{ frames: React.ReactNode[]; fw: number; gap?: number; shift?: number; no?: number; sheen?: number }> = ({ frames, fw, gap = 14, shift = 0, no = 14, sheen = 0.5 }) => {
  const fh = (fw * 9) / 16, edge = fw * 0.115, len = frames.length * (fw + gap) + gap, hole = fw / 8, holes = Math.floor(len / hole);
  const row = (top: boolean) => Array.from({ length: holes }, (_, i) => <rect key={i} x={i * hole + hole * 0.27} y={(top ? edge * 0.36 : edge * 1.36 + fh + edge * 0) + (top ? 0 : -edge * 0.0)} width={hole * 0.46} height={edge * 0.46} rx={hole * 0.09} fill="#EAF4FF" />);
  return (
    <div style={{ position: "relative", width: len, height: fh + edge * 2, transform: `translateX(${shift}px)`, background: "linear-gradient(180deg, #2A2E38 0%, #0C0E13 7%, #07080B 50%, #0C0E13 94%, #23262F 100%)", boxShadow: "0 18px 30px rgba(20,50,110,.38), 0 3px 6px rgba(10,20,40,.5)" }}>
      <svg width={len} height={fh + edge * 2} style={{ position: "absolute", inset: 0 }}>{row(true)}{row(false)}</svg>
      {frames.map((node, i) => (
        <React.Fragment key={i}>
          <div style={{ position: "absolute", left: gap + i * (fw + gap), top: edge, width: fw, height: fh, overflow: "hidden", borderRadius: 4, background: "#000" }}>{node}</div>
          <span style={{ position: "absolute", left: gap + i * (fw + gap) + 6, top: edge * 0.04, fontFamily: MONO, fontWeight: 500, fontSize: edge * 0.26, lineHeight: 1, color: "#FFB454" }}>{no + i}</span>
        </React.Fragment>
      ))}
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(255,255,255,.22) 0%, rgba(255,255,255,.05) 34%, transparent 35%)" }} />
      <Sheen p={sheen} strength={0.16} width={8} />
    </div>
  );
};
const still = (i: number) => <Img src={step(i)} style={{ width: "100%", height: "100%", display: "block" }} />;
/** A machined jog wheel: brushed cone highlights turning with the film, and a finger dimple. */
const Jog: React.FC<{ x: number; y: number; r: number; turn: number }> = ({ x, y, r, turn }) => (
  <div style={{ position: "absolute", left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: "50%", background: "linear-gradient(160deg, #5D6883, #141A2B 60%, #05070D)", boxShadow: "0 40px 60px rgba(0,0,0,.6), 0 4px 8px rgba(0,0,0,.6), inset 0 2px 1px rgba(255,255,255,.4)" }}>
    <div style={{ position: "absolute", inset: r * 0.12, borderRadius: "50%", background: "conic-gradient(from 20deg, #DDE6F5, #7E8CA8 9%, #39435A 18%, #8D9BB6 27%, #F4F8FF 33%, #7D8AA5 41%, #2C3448 52%, #8391AD 62%, #EEF4FF 69%, #66728C 78%, #323B50 88%, #DDE6F5)", boxShadow: "inset 0 0 0 1.5px rgba(255,255,255,.35), inset 0 -6px 18px rgba(0,0,0,.35)" }} />
    <div style={{ position: "absolute", inset: 0, transform: `rotate(${turn}deg)` }}>
      <div style={{ position: "absolute", left: r * 0.8, top: r * 0.24, width: r * 0.4, height: r * 0.4, borderRadius: "50%", background: "linear-gradient(170deg, #1A2133, #5F6C88 70%, #C8D5EC)", boxShadow: "inset 0 5px 9px rgba(0,0,0,.7), 0 1px 0 rgba(255,255,255,.6)" }} />
      {Array.from({ length: 48 }, (_, i) => <div key={i} style={{ position: "absolute", left: r - 1.5, top: 3, width: 3, height: r * 0.08, background: "rgba(220,232,255,.5)", transformOrigin: `1.5px ${r - 3}px`, transform: `rotate(${i * 7.5}deg)` }} />)}
    </div>
  </div>
);

const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string }> = ({ children, size = 22, color = ICE }) => <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.06em", color }}>{children}</span>;
const Two: React.FC<{ f: number; lines: [string, string]; size: number; from?: number }> = ({ f, lines, size, from = 0 }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.03, letterSpacing: "-0.045em", color: CREAM, whiteSpace: "nowrap" }}>
    {lines.map((l, k) => (
      <div key={k} style={{ overflow: "hidden", paddingBottom: size * 0.12 }}>
        <div style={{ transform: `translateY(${(1 - io(f, from + k * 5, from + k * 5 + 16)) * 115}%)` }}>
          {k ? <span style={{ backgroundImage: LINE2, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>{l}</span> : l}
        </div>
      </div>
    ))}
  </div>
);

/* 1. The problem, over a table full of film nobody will see. */
const Opening: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <Desk>
      <Table x={-120} y={560} w={2200} h={760} r={-5}>
        <div style={{ position: "absolute", left: 0, top: 34 }}><Film frames={[1, 2, 4, 5, 6, 7, 8].map(still)} fw={404} shift={-60 - f * 1.9} no={1} sheen={lin(f, 8, 70)} /></div>
        <div style={{ position: "absolute", left: 0, top: 372 }}><Film frames={[9, 10, 11, 5, 7, 8, 4].map(still)} fw={404} shift={-420 + f * 1.5} no={8} sheen={lin(f, 24, 86)} /></div>
      </Table>
      <CoinShadow x={1610} y={300} size={200} color="rgba(0,4,16,.7)" />
      <Coin x={1610} y={300} size={200} turn={[0.2 + Math.sin(f / 24) * 0.05, -0.75 + f * 0.014]} warm="#EAF3FF" />
      <div style={{ position: "absolute", left: 100, top: 104 }}><Two f={f} lines={["You export the design.", "How you made it is gone."]} size={112} from={3} /></div>
    </Desk>
  );
};

/* 2. The real dialog: one click, and the steps play. */
const Play: React.FC = () => {
  const f = useCurrentFrame(), on = after(f, 0, 120, 17), zoom = 1 + 0.13 * io(f, 26, 54), W = 1330, H = (W * 9) / 16;
  const lamp = after(f, 8);
  const video = (from: number, rate: number) => <OffthreadVideo src={staticFile("rec/real/making.mp4")} trimBefore={from} playbackRate={rate} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />;
  return (
    <Desk>
      <div style={{ position: "absolute", left: 510, top: 246 + (1 - on) * 90, width: W + 36, height: H + 36, borderRadius: 26, background: "linear-gradient(168deg, #6A7690 0%, #252D42 5%, #10151F 60%, #070A12 100%)", boxShadow: "inset 0 2px 0 rgba(255,255,255,.4), 0 60px 100px rgba(0,0,0,.65), 0 0 90px rgba(100,170,255,.18)" }}>
        <div style={{ position: "absolute", left: 18, top: 18, width: W, height: H, borderRadius: 12, overflow: "hidden", background: "#111" }}>
          <div style={{ position: "absolute", inset: 0, transform: `scale(${zoom})`, transformOrigin: "50% 30%" }}>
            {f < PLAY_AT ? video(T.making.open - 2, 1) : <Sequence from={PLAY_AT} layout="none">{video(T.making.open - 2 + PLAY_AT + 20, PLAY_RATE)}</Sequence>}
          </div>
          <Sheen p={lin(f, 4, 44)} strength={0.12} width={16} />
        </div>
      </div>
      <Jog x={270} y={792} r={196} turn={-30 + f * 1.2 + Math.max(0, f - PLAY_AT) * 4.6} />
      <div style={{ position: "absolute", left: 96, top: 428, width: 360, opacity: Math.min(1, lamp * 1.6), transform: `translateX(${(1 - lamp) * -40}px)` }}>
        <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 32, lineHeight: 1.32, color: MUTED }}>Typing appears letter by letter. Moves and colors glide.</div>
      </div>
      <div style={{ position: "absolute", left: 96, top: 62 }}><Two f={f} lines={["One click plays it back.", ""]} size={104} from={4} /></div>
    </Desk>
  );
};

/* 3. The MP4 it saved, in the gate: the frame in the middle plays, its neighbours wait. */
const nameAt = (t: number) => { const s = [...T.steps].reverse().find((x) => x.at <= t) ?? T.steps[0]; return s.name; };
const Gate: React.FC = () => {
  const f = useCurrentFrame(), on = io(f, 0, 26), t = (GATE_FROM + f * GATE_RATE) / 30, FW = 1180, gap = 20, name = nameAt(t), [no, ...rest] = name.split(": "), done = !rest.length;
  const total = T.steps.length - 1, n = done ? total : Number(no.replace("Step ", ""));
  return (
    <Desk>
      <Table x={-60} y={152} w={2040} h={782}>
        <div style={{ position: "absolute", left: 1920 / 2 + 60 - 22 - FW * 1.5 - gap * 2, top: (738 - FW * (9 / 16 + 0.23)) / 2 }}>
          <div style={{ transform: `scale(.78) translateX(${(1 - on) * 300}px)`, transformOrigin: "50% 50%" }}>
            <Film fw={FW} gap={gap} no={n - 1} sheen={lin(f, 12, 66)} frames={[
              still(4),
              <OffthreadVideo key="v" src={staticFile("rec/real/making-saved.mp4")} trimBefore={GATE_FROM} playbackRate={GATE_RATE} muted style={{ width: "100%", height: "100%", display: "block" }} />,
              still(11),
            ]} />
          </div>
        </div>
      </Table>
      {/* grease-pencil marks at the gate */}
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {[492, 1428].map((x) => <path key={x} d={`M${x} 158V${158 + 40 * after(f, 10)}M${x} 928V${928 - 40 * after(f, 10)}`} stroke="#FF5A4A" strokeWidth={9} strokeLinecap="round" />)}
      </svg>
      <div style={{ position: "absolute", left: 96, top: 28 }}><Two f={f} lines={["Your real steps, in order.", ""]} size={88} from={4} /></div>
      <div style={{ position: "absolute", left: 96, right: 96, top: 962, display: "flex", alignItems: "baseline", justifyContent: "space-between", opacity: io(f, 10, 20) }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 26 }}>
          <Mono size={34}>{String(n).padStart(2, "0")}/{total}</Mono>
          <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 48, letterSpacing: "-0.03em", color: CREAM }}>{done ? "Finished" : rest.join(": ")}</span>
        </div>
        <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 32, color: MUTED }}>Undone work is left out.</span>
      </div>
    </Desk>
  );
};

/* 4. The end card. */
const End: React.FC = () => {
  const f = useCurrentFrame(), pill = after(f, 18, 170, 15);
  return (
    <Desk>
      <Table x={1010} y={-160} w={1120} h={1500} r={9}>
        <div style={{ position: "absolute", left: 90, top: 0, width: 800, height: 1460, overflow: "visible" }}>
          {/* the strip hangs from the top: its frames run down the table */}
          <div style={{ position: "absolute", left: 0, top: 0, transform: `translateY(${-190 - f * 1.4}px)` }}>
            {[2, 5, 8, 11].map((i, k) => <div key={i} style={{ marginBottom: -1 }}><Film frames={[still(i)]} fw={700} no={[3, 11, 17, 26][k]} sheen={lin(f, 6 + k * 8, 60 + k * 8)} /></div>)}
          </div>
        </div>
      </Table>
      <CoinShadow x={196} y={236} size={104} color="rgba(0,4,16,.7)" />
      <Coin x={196} y={236} size={104} turn={[0.2, -0.55 + f * 0.012]} warm="#EAF3FF" />
      <div style={{ position: "absolute", left: 96, top: 392 }}><Two f={f} lines={["Post how", "you made it."]} size={136} from={3} /></div>
      <div style={{ position: "absolute", left: 96, top: 736, opacity: Math.min(1, pill * 1.6), transform: `translateY(${(1 - pill) * 30}px)`, borderRadius: 999, padding: "20px 40px 24px", background: "linear-gradient(176deg, #FFFFFF 0%, #EAF3FF 50%, #C8DEFB 51%, #EDF5FF 100%)", boxShadow: "inset 0 2px 0 #fff, 0 30px 60px rgba(0,0,0,.5)", fontFamily: DISPLAY, fontWeight: 800, fontSize: 50, letterSpacing: "-0.025em", color: "#0B1224" }}>lumeo.technology/design</div>
      <div style={{ position: "absolute", left: 100, top: 878, opacity: io(f, 26, 38), fontFamily: TEXT, fontWeight: 600, fontSize: 30, color: MUTED }}>6, 10 or 15 seconds, saved as an MP4.</div>
    </Desk>
  );
};

/** The cut: the next shot slides in butted against the last on a slant, taped across the join. */
const SLANT = 90;
const Splice: React.FC<{ len: number; first: boolean; last: boolean; children: React.ReactNode }> = ({ len, first, last, children }) => {
  const f = useCurrentFrame(), ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), D = 1920 + SLANT;
  const x = (first ? 0 : (1 - ease(lin(f, 0, SPLICE))) * D) - (last ? 0 : ease(lin(f, len, len + SPLICE)) * D), moving = x !== 0;
  return (
    <AbsoluteFill style={{ transform: `translateX(${x}px)` }}>
      <AbsoluteFill style={{ clipPath: moving ? `polygon(${x > 0 ? SLANT : 0}px 0, 100% 0, 100% 0, 1920px 1080px, 0 1080px)` : undefined, left: 0 }}>{children}</AbsoluteFill>
      {x > 0 && (
        <svg width={SLANT + 420} height={1080} style={{ position: "absolute", left: -210, top: 0, overflow: "visible" }}>
          <line x1={210 + SLANT} y1={0} x2={210} y2={1080} stroke="#fff" strokeWidth={5} />
          {[120, 800].map((y) => <path key={y} d={`M40 ${y}l430 -12l-8 40l10 34l-8 46l12 38l-436 8l8 -46l-12 -40l10 -36z`} fill="rgba(226,240,255,.62)" stroke="rgba(255,255,255,.85)" strokeWidth={2} />)}
        </svg>
      )}
    </AbsoluteFill>
  );
};

const SHOTS = [<Opening key="o" />, <Play key="p" />, <Gate key="g" />, <End key="e" />];
export const RealMakingFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#050914", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => {
      const last = i === SHOTS.length - 1, len = (MAKING_CUTS[i + 1] ?? MAKING_FRAMES) - MAKING_CUTS[i];
      return <Sequence key={i} from={MAKING_CUTS[i]} durationInFrames={len + (last ? 0 : SPLICE)}><Splice len={len} first={i === 0} last={last}>{shot}</Splice></Sequence>;
    })}
    <Audio src={staticFile("audio/lumeo-real-making.wav")} />
  </AbsoluteFill>
);
