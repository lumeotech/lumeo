import React from "react";
import { AbsoluteFill, Easing, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Backdrop, Burst, C, DISPLAY, MONO, TEXT, Wordmark, io, sunsetText } from "./Ad";

/**
 * Studio launch demo, 22 s at 30 fps. Every frame of the product is a real screenshot of Lumeo Studio, captured by a
 * scripted browser (public/demo, shots.json). A virtual camera zooms into each step and a cursor clicks the real
 * targets. No crypto wording.
 */
export const DEMO_FPS = 30;
export const DEMO_FRAMES = 660;

const SW = 1920, SH = 1080; // screenshot size
const typed = ["03", "06", "09", "12", "15", "18", "21", "24", "27", "30", "33", "36", "39", "42", "45"].map((n) => `04-type-${n}`);

type Key = { f: number; x: number; y: number; s: number };
// Camera: focus point in screenshot pixels and zoom, eased between keys.
const CAMERA: Key[] = [
  { f: 0, x: 960, y: 560, s: 1 },
  { f: 40, x: 960, y: 560, s: 1 },
  { f: 70, x: 470, y: 520, s: 1.75 },
  { f: 175, x: 470, y: 520, s: 1.75 },
  { f: 205, x: 1420, y: 560, s: 1.55 },
  { f: 235, x: 1420, y: 560, s: 1.55 },
  { f: 262, x: 1150, y: 640, s: 1.3 },
  { f: 345, x: 1150, y: 640, s: 1.3 },
  { f: 370, x: 1420, y: 900, s: 1.6 },
  { f: 415, x: 1420, y: 900, s: 1.6 },
  { f: 440, x: 960, y: 560, s: 1 },
  { f: 505, x: 960, y: 560, s: 1 },
  { f: 525, x: 1150, y: 560, s: 1.35 },
  { f: 575, x: 1150, y: 560, s: 1.35 },
];

// What the screen shows, by frame.
const SCREENS: { f: number; img: string }[] = [
  { f: 0, img: "00-start" },
  { f: 88, img: "01-logo" },
  { f: 118, img: "02-color-0" },
  { f: 138, img: "02-color-1" },
  { f: 158, img: "02-color-2" },
  { f: 222, img: "03-format" },
  ...typed.map((img, i) => ({ f: 268 + i * 5, img })),
  { f: 350, img: "05-checked" },
  { f: 432, img: "06-all" },
  { f: 505, img: "07-download" },
];

// Cursor path: target in screenshot pixels and an optional click at that frame.
const CURSOR: { f: number; x: number; y: number; click?: boolean }[] = [
  { f: 40, x: 960, y: 700 },
  { f: 78, x: 414, y: 378, click: true },
  { f: 108, x: 475, y: 487, click: true },
  { f: 128, x: 464, y: 533, click: true },
  { f: 148, x: 464, y: 579, click: true },
  { f: 212, x: 1497, y: 373, click: true },
  { f: 255, x: 1497, y: 793, click: true },
  { f: 385, x: 1585, y: 990 },
  { f: 425, x: 747, y: 319, click: true },
  { f: 540, x: 1497, y: 628, click: true },
];

const CAPTIONS: { from: number; to: number; n: string; text: string }[] = [
  { from: 60, to: 178, n: "1", text: "Drop in your logo and colors" },
  { from: 192, to: 240, n: "2", text: "Pick a format" },
  { from: 252, to: 352, n: "3", text: "Write one sentence" },
  { from: 360, to: 422, n: "✓", text: "Six brand checks on every layout" },
  { from: 430, to: 500, n: "⊞", text: "Every format at once" },
  { from: 512, to: 585, n: "↓", text: "Download every PNG" },
];

const lerpKeys = (frame: number, keys: Key[]) => {
  let i = keys.findIndex((k) => k.f > frame);
  if (i === -1) return keys[keys.length - 1];
  if (i === 0) return keys[0];
  const a = keys[i - 1], b = keys[i];
  const t = Easing.inOut(Easing.cubic)((frame - a.f) / (b.f - a.f));
  return { f: frame, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, s: a.s + (b.s - a.s) * t };
};

function cursorAt(frame: number) {
  let i = CURSOR.findIndex((k) => k.f > frame);
  if (i === -1) return { ...CURSOR[CURSOR.length - 1], press: 0 };
  if (i === 0) return { ...CURSOR[0], press: 0 };
  const a = CURSOR[i - 1], b = CURSOR[i];
  const span = b.f - a.f, move = Math.min(span, 22);
  const t = Easing.inOut(Easing.cubic)(Math.max(0, Math.min(1, (frame - (b.f - move)) / move)));
  const last = CURSOR.filter((k) => k.click && k.f <= frame).pop();
  const press = last ? Math.max(0, 1 - (frame - last.f) / 14) : 0;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, press, clickAt: last?.f };
}

/** The product, in a browser frame, with the camera and the cursor. */
const Screen: React.FC = () => {
  const frame = useCurrentFrame();
  const FW = 1600, FH = 900, BAR = 44; // frame size on the 1920x1080 canvas
  const cam = lerpKeys(frame, CAMERA);
  const k = (FW / SW) * cam.s;
  // Keep the camera inside the screenshot.
  const halfW = FW / 2 / k, halfH = FH / 2 / k;
  const fx = Math.min(SW - halfW, Math.max(halfW, cam.x)), fy = Math.min(SH - halfH, Math.max(halfH, cam.y));
  const tx = FW / 2 - fx * k, ty = FH / 2 - fy * k;
  const shot = [...SCREENS].reverse().find((s) => s.f <= frame)!.img;
  const cur = cursorAt(frame);
  const cx = tx + cur.x * k, cy = ty + cur.y * k;
  const ripple = cur.clickAt !== undefined ? (frame - cur.clickAt) / 18 : 2;
  return (
    <div style={{ width: FW, borderRadius: 22, overflow: "hidden", background: "#0f0d0c", boxShadow: "0 0 0 1px rgba(255,255,255,.12), 0 60px 160px -40px rgba(0,0,0,.8), 0 40px 120px -60px rgba(255,107,53,.45)" }}>
      <div style={{ height: BAR, display: "flex", alignItems: "center", justifyContent: "center", background: "#161312", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
        <div style={{ fontFamily: MONO, fontSize: 16, color: "#a29d95", background: "rgba(255,255,255,.05)", padding: "5px 18px", borderRadius: 999 }}>lumeo.technology/studio</div>
      </div>
      <div style={{ width: FW, height: FH, position: "relative", overflow: "hidden" }}>
        <Img src={staticFile(`demo/${shot}.png`)} style={{ position: "absolute", left: 0, top: 0, width: SW, height: SH, transformOrigin: "0 0", transform: `translate(${tx}px, ${ty}px) scale(${k})` }} />
        {ripple >= 0 && ripple < 1 && (
          <div style={{ position: "absolute", left: cx - 30, top: cy - 30, width: 60, height: 60, borderRadius: 999, border: `3px solid ${C.ember}`, opacity: 1 - ripple, transform: `scale(${0.4 + ripple})` }} />
        )}
        <svg width="34" height="40" viewBox="0 0 34 40" style={{ position: "absolute", left: cx - 4, top: cy - 3, transform: `scale(${1 - 0.15 * cur.press})`, transformOrigin: "4px 3px", filter: "drop-shadow(0 4px 10px rgba(0,0,0,.5))", opacity: frame < 30 ? 0 : 1 }}>
          <path d="M4 3 L4 31 L11.5 24 L17 36 L22 33.5 L16.5 22 L27 22 Z" fill="#fff" stroke="#0b0a0a" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  );
};

const Caption: React.FC = () => {
  const frame = useCurrentFrame();
  const c = CAPTIONS.find((x) => frame >= x.from && frame <= x.to);
  if (!c) return null;
  const t = Math.min(io(frame, c.from, c.from + 10), io(frame, c.to - 8, c.to, 1, 0));
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 34, display: "flex", justifyContent: "center", opacity: t, transform: `translateY(${(1 - t) * 14}px)` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 24px 12px 14px", borderRadius: 999, background: "rgba(20,18,17,.9)", boxShadow: "0 0 0 1px rgba(255,255,255,.12), 0 20px 50px rgba(0,0,0,.5)" }}>
        <span style={{ display: "grid", placeItems: "center", width: 34, height: 34, borderRadius: 999, background: "linear-gradient(135deg,#ffb627,#ff6b35 40%,#e0348c)", fontFamily: MONO, fontSize: 16, fontWeight: 500, color: "#fff" }}>{c.n}</span>
        <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 30, letterSpacing: "-0.02em", color: C.cream }}>{c.text}</span>
      </div>
    </div>
  );
};

const Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 200 } });
  const out = io(frame, 62, 78, 1, 0);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: out }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 30, transform: `scale(${0.94 + 0.06 * s})`, opacity: s }}>
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <Burst size={110} grow={io(frame, 0, 26)} />
          <Wordmark size={96} />
        </div>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 88, letterSpacing: "-0.04em", color: C.cream, opacity: io(frame, 14, 30) }}>
          Studio is <span style={sunsetText(frame)}>open.</span>
        </div>
        <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 30, color: "#a29d95", opacity: io(frame, 24, 40) }}>Preview · runs in your browser</div>
      </div>
    </AbsoluteFill>
  );
};

const Demo: React.FC = () => {
  const frame = useCurrentFrame();
  const t = Math.min(io(frame, 70, 88), io(frame, 572, 590, 1, 0));
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: t, transform: `translateY(${(1 - t) * 30}px) scale(${0.97 + 0.03 * t})` }}>
      <div style={{ marginTop: -70, transform: "scale(0.93)" }}><Screen /></div>
    </AbsoluteFill>
  );
};

const Outro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 200 } });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 34, opacity: s, transform: `scale(${0.95 + 0.05 * s})` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <Burst size={100} />
          <Wordmark size={88} />
        </div>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 76, letterSpacing: "-0.04em", color: C.cream, textAlign: "center", lineHeight: 1.05 }}>
          One brand kit.<br /><span style={sunsetText(frame)}>Every visual.</span>
        </div>
        <div style={{ opacity: io(frame, 18, 34), padding: "16px 32px", borderRadius: 999, fontFamily: MONO, fontSize: 28, color: C.cream, background: "rgba(20,18,17,.85)", boxShadow: "0 0 0 1px rgba(255,255,255,.14)" }}>
          lumeo.technology/studio
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const StudioDemo: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Backdrop />
    <Sequence durationInFrames={80}><Intro /></Sequence>
    <Sequence from={70} durationInFrames={520}>
      <Sequence from={-70}><DemoClock /></Sequence>
    </Sequence>
    <Sequence from={580}><Outro /></Sequence>
  </AbsoluteFill>
);

/** The demo uses absolute frames for its camera, cursor and captions, so it runs on the composition clock. */
const DemoClock: React.FC = () => (
  <>
    <Demo />
    <Caption />
  </>
);

/** A still for the launch post: the all-formats view in the frame, with the headline. */
export const StudioCard: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Backdrop />
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 70 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <Burst size={54} />
        <Wordmark size={48} />
      </div>
      <div style={{ marginTop: 22, fontFamily: DISPLAY, fontWeight: 800, fontSize: 70, letterSpacing: "-0.04em", color: C.cream }}>
        Studio is <span style={sunsetText(0)}>open.</span>
      </div>
      <div style={{ marginTop: 10, fontFamily: TEXT, fontWeight: 500, fontSize: 26, color: "#a29d95" }}>One brand kit, one sentence, every format. In preview at lumeo.technology/studio</div>
      <div style={{ marginTop: 48, transform: "scale(0.82)", transformOrigin: "top center" }}><StillScreen /></div>
    </AbsoluteFill>
  </AbsoluteFill>
);

const StillScreen: React.FC = () => (
  <div style={{ width: 1600, borderRadius: 22, overflow: "hidden", background: "#0f0d0c", boxShadow: "0 0 0 1px rgba(255,255,255,.12), 0 60px 160px -40px rgba(0,0,0,.8), 0 40px 120px -60px rgba(255,107,53,.5)" }}>
    <div style={{ height: 44, display: "flex", alignItems: "center", justifyContent: "center", background: "#161312", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
      <div style={{ fontFamily: MONO, fontSize: 16, color: "#a29d95", background: "rgba(255,255,255,.05)", padding: "5px 18px", borderRadius: 999 }}>lumeo.technology/studio</div>
    </div>
    <div style={{ width: 1600, height: 760, overflow: "hidden", position: "relative" }}>
      <Img src={staticFile("demo/06-all.png")} style={{ position: "absolute", left: -110, top: -255, width: SW * 0.95, height: SH * 0.95 }} />
    </div>
  </div>
);
