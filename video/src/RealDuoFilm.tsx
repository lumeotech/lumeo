import React from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY, MONO, TEXT, io } from "./Ad";
import { CoinShadow, pop } from "./Finish";
import { Coin, lin } from "./RealShared";
import takes from "./real-duo-takes.json";

/**
 * Two in one picture (/duo), from a real take of the page with a made-up cafe kit, Halfday (scripts/record-real-duo.mjs),
 * and the PNG it saved, laid over plain white and plain black with nothing else done to it. 15 s at 30 frames a second.
 * Its look is "day and night": the same room twice, once in white lacquer and once in black, met at one hard chrome line.
 * The line slides with the page's own switch, over the saved file, and across the frame as the cut. The coin is the only 3D.
 */
const T = takes as unknown as { duo: Record<string, number>; png: { name: string; bytes: number } };
export const DUO_FRAMES = 450;
export const DUO_CUTS = [0, 84, 236, 350];
export const WIPE = 18;
/** The take runs slowly on the light side, then faster from the click on: the dark side starts to slide 19 frames after `flip`. */
const CLICK = T.duo.flip + 17, SLOW = 0.7, FAST = 1.75;
/** The frame of the first shot of the page on which its dark side starts to slide in, and how long it takes. */
export const FLIP = 40, FLIP_LEN = 11;
/** Over the saved file the line goes all the way across, then rests in the middle of the sheet. */
export const SWEEP = [16, 46, 64, 92] as const, REST = 1400;
const INK = "#0B0B0E", PAPER = "#FFFFFF", RED = "#C8371F", CORAL = "#FF7B57";
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const glide = (f: number, a: number, b: number, from: number, to: number) => from + (to - from) * ease(lin(f, a, b));
const after = (f: number, at: number, k = 170, d = 15) => (f < at ? 0 : pop(f, at, 30, k, d));

/** One lacquer room: three tall panels with hard reflections, and a floor that mirrors them. */
const Room: React.FC<{ dark: boolean; f: number }> = ({ dark, f }) => {
  const FLOOR = 830, seams = [-120, 380, 1010, 1640, 2160], shine = dark ? "255,255,255" : "120,130,150";
  const wall = (
    <>
      {seams.slice(0, -1).map((x, i) => {
        const w = seams[i + 1] - x, s = 60 + ((f * 0.7 + i * 90) % (w * 1.6)) - w * 0.3;
        return (
          <div key={i} style={{ position: "absolute", left: x, top: 0, width: w - 6, height: FLOOR, overflow: "hidden", background: dark ? "linear-gradient(100deg, #17171C 0%, #0A0A0D 40%, #050507 100%)" : "linear-gradient(100deg, #FFFFFF 0%, #F3F4F7 45%, #E3E6EC 100%)", boxShadow: dark ? "inset 2px 0 0 rgba(255,255,255,.2), inset -2px 0 0 #000" : "inset 3px 0 0 #fff, inset -3px 0 0 rgba(90,100,120,.28)" }}>
            <div style={{ position: "absolute", inset: 0, background: `rgba(${shine},${dark ? 0.075 : 0.085})`, clipPath: `polygon(${s}px 0, ${s + w * 0.22}px 0, ${s + w * 0.22 - 260}px 100%, ${s - 260}px 100%)` }} />
            <div style={{ position: "absolute", inset: 0, background: `rgba(${shine},${dark ? 0.05 : 0.06})`, clipPath: `polygon(${s + w * 0.27}px 0, ${s + w * 0.31}px 0, ${s + w * 0.31 - 260}px 100%, ${s + w * 0.27 - 260}px 100%)` }} />
          </div>
        );
      })}
    </>
  );
  return (
    <AbsoluteFill style={{ background: dark ? "#000" : "#CDD2DC" }}>
      {wall}
      <div style={{ position: "absolute", left: 0, top: FLOOR, width: 1920, height: 250, overflow: "hidden" }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: 1920, height: FLOOR, transform: "scaleY(-1)" }}>{wall}</div>
        <div style={{ position: "absolute", inset: 0, background: dark ? "linear-gradient(180deg, rgba(0,0,0,.25), rgba(0,0,0,.86))" : "linear-gradient(180deg, rgba(214,219,229,.3), rgba(180,187,202,.86))" }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 3, background: dark ? "rgba(255,255,255,.35)" : "#fff" }} />
      </div>
    </AbsoluteFill>
  );
};
/** The hard line itself: a chrome edge the height of the frame. */
const Edge: React.FC<{ x: number }> = ({ x }) => x > -10 && x < 1930 ? (
  <div style={{ position: "absolute", left: x - 6, top: 0, width: 12, height: 1080, background: "linear-gradient(90deg, #8B93A3 0%, #FFFFFF 22%, #5B6270 46%, #E9EDF5 60%, #2A2D36 100%)", boxShadow: "0 0 24px rgba(0,0,0,.35)" }} />
) : null;
/** The same scene in both rooms, day to the left of `x` and night to the right. */
const Both: React.FC<{ x: number; f: number; draw: (dark: boolean) => React.ReactNode }> = ({ x, f, draw }) => (
  <AbsoluteFill>
    {x > 0 && <AbsoluteFill><Room dark={false} f={f} />{draw(false)}</AbsoluteFill>}
    {x < 1920 && <AbsoluteFill style={{ clipPath: `inset(0 0 0 ${Math.max(0, x)}px)` }}><Room dark f={f} />{draw(true)}</AbsoluteFill>}
    <Edge x={x} />
  </AbsoluteFill>
);

const Two: React.FC<{ f: number; dark: boolean; lines: [string, string?]; size: number; from?: number; center?: boolean }> = ({ f, dark, lines, size, from = 0, center }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.03, letterSpacing: "-0.045em", whiteSpace: "nowrap", textAlign: center ? "center" : "left" }}>
    {lines.map((l, k) => l && (
      <div key={k} style={{ overflow: "hidden", paddingBottom: size * 0.12 }}>
        <div style={{ color: k ? (dark ? CORAL : RED) : dark ? PAPER : INK, transform: `translateY(${(1 - io(f, from + k * 5, from + k * 5 + 16)) * 115}%)` }}>{l}</div>
      </div>
    ))}
  </div>
);
/** A sheet of the page's own color with the saved PNG on it, framed in lacquer. */
const Sheet: React.FC<{ x: number; y: number; size: number; dark: boolean }> = ({ x, y, size, dark }) => (
  <div style={{ position: "absolute", left: x, top: y, width: size, height: size, borderRadius: size * 0.035, background: dark ? "#000000" : "#FFFFFF", boxShadow: dark ? "0 0 0 2px #4A4A54, 0 0 0 12px #111115, 0 0 0 13px rgba(255,255,255,.28), 0 50px 80px #000" : "0 0 0 2px #C9CED8, 0 0 0 12px #F7F8FA, 0 0 0 13px #AEB5C3, 0 50px 80px rgba(50,60,85,.4)" }}>
    <Img src={staticFile("rec/real/duo-saved.png")} style={{ width: "100%", height: "100%", display: "block" }} />
  </div>
);

/* 1. The problem. */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), x = 1230 + Math.sin(f / 22) * 46 - f * 1.1;
  return (
    <AbsoluteFill>
      <Both x={x} f={f} draw={(dark) => <div style={{ position: "absolute", left: 100, top: 552 }}><Two f={f} dark={dark} from={3} lines={["Is their screen light or dark?", "You can’t pick. Use both."]} size={122} /></div>} />
      <CoinShadow x={x} y={268} size={200} color="rgba(0,0,0,.45)" />
      <Coin x={x} y={268} size={200} turn={[0.18 + Math.sin(f / 24) * 0.05, -0.7 + f * 0.015]} warm="#FFF7EE" />
    </AbsoluteFill>
  );
};

/* 2. The real page: the whole room follows its switch. */
const Page: React.FC = () => {
  const f = useCurrentFrame(), x = glide(f, FLIP, FLIP + FLIP_LEN, 1926, -6), W = 1376, H = (W * 9) / 16, up = after(f, 0, 120, 18);
  const take = (from: number, rate: number) => <OffthreadVideo src={staticFile("rec/real/duo.mp4")} trimBefore={Math.round(from)} playbackRate={rate} muted style={{ width: "100%", height: "100%", display: "block", transform: "scale(1.008)" }} />;
  return (
    <AbsoluteFill>
      <Both x={x} f={f + 84} draw={(dark) => (
        <>
          <div style={{ position: "absolute", left: 0, right: 0, top: 50 }}><Two f={f} dark={dark} from={2} center lines={[dark ? "On dark: your message." : "On light: your logo."]} size={112} /></div>
          <div style={{ position: "absolute", left: (1920 - W) / 2 - 16, top: 220 + (1 - up) * 80, width: W + 32, height: H + 32, borderRadius: 26, background: dark ? "linear-gradient(170deg, #5E5E69, #1A1A1F 5%, #0B0B0E 60%, #000)" : "linear-gradient(170deg, #FFFFFF, #F2F4F8 6%, #D9DDE6 60%, #B8BFCC)", boxShadow: dark ? "inset 0 2px 0 rgba(255,255,255,.4), 0 0 0 1px #000, 0 50px 90px #000" : "inset 0 2px 0 #fff, 0 0 0 1px rgba(100,110,130,.35), 0 50px 90px rgba(50,60,85,.45)" }} />
        </>
      )} />
      <div style={{ position: "absolute", left: (1920 - W) / 2, top: 236 + (1 - up) * 80, width: W, height: H, borderRadius: 13, overflow: "hidden" }}>
        {f < FLIP ? take(CLICK - FLIP * SLOW, SLOW) : <Sequence from={FLIP} layout="none">{take(CLICK, FAST)}</Sequence>}
      </div>
    </AbsoluteFill>
  );
};

/* 3. The saved file on white and on black. */
const kb = `${Math.round(T.png.bytes / 1024)} KB`;
const Saved: React.FC = () => {
  const f = useCurrentFrame(), [a, b, c, d] = SWEEP, x = f < c ? glide(f, a, b, 1926, -6) : glide(f, c, d, -6, REST), S = 800;
  return (
    <Both x={x} f={f + 236} draw={(dark) => (
      <>
        <Sheet x={REST - S / 2} y={118} size={S} dark={dark} />
        <div style={{ position: "absolute", left: 100, top: 300 }}><Two f={f} dark={dark} from={3} lines={["One PNG,", "both times."]} size={150} /></div>
        <div style={{ position: "absolute", left: 106, top: 668, opacity: io(f, 12, 24), color: dark ? "rgba(255,255,255,.82)" : "#33363F" }}>
          <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 32 }}>{T.png.name}</div>
          <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 32, marginTop: 10 }}>{kb}, as the page saved it</div>
        </div>
      </>
    )} />
  );
};

/* 4. The end card. */
const End: React.FC = () => {
  const f = useCurrentFrame(), x = 960 + Math.sin(f / 26) * 26, side = after(f, 6, 130, 18), pill = after(f, 18);
  return (
    <AbsoluteFill>
      <Both x={x} f={f + 350} draw={(dark) => (
        <>
          <div style={{ transform: `translateY(${(1 - side) * 60}px)`, opacity: Math.min(1, side * 1.6) }}><Sheet x={dark ? 1500 : 90} y={400} size={330} dark={dark} /></div>
          <div style={{ position: "absolute", left: 0, right: 0, top: 330 }}><Two f={f} dark={dark} from={3} center lines={["One PNG.", "Two pictures."]} size={156} /></div>
          <div style={{ position: "absolute", left: 0, right: 0, top: 900, textAlign: "center", opacity: io(f, 26, 38), fontFamily: TEXT, fontWeight: 600, fontSize: 30, wordSpacing: "0.04em", color: dark ? "rgba(255,255,255,.85)" : "#2B2E37" }}>For sites that keep a PNG see-through.</div>
        </>
      )} />
      <CoinShadow x={960} y={176} size={100} color="rgba(0,0,0,.4)" />
      <Coin x={960} y={176} size={100} turn={[0.18, -0.55 + f * 0.013]} warm="#FFF7EE" />
      <div style={{ position: "absolute", left: 0, right: 0, top: 748, display: "flex", justifyContent: "center", opacity: Math.min(1, pill * 1.6), transform: `translateY(${(1 - pill) * 26}px)` }}>
        <div style={{ borderRadius: 999, padding: "20px 44px 25px", background: "linear-gradient(177deg, #FF9A7B 0%, #EF5A37 48%, #C8371F 52%, #E44E2C 100%)", boxShadow: "inset 0 2px 0 rgba(255,255,255,.65), 0 0 0 3px #fff, 0 26px 50px rgba(0,0,0,.45)", fontFamily: DISPLAY, fontWeight: 800, fontSize: 54, letterSpacing: "-0.025em", color: "#fff", textShadow: "0 2px 3px rgba(90,15,0,.5)" }}>lumeo.technology/duo</div>
      </div>
    </AbsoluteFill>
  );
};

/** The cut: the chrome line slides across the frame, the next shot behind it; left to right, then right to left. */
const Slide: React.FC<{ i: number; children: React.ReactNode }> = ({ i, children }) => {
  const f = useCurrentFrame(), k = i ? ease(lin(f, 0, WIPE)) : 1, back = i % 2 === 0, x = (back ? 1 - k : k) * 1932 - 6;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: k >= 1 ? undefined : back ? `inset(0 0 0 ${Math.max(0, x)}px)` : `inset(0 ${Math.max(0, 1920 - x)}px 0 0)` }}>{children}</AbsoluteFill>
      {k < 1 && <Edge x={x} />}
    </AbsoluteFill>
  );
};

const SHOTS = [<Opening key="o" />, <Page key="p" />, <Saved key="s" />, <End key="e" />];
export const RealDuoFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => (
      <Sequence key={i} from={DUO_CUTS[i]} durationInFrames={(DUO_CUTS[i + 1] ?? DUO_FRAMES) - DUO_CUTS[i] + (i < SHOTS.length - 1 ? WIPE : 0)}><Slide i={i}>{shot}</Slide></Sequence>
    ))}
    <Audio src={staticFile("audio/lumeo-real-duo.wav")} />
  </AbsoluteFill>
);
