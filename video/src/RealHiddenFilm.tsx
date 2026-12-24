import React from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY, MONO, TEXT, io } from "./Ad";
import { pop, Push } from "./Finish";
import { Coin, lin } from "./RealShared";
import takes from "./real-marbles-hidden-takes.json";

/**
 * Hidden logo (/hidden), from real takes of the page and the PNG it saved (scripts/record-real-marbles-hidden.mjs) with a
 * made-up kit, Arlo: an A that is a doorway. The film opens on the saved picture itself, then the shared link in a fresh
 * browser with the page's own guide, then "Show me", at the page's own speed: a copy slides over the picture and what
 * does not match is the logo. The end card asks for yours. 15 s at 30 frames a second, 96 beats a minute.
 * Its look is "op-art gallery": a black lacquered wall that mirrors, crisp spotlight cones, black and white op-art panels
 * and one color, the kit's yellow; pictures hang in white frames; every cut is a pattern whose rows shift sideways, one
 * row left, the next right. The glossy coin is the only 3D. No CA, prices or charts.
 */
const T = takes.hidden, SHIFT = Number(/moved (\d+) pixels/.exec(T.status)?.[1] ?? 0);
export const HIDDEN_FRAMES = 450, HIDDEN_CUTS = [0, 96, 210, 360];
const CUT = 18, INK = "#08080A", PAPER = "#FAF8F2", YELLOW = "#FFD400", MUTED = "rgba(250,248,242,.74)";
const after = (f: number, at: number, k = 170, d = 14) => (f < at ? 0 : pop(f, at, 30, k, d));

/* ---------------- the gallery ---------------- */
/** An op-art panel: triangles whose rows narrow toward one edge, black on white, crisp at any size. */
const Op: React.FC<{ x: number; y: number; w: number; h: number; f: number; rows?: number; flip?: boolean }> = ({ x, y, w, h, f, rows = 6, flip }) => {
  const cell = h / rows;
  return (
    <svg width={w} height={h} style={{ position: "absolute", left: x, top: y, background: PAPER, transform: flip ? "scaleX(-1)" : undefined }}>
      {Array.from({ length: rows }, (_, r) => {
        const slide = ((r % 2 ? 1 : -1) * f * 0.7) % (cell * 2), out: React.ReactNode[] = [];
        for (let i = -2, px = -cell * 4 + slide; px < w + cell * 2; i++, px += cell * 2) out.push(<path key={i} d={`M${px} ${r * cell}L${px + cell * 2} ${r * cell}L${px + (r % 2 ? 0 : cell * 2)} ${(r + 1) * cell}Z`} fill={INK} />);
        return <g key={r}>{out}</g>;
      })}
    </svg>
  );
};
const FLOOR = 948;
const Gallery: React.FC<{ f: number; lamps: number[]; children: React.ReactNode }> = ({ f, lamps, children }) => (
  <AbsoluteFill style={{ background: "linear-gradient(180deg, #1B1B20 0%, #0E0E11 60%, #08080A 100%)" }}>
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <linearGradient id="cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".34" /><stop offset=".55" stopColor="#fff" stopOpacity=".1" /><stop offset="1" stopColor="#fff" stopOpacity=".03" /></linearGradient>
        <linearGradient id="deck" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2A2A31" /><stop offset="1" stopColor="#0B0B0D" /></linearGradient>
      </defs>
      {/* the lacquer's panels, each with a bright edge */}
      {[0, 1, 2, 3, 4].map((i) => <g key={i}><line x1={i * 480 - 20} y1={0} x2={i * 480 - 20} y2={FLOOR} stroke="#000" strokeWidth={3} /><line x1={i * 480 - 17} y1={0} x2={i * 480 - 17} y2={FLOOR} stroke="#fff" strokeOpacity={0.13} strokeWidth={1.5} /></g>)}
      {lamps.map((x) => <g key={x}><path d={`M${x - 26} 0L${x + 26} 0L${x + 430} ${FLOOR}L${x - 430} ${FLOOR}Z`} fill="url(#cone)" /><rect x={x - 34} y={0} width={68} height={16} rx={3} fill="#2D2D33" /><rect x={x - 26} y={16} width={52} height={5} fill="#FFF7D6" /></g>)}
      <rect x={0} y={FLOOR} width={1920} height={1080 - FLOOR} fill="url(#deck)" /><rect x={0} y={FLOOR} width={1920} height={2.5} fill="#fff" opacity={0.4} />
      {/* the floor: a checker in perspective */}
      {Array.from({ length: 26 }, (_, i) => { const a = 960 + (i - 13) * 90, b = 960 + (i - 13) * 230, s = f * 0.25; return i % 2 ? <path key={i} d={`M${a - s} ${FLOOR + 3}L${a + 90 - s} ${FLOOR + 3}L${b + 230 - s} 1080L${b - s} 1080Z`} fill="#fff" opacity={0.09} /> : null; })}
    </svg>
    {children}
  </AbsoluteFill>
);
/** A picture hung in a white frame with a yellow line inside it, lit from above, its shadow hard and straight down. */
const Hung: React.FC<{ x: number; y: number; w: number; h: number; on?: number; children: React.ReactNode }> = ({ x, y, w, h, on = 1, children }) => (
  <div style={{ position: "absolute", left: x - 26, top: y - 26 + (1 - on) * 60, width: w + 52, height: h + 52, opacity: Math.min(1, on * 2), background: "linear-gradient(180deg, #FFFFFF, #EFECE4 70%, #CFCBC0)", boxShadow: "inset 0 2px 0 #fff, 0 34px 0 -10px rgba(0,0,0,.6), 0 60px 60px rgba(0,0,0,.55)" }}>
    <div style={{ position: "absolute", left: 20, top: 20, width: w + 12, height: h + 12, background: YELLOW }} />
    <div style={{ position: "absolute", left: 26, top: 26, width: w, height: h, overflow: "hidden", background: INK }}>{children}</div>
  </div>
);

/* ---------------- type ---------------- */
const Two: React.FC<{ f: number; lines: [string, string]; size: number; from?: number }> = ({ f, lines, size, from = 0 }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.045em", whiteSpace: "nowrap" }}>
    {lines.map((l, k) => (
      // each line slides in sideways, one from the left, one from the right, as the rows of the cut do
      <div key={k} style={{ overflow: "hidden", paddingBottom: size * 0.14, marginBottom: -size * 0.05, paddingRight: size * 0.1 }}>
        <div style={{ transform: `translateX(${(1 - io(f, from + k * 4, from + k * 4 + 18)) * (k ? 104 : -104)}%)`, color: k ? YELLOW : PAPER }}>{l}</div>
      </div>
    ))}
  </div>
);
const Kicker: React.FC<{ children: React.ReactNode; size?: number }> = ({ children, size = 21 }) => <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.07em", textTransform: "uppercase", color: YELLOW }}>{children}</div>;

/* ---------------- 1. look at this ---------------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <Gallery f={f} lamps={[330, 1330]}>
      <Op x={0} y={FLOOR - 60} w={1920} h={60} rows={2} f={f} />
      {/* the saved PNG, hung dead still so a viewer can try it */}
      <Hung x={860} y={140} w={970} h={546}><Img src={staticFile("rec/real/hidden-wide.png")} style={{ width: "100%", height: "100%", display: "block" }} /></Hung>
      <div style={{ position: "absolute", left: 98, top: 76, width: 330, height: 330, background: "linear-gradient(160deg, #FFE24D, #FFD400 45%, #E9B900)", boxShadow: "inset 0 2px 0 #FFF3A8, 0 26px 0 -10px rgba(0,0,0,.6)" }} />
      <Coin x={263} y={241} size={132} turn={[0.2 + Math.sin(f / 26) * 0.05, -0.7 + f * 0.013]} />
      <div style={{ position: "absolute", left: 98, top: 446, opacity: io(f, 2, 12) }}><Kicker size={24}>Lumeo · Hidden logo</Kicker></div>
      <div style={{ position: "absolute", left: 94, top: 492 }}><Two f={f} lines={["There’s a logo", "in this picture."]} size={98} from={3} /></div>
      <div style={{ position: "absolute", left: 860, top: 762, fontFamily: TEXT, fontWeight: 600, fontSize: 32, color: MUTED, opacity: io(f, 26, 38) }}>Look through the screen until the two dots become three.</div>
    </Gallery>
  );
};

/* ---------------- 2. the shared link ---------------- */
const Puzzle: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 130), s = after(f, 2, 130, 17);
  return (
    <Gallery f={f + 96} lamps={[760, 1560]}>
      <Op x={1660} y={0} w={260} h={FLOOR} rows={11} f={f} flip />
      <Push p={p} to={1.025} at="40% 50%"><Hung x={110} y={86} w={1296} h={729} on={s}><OffthreadVideo src={staticFile("rec/real/hidden-puzzle.mp4")} trimBefore={0} playbackRate={0.8} muted style={{ width: "100%", height: "100%" }} /></Hung></Push>
      <div style={{ position: "absolute", left: 176, top: 706, background: YELLOW, padding: "26px 40px 30px", opacity: Math.min(1, after(f, 14) * 2), transform: `translateX(${(1 - after(f, 14)) * -90}px)`, boxShadow: "0 26px 0 -8px rgba(0,0,0,.55)" }}>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 74, lineHeight: 1.0, letterSpacing: "-0.045em", color: INK, whiteSpace: "nowrap" }}>Send the link.<br />Keep the secret.</div>
        <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 28, color: INK, marginTop: 14 }}>It opens as a puzzle, with a guide.</div>
      </div>
    </Gallery>
  );
};

/* ---------------- 3. Show me ---------------- */
// the take is 1920 wide; the picture and the button fill the frame when it is shown at 1500
const Reveal: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 165), done = after(f, 100);
  return (
    <Gallery f={f + 210} lamps={[560, 1380]}>
      <Op x={0} y={0} w={150} h={FLOOR} rows={13} f={f} />
      <Push p={p} to={1.03} at="45% 60%"><Hung x={424} y={196} w={1328} h={747}><OffthreadVideo src={staticFile("rec/real/hidden-show.mp4")} trimBefore={8} muted style={{ width: "100%", height: "100%" }} /></Hung></Push>
      <div style={{ position: "absolute", left: 398, top: 36 }}>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 82, letterSpacing: "-0.045em", color: PAPER, whiteSpace: "nowrap", opacity: io(f, 6, 18) }}>Can’t see it? <span style={{ color: YELLOW }}>Slide a copy over it.</span></div>
      </div>
      <div style={{ position: "absolute", left: 52, top: 640, width: 316, background: PAPER, padding: "20px 26px 24px", opacity: Math.min(1, done * 2), transform: `translateX(${(1 - done) * -80}px)`, boxShadow: "0 22px 0 -8px rgba(0,0,0,.55)" }}>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 57, letterSpacing: "-0.045em", whiteSpace: "nowrap", color: INK }}>{SHIFT} pixels</div>
        <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 25, lineHeight: 1.28, color: "#3B3B40" }}>to the side. Where the copies match, it goes dark. The rest is the logo.</div>
      </div>
    </Gallery>
  );
};

/* ---------------- 4. the end card ---------------- */
const End: React.FC = () => {
  const f = useCurrentFrame(), pill = after(f, 18), step = lin(f, 0, 90);
  return (
    <Gallery f={f + 360} lamps={[1430]}>
      <Op x={960} y={0} w={960} h={FLOOR} rows={8} f={f} />
      <Push p={step} to={1.03} at="75% 45%">
        <Hung x={1120} y={174} w={640} h={640} on={after(f, 3, 130, 16)}><Img src={staticFile("rec/real/hidden-wide.png")} style={{ position: "absolute", left: -249, top: 0, height: 640, width: 1138 }} /></Hung>
      </Push>
      <div style={{ position: "absolute", left: 98, top: 62, width: 206, height: 206, background: "linear-gradient(160deg, #FFE24D, #FFD400 45%, #E9B900)", boxShadow: "inset 0 2px 0 #FFF3A8, 0 20px 0 -8px rgba(0,0,0,.6)" }} />
      <Coin x={201} y={165} size={82} turn={[0.2 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.012]} />
      <div style={{ position: "absolute", left: 94, top: 300 }}><Two f={f} lines={["Hide yours", "in plain sight."]} size={120} from={3} /></div>
      <div style={{ position: "absolute", left: 98, top: 602, opacity: Math.min(1, pill * 2), transform: `translateX(${(1 - pill) * -60}px)`, background: YELLOW, color: INK, fontFamily: DISPLAY, fontWeight: 800, fontSize: 48, letterSpacing: "-0.02em", padding: "16px 32px 21px", boxShadow: "0 22px 0 -8px rgba(0,0,0,.6)" }}>lumeo.technology/hidden</div>
      <div style={{ position: "absolute", left: 100, top: 732, fontFamily: TEXT, fontWeight: 600, fontSize: 30, lineHeight: 1.35, color: MUTED, opacity: io(f, 26, 38) }}>Not everyone can see this kind of picture.<br />That’s what Show me is for.</div>
    </Gallery>
  );
};

/** The cut: nine rows of the next shot slide in, one from the left, the next from the right, each led by a row of triangles. */
const ROWS = 9, RH = 120;
const Shift: React.FC<{ first: boolean; children: React.ReactNode }> = ({ first, children }) => {
  const f = useCurrentFrame(), LEAD = 360;
  const row = (r: number) => { const t = lin(f, r * 0.5, CUT - 4 + r * 0.5); return first ? 1 : t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; };
  const at = Array.from({ length: ROWS }, (_, r) => (1920 + LEAD) * row(r)), open = at.every((x) => x >= 1920 + LEAD);
  const clip = at.map((x, r) => { const w = Math.max(0, Math.min(1920, x - LEAD)); return r % 2 ? `M${1920 - w} ${r * RH}H1920V${(r + 1) * RH}H${1920 - w}Z` : `M0 ${r * RH}H${w}V${(r + 1) * RH}H0Z`; }).join("");
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: open ? undefined : `path("${clip}")` }}>{children}</AbsoluteFill>
      {!open && (
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          {at.map((x, r) => (
            <g key={r} transform={r % 2 ? `translate(${1920 - x + LEAD} ${r * RH}) scale(-1 1)` : `translate(${x - LEAD} ${r * RH})`}>
              <rect width={LEAD} height={RH} fill={r === 4 ? YELLOW : PAPER} />
              {[0, 1, 2].map((i) => <path key={i} d={`M${i * RH} 0L${(i + 1) * RH} 0L${i * RH} ${RH}Z`} fill={INK} />)}
            </g>
          ))}
        </svg>
      )}
    </AbsoluteFill>
  );
};

const SHOTS = [Opening, Puzzle, Reveal, End];
export const RealHiddenFilm: React.FC = () => (
  <AbsoluteFill style={{ background: INK, overflow: "hidden" }}>
    {SHOTS.map((Shot, i) => (
      <Sequence key={i} from={HIDDEN_CUTS[i]} durationInFrames={(HIDDEN_CUTS[i + 1] ?? HIDDEN_FRAMES) - HIDDEN_CUTS[i] + (i < SHOTS.length - 1 ? CUT + 4 : 0)}><Shift first={i === 0}><Shot /></Shift></Sequence>
    ))}
    <Audio src={staticFile("audio/lumeo-real-hidden.wav")} />
  </AbsoluteFill>
);
