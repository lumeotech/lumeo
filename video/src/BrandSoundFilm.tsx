import React from "react";
import { AbsoluteFill, Audio, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CA } from "./Demo";
import { Say, Type } from "./HolderFilm";
import { pop, slide } from "./IdlexCollab";
import { Coin } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";
import data from "./sound-takes.json";

/**
 * Brand sound (/sound): 25 s, 16:9. Its own look, a crate of records: the coin is the label of a record that has nothing
 * on it, every scene is a sleeve, and the cut tips the front sleeve over to show the one behind. The page is recorded by
 * scripts/record-sound.mjs (clips and files in public/sound/, not committed); the logo pictures are the MP4s it saved.
 *
 * The sound is a layer of its own: CUES lists which saved WAV starts on which frame, and nothing else in the film makes a
 * noise. New WAVs of the same take drop into public/sound/files/ as they are; another mood or take means running the
 * recorder with it, since the notes also drive the picture. `sound: false` renders the picture alone.
 */
const T = { open: 96, press: 140, trace: 134, pair: 150, save: 124, end: 108 };
const START = Object.fromEntries(Object.keys(T).map((k, i, all) => [k, all.slice(0, i).reduce((s, n) => s + T[n as keyof typeof T], 0)])) as typeof T;
export const BRAND_SOUND_FRAMES = Object.values(T).reduce((a, b) => a + b, 0);
const TIP = 16, GREEN = "#0D3B2E", DEEP = "#08261E", PAPER = "#F6ECDC", INK = "#120F0D", EMBER = "#FF6B35";
/** The house sunset, with a lighter violet that holds on green. */
const SUN = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, #FF5FA8 68%, #B58CFF)`, SUN_LIGHT = `linear-gradient(100deg, #F08A00, ${C.ember} 30%, ${C.rose} 66%, ${C.violet})`;
type Song = { key: string; notes: { midi: number; name: string; at: number }[] };
const { takes, songs } = data as unknown as { takes: Record<string, { sounds: number[]; end: number } & Record<string, number>>; songs: Record<"lumeo" | "midnight", Song> };
const file = (n: string) => staticFile(`sound/files/${n}`);

/** Where each recording is cut in, and the frame of its scene a sound starts on. */
/** Recordings after one another: [first frame, frames on screen, speed]. */
type Cut = [from: number, len: number, rate?: number];
const WAKE = Math.round((takes.press.sounds[0] - 5 - (takes.press.press + 8)) / 3), HEARD = takes.press.press + 8 + WAKE * 3;
/** The first press wakes the audio device for a second; the dark logo waits it out at three times the speed. */
const PRESSED: Cut[] = [[10, takes.press.press - 2], [takes.press.press + 8, WAKE, 3], [HEARD, 999]];
const CUT = { menu: takes.switch.pick - 38, save: Math.round(takes.rows.sounds[1]) - 8 };
const AT = { press: Math.round(takes.press.press - 2 + WAKE + takes.press.sounds[0] - HEARD), trace: 10, pair: 65, tick: 8, loop: Math.round(takes.rows.sounds[2]) - CUT.save, end: 10 };
/** A screencast picture arrives about two frames after the page drew it, so sounds over the recordings wait for it. */
const LATE = 2;
type Cue = { wav: string; at: number; len: number; fade?: number };
const CUES: Cue[] = [
  { wav: "lumeo-logo.wav", at: START.press + AT.press + LATE, len: 92 },
  { wav: "lumeo-logo.wav", at: START.trace + AT.trace, len: 92 },
  { wav: "midnight-logo.wav", at: START.pair + AT.pair, len: 92 },
  { wav: "lumeo-tick.wav", at: START.save + AT.tick + LATE, len: 26 },
  { wav: "lumeo-loop.wav", at: START.save + AT.loop + LATE, len: T.save - AT.loop + AT.end - LATE, fade: 14 },
  { wav: "lumeo-logo.wav", at: START.end + AT.end, len: 92 },
];
export const Sounds: React.FC = () => (
  <>{CUES.map(({ wav, at, len, fade }, i) => (
    <Sequence key={i} from={at} durationInFrames={Math.min(len, BRAND_SOUND_FRAMES - at)} layout="none">
      <Audio src={file(wav)} volume={(f) => (fade ? interpolate(f, [len - fade, len], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1)} />
    </Sequence>
  ))}</>
);

/* ---------- parts ---------- */

/** The page, seen through a window of w x h. The view is in the page's own pixels (1280 x 720): its left, top and width. */
type View = [at: number, left: number, top: number, width: number];
const Page: React.FC<{ take: string; cuts: Cut[]; w: number; h: number; views: View[] }> = ({ take, cuts, w, h, views }) => {
  const f = useCurrentFrame();
  let v = views[0];
  for (let i = 1; i < views.length; i++) { const k = slide(f, views[i][0], views[i][0] + 34); v = [0, ...[1, 2, 3].map((j) => v[j] + (views[i][j] - v[j]) * k)] as View; }
  const s = w / v[3];
  let at = 0;
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, overflow: "hidden", background: "#0B0A0A" }}>
      {cuts.map(([from, len, rate = 1]) => { const start = at; at += len; return (
        <Sequence key={from} from={start} durationInFrames={len} layout="none"><OffthreadVideo src={staticFile(`sound/${take}.mp4`)} trimBefore={from} playbackRate={rate} muted style={{ position: "absolute", left: -v[1] * s, top: -v[2] * s, width: 1280 * s, height: 720 * s }} /></Sequence>
      ); })}
    </div>
  );
};
/** A logo video the page saved, started with its sound on frame `at`: at rest before, held on its last picture after. */
const Saved: React.FC<{ name: string; at: number; style: React.CSSProperties; rest?: boolean }> = ({ name, at, style, rest = true }) => {
  const f = useCurrentFrame(), box: React.CSSProperties = { position: "absolute", display: "block", ...style };
  if (f < at || f >= at + 88) return rest || f >= at ? <Img src={file(`${name}-last.png`)} style={box} /> : <OffthreadVideo src={file(`${name}.mp4`)} playbackRate={0.0625} muted style={box} />;
  return <Sequence from={at} layout="none"><OffthreadVideo src={file(`${name}.mp4`)} muted style={box} /></Sequence>;
};
const Mono: React.FC<{ size?: number; color?: string; children: React.ReactNode }> = ({ size = 28, color = PAPER, children }) => <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, lineHeight: 1.3, color, whiteSpace: "nowrap" }}>{children}</span>;

/** The cut: this sleeve tips toward the viewer on its lower edge and falls out of the way. */
const Sleeve: React.FC<{ len: number; children: React.ReactNode }> = ({ len, children }) => {
  const f = useCurrentFrame(), t = Math.max(0, (f - len) / TIP), k = t * t * (1.6 - 0.6 * t);
  if (k >= 1) return null;
  return (
    <AbsoluteFill style={{ perspective: 2300, perspectiveOrigin: "50% 40%" }}>
      <AbsoluteFill style={{ overflow: "hidden", transformOrigin: "50% 100%", transform: k ? `rotateX(${-94 * k}deg)` : undefined, boxShadow: k ? "0 -30px 90px rgba(0,0,0,.45)" : undefined }}>
        {children}
        {k > 0 && <AbsoluteFill style={{ background: "#000", opacity: k * 0.55 }} />}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ---------- 0. a record with nothing on it ---------- */

const PX = 1345, PY = 878;
/** Frame 0 is the thumbnail. The coin is the label, the arm is parked; then someone presses start. */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), GO = 64, down = pop(f, GO, 14) * (1 - io(f, GO + 6, GO + 12)), spun = Math.max(0, f - GO), turn = spun * spun * 0.11, arm = -9 + 22 * slide(f, GO + 2, GO + 24), on = f >= GO + 2;
  const ring = (r: number, style: React.CSSProperties) => <div style={{ position: "absolute", left: PX - r, top: PY - r, width: r * 2, height: r * 2, borderRadius: "50%", ...style }} />;
  return (
    <AbsoluteFill style={{ background: GREEN, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: -200, top: 0, width: 2400, height: 1080, background: "linear-gradient(112deg, transparent 0 58%, rgba(255,255,255,.05) 58% 66%, transparent 66% 68%, rgba(255,255,255,.035) 68% 70%, transparent 70%)" }} />
      {/* The platter, its strobe dots and the record. The light on the grooves stays where the lamp is. */}
      {ring(508, { background: "conic-gradient(from 20deg, #F4F4F2, #8E9291 12%, #E8E9E6 24%, #777C7B 38%, #FFFFFF 50%, #8E9291 62%, #E8E9E6 74%, #777C7B 88%, #F4F4F2)", boxShadow: "0 40px 70px rgba(0,0,0,.5)" })}
      <div style={{ position: "absolute", left: PX - 508, top: PY - 508, width: 1016, height: 1016, transform: `rotate(${turn}deg)` }}>
        {Array.from({ length: 72 }, (_, i) => <span key={i} style={{ position: "absolute", left: 503, top: 503, width: 10, height: 10, borderRadius: 9, background: "#2B2F2E", transform: `rotate(${i * 5}deg) translateY(-494px)` }} />)}
      </div>
      {ring(480, { background: "#0C0B0B" })}
      {ring(470, { background: "repeating-radial-gradient(circle, rgba(255,255,255,.085) 0 1.2px, transparent 1.2px 6px)" })}
      {ring(470, { background: "conic-gradient(from 36deg, transparent 0 3%, rgba(255,255,255,.30) 7%, transparent 11% 14%, rgba(255,140,90,.20) 17%, transparent 20% 53%, rgba(255,255,255,.26) 57%, transparent 61% 65%, rgba(181,140,255,.20) 68%, transparent 72%)" })}
      {ring(246, { background: "#0C0B0B", boxShadow: "0 0 0 2px rgba(255,255,255,.08)" })}
      <div style={{ position: "absolute", inset: 0, transformOrigin: `${PX}px ${PY}px`, transform: `rotate(${turn}deg)` }}><Coin f={on ? GO : f} x={PX} y={PY} size={204} lean={-0.32} loses={false} turns={false} glow="rgba(0,0,0,.7)" /></div>
      <svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{ position: "absolute", inset: 0 }}>
        <defs>
          <linearGradient id="tube" x1="0" x2="1"><stop offset="0" stopColor="#6E7473" /><stop offset=".28" stopColor="#FFFFFF" /><stop offset=".5" stopColor="#C9CDCB" /><stop offset=".8" stopColor="#4F5554" /><stop offset="1" stopColor="#9DA3A1" /></linearGradient>
          <linearGradient id="cap" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFFFFF" /><stop offset=".45" stopColor="#A7ADAB" /><stop offset=".55" stopColor="#5C6261" /><stop offset="1" stopColor="#E6E8E5" /></linearGradient>
        </defs>
        <circle cx={1795} cy={480} r={92} fill={DEEP} /><circle cx={1795} cy={480} r={70} fill="url(#cap)" />
        <g transform={`rotate(${arm} 1795 480)`} style={{ filter: "drop-shadow(-16px 26px 14px rgba(0,0,0,.45))" }}>
          <rect x={1768} y={372} width={54} height={74} rx={12} fill="url(#tube)" />
          <rect x={1785} y={430} width={20} height={520} rx={10} fill="url(#tube)" />
          <g transform="rotate(16 1795 950)"><rect x={1769} y={930} width={52} height={104} rx={12} fill={EMBER} /><rect x={1777} y={938} width={9} height={88} rx={4.5} fill="#fff" opacity={0.55} /></g>
          <circle cx={1795} cy={480} r={34} fill="url(#cap)" />
        </g>
      </svg>
      {/* Start */}
      <div style={{ position: "absolute", left: 110, top: 800, width: 176, height: 176, borderRadius: "50%", background: DEEP, display: "grid", placeItems: "center" }}>
        <div style={{ width: 140, height: 140, borderRadius: "50%", background: on ? EMBER : PAPER, boxShadow: `inset 0 10px 0 rgba(255,255,255,.35), inset 0 -10px 0 rgba(0,0,0,.18), 0 ${14 - 10 * down}px ${20 - 12 * down}px rgba(0,0,0,.4)`, transform: `scale(${1 - 0.06 * down})`, display: "grid", placeItems: "center" }}>
          <svg width={62} height={62} viewBox="0 0 24 24"><path d="M7 4.6 V19.4 A.8 .8 0 0 0 8.2 20 L19.6 12.7 A.8 .8 0 0 0 19.6 11.3 L8.2 4 A.8 .8 0 0 0 7 4.6 Z" fill={INK} /></svg>
        </div>
      </div>
      <div style={{ position: "absolute", left: 100, top: 84 }}><Type size={146} color={PAPER}>Your brand has a look.</Type><Type size={146} sun={SUN}>It has no sound.</Type></div>
    </AbsoluteFill>
  );
};

/* ---------- 1. the page, one press ---------- */

const Press: React.FC = () => <Page take="press" cuts={PRESSED} w={1920} h={1080} views={[[0, 0, 0, 1280], [AT.press - 8, 190, 128, 900]]} />;

/* ---------- 2. the notes stand over the parts that wrote them ---------- */

const Trace: React.FC = () => {
  const f = useCurrentFrame(), { notes } = songs.lumeo, K = 1.12, side = 0.42 * 1080 * K, CY = 522, top = CY - side / 2, n = notes.length;
  const lo = Math.min(...notes.map((x) => x.midi)), hi = Math.max(...notes.map((x) => x.midi));
  const hit = (i: number) => AT.trace + notes[i].at * 30, x = (i: number) => 960 - side / 2 + ((i + 0.5) * side) / n;
  const y = (i: number) => 196 - ((notes[i].midi - lo) / Math.max(1, hi - lo)) * 116;
  // The logo's own top edge over the same five places: a ring of twelve rays.
  const edge = (i: number) => { const u = ((i + 0.5) / n) * 2 - 1; return CY - (side / 2) * Math.sqrt(1 - u * u); };
  const fall = slide(f, 66, 92), pts = notes.map((_, i) => [x(i), y(i) + (edge(i) - 22 - y(i)) * fall]);
  const curve = pts.map(([a, b], i) => { if (!i) return `M${a} ${b}`; const [c, d] = pts[i - 1], m = (a - c) / 2; return `C${c + m} ${d} ${a - m} ${b} ${a} ${b}`; }).join("");
  const drawn = interpolate(f, notes.map((_, i) => hit(i)), notes.map((_, i) => i / (n - 1)), { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: "#0B0A0A" }}>
      <Saved name="lumeo-16x9" at={AT.trace} rest={false} style={{ width: 1920 * K, height: 1080 * K, left: 960 - 960 * K, top: CY - 540 * K }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 262, background: "linear-gradient(#0B0A0A 70%, transparent)", opacity: 0.72 }} />
      <svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{ position: "absolute", inset: 0 }}>
        {notes.map((_, i) => f >= hit(i) && <line key={i} x1={x(i)} x2={x(i)} y1={y(i) + 44} y2={y(i) + 44 + (edge(i) - 8 - y(i) - 44) * io(f, hit(i), hit(i) + 7)} stroke={PAPER} strokeWidth={4} strokeDasharray="2 12" strokeLinecap="round" opacity={0.9 * (1 - fall)} />)}
        <path d={curve} fill="none" stroke={PAPER} strokeWidth={9} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - drawn} opacity={f >= hit(0) ? 1 : 0} />
      </svg>
      {notes.map((s, i) => { const p = pop(f, hit(i), 11), lit = 1 - io(f, hit(i) + 3, hit(i) + 16); return f >= hit(i) - 1 && (
        <div key={i} style={{ position: "absolute", left: x(i) - 45, top: y(i) - 45, width: 90, height: 90, borderRadius: "50%", display: "grid", placeItems: "center", background: lit > 0.3 ? EMBER : PAPER, transform: `scale(${p * (1 + 0.18 * lit)})`, boxShadow: "inset 0 -8px 0 rgba(0,0,0,.14), inset 0 7px 0 rgba(255,255,255,.55), 0 14px 26px rgba(0,0,0,.5)", fontFamily: LIGHT, fontWeight: 600, fontSize: 50, letterSpacing: "-0.03em", color: INK }}>{s.name}</div>
      ); })}
      <div style={{ position: "absolute", left: 0, right: 0, top: 812, bottom: 0, background: EMBER, display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 100px 6px 92px" }}>
        <div><Type size={98} color={INK}>Each note lights</Type><Type size={98} color={PAPER}>the part that wrote it.</Type></div>
        <div style={{ opacity: io(f, 70, 82), textAlign: "right" }}><Say size={38}>The top edge goes up, then down.</Say><Say size={38}>So does the melody.</Say></div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 3. another kit ---------- */

const RULES: { name: string; file: string; ground: string; accent: string; rows: [string, string][] }[] = [
  { name: "Lumeo", file: "lumeo-9x16", ground: "#0B0A0A", accent: "#FF6B35", rows: [["Color", `${songs.lumeo.key} minor`], ["Font", "Glass mallets"], ["Logo", "Up, then down"]] },
  { name: "Midnight", file: "midnight-9x16", ground: "#0D1B2A", accent: "#3DDC97", rows: [["Color", `${songs.midnight.key} minor`], ["Font", "Felt piano"], ["Logo", "Down, then up"]] },
];
const PICK = 56;
const Pair: React.FC = () => {
  const f = useCurrentFrame();
  if (f < PICK) return <Page take="switch" cuts={[[CUT.menu, 999]]} w={1920} h={1080} views={[[0, 0, 0, 1280], [4, 50, 70, 700]]} />;
  return (
    <AbsoluteFill style={{ background: PAPER, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 84, top: 640 }}><Type size={98} color={INK}>Another brand,</Type><Type size={98} sun={SUN_LIGHT}>another sound.</Type></div>
      <div style={{ position: "absolute", left: 92, top: 96, width: 560 }}><Say size={40}>The kit picks the key, the</Say><Say size={40}>instrument and the melody.</Say></div>
      {RULES.map((r, i) => {
        const p = pop(f, PICK - 6 + i * 4, 18), w = 570;
        return (
          <div key={r.name} style={{ position: "absolute", left: 780 + i * w, top: 0, width: w, height: 1080, background: r.ground, overflow: "hidden", boxShadow: `0 60px 0 ${r.ground}`, transform: `translateY(${(1 - p) * 1080}px)` }}>
            <Saved name={r.file} at={i ? AT.pair : 999} style={{ width: 760, height: 760 * (16 / 9), left: (w - 760) / 2, top: 370 - 380 * (16 / 9) }} />
            <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 366, background: r.ground, padding: "34px 40px", boxSizing: "border-box" }}>
              {r.rows.map(([k, v], j) => (
                <div key={k} style={{ display: "flex", alignItems: "center", gap: 26, height: 98, opacity: io(f, PICK + 6 + i * 6 + j * 5, PICK + 16 + i * 6 + j * 5) }}>
                  <span style={{ width: 92 }}><Mono size={28} color="#A9A59E">{k}</Mono></span>
                  {j === 0 && <span style={{ width: 44, height: 44, borderRadius: 12, background: r.accent, boxShadow: "inset 0 4px 0 rgba(255,255,255,.35)" }} />}
                  <span style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 48, letterSpacing: "-0.03em", color: PAPER, whiteSpace: "nowrap" }}>{v}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/* ---------- 4. three sounds, and the files ---------- */

const Save: React.FC = () => (
  <AbsoluteFill style={{ background: GREEN, overflow: "hidden" }}>
    <div style={{ position: "absolute", left: 0, top: 0, width: 1160, height: 1080, overflow: "hidden", boxShadow: "20px 0 60px rgba(0,0,0,.35)" }}><Page take="rows" cuts={[[CUT.save, 999]]} w={1160} h={1080} views={[[0, 68, 66, 630], [16, 72, 68, 622]]} /></div>
    <div style={{ position: "absolute", left: 1212, top: 96 }}><Say size={40} color={PAPER}>A logo sound, a notification,</Say><Say size={40} color={PAPER}>a loop for your videos.</Say></div>
    <div style={{ position: "absolute", left: 1204, top: 740 }}><Type size={104} color={PAPER}>Save the WAV</Type><Type size={104} sun={SUN}>or the video.</Type></div>
  </AbsoluteFill>
);

/* ---------- 5. the sleeve ---------- */

const End: React.FC = () => {
  const f = useCurrentFrame(), out = pop(f, 3, 17), R = 412, cx = 560 + out * 790;
  return (
    <AbsoluteFill style={{ background: EMBER, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: cx - R, top: 490 - R, width: R * 2, height: R * 2, borderRadius: "50%", overflow: "hidden", boxShadow: "0 0 0 12px #0C0B0B, 0 40px 60px rgba(60,10,0,.45)" }}>
        <Saved name="lumeo-1x1" at={AT.end} rest={false} style={{ left: 0, top: 0, width: R * 2, height: R * 2 }} />
      </div>
      <div style={{ position: "absolute", left: 110, top: 90, width: 800, height: 800, background: GREEN, boxShadow: "14px 24px 50px rgba(60,10,0,.4)", overflow: "hidden" }}>
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(112deg, transparent 0 62%, rgba(255,255,255,.06) 62% 74%, transparent 74%)" }} />
        <div style={{ position: "absolute", left: 54, top: 44, fontFamily: LIGHT, fontWeight: 500, fontSize: 210, letterSpacing: "-0.06em", lineHeight: 1, color: PAPER }}>lumeo</div>
        <div style={{ position: "absolute", left: 60, top: 268, fontFamily: MONO, fontSize: 104, letterSpacing: "-0.04em", lineHeight: 1, color: EMBER }}>/ sound</div>
        <div style={{ position: "absolute", left: 62, top: 480 }}><Say size={36} color={PAPER}>Every sound in this video</Say><Say size={36} color={PAPER}>was saved from the page.</Say></div>
        <div style={{ position: "absolute", left: 56, bottom: 56, padding: "24px 42px 27px", borderRadius: 999, background: PAPER, transform: `scale(${pop(f, 12, 14)})`, transformOrigin: "0% 50%" }}><Mono size={42} color={INK}>lumeo.technology/sound</Mono></div>
      </div>
      <div style={{ position: "absolute", left: 110, top: 938, display: "flex", alignItems: "center", gap: 18, padding: "12px 36px 12px 12px", borderRadius: 999, background: INK, opacity: io(f, 16, 26), transform: `translateY(${(1 - io(f, 16, 30)) * 24}px)` }}>
        <span style={{ padding: "8px 20px", borderRadius: 999, background: EMBER }}><Mono size={26} color={INK}>CA</Mono></span><Mono size={32}>{CA}</Mono>
      </div>
    </AbsoluteFill>
  );
};

export const BrandSoundFilm: React.FC<{ sound?: boolean }> = ({ sound = true }) => {
  const scenes: [keyof typeof T, React.FC][] = [["open", Opening], ["press", Press], ["trace", Trace], ["pair", Pair], ["save", Save], ["end", End]];
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {/* The front sleeve is the one on show, so the first scene lies on top. */}
      {scenes.map(([k, Scene], i) => (
        <Sequence key={k} from={START[k]} durationInFrames={T[k] + (i < scenes.length - 1 ? TIP : 0)} style={{ zIndex: scenes.length - i }}><Sleeve len={i < scenes.length - 1 ? T[k] : 1e6}><Scene /></Sleeve></Sequence>
      ))}
      {sound && <Sounds />}
    </AbsoluteFill>
  );
};
