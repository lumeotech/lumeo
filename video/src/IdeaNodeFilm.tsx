import React from "react";
import { AbsoluteFill, Audio, continueRender, delayRender, Sequence, staticFile, useCurrentFrame } from "remotion";
import { loadFont } from "@remotion/google-fonts/Anton";
import { DISPLAY, MONO, io } from "./Ad";
import { pop, Push } from "./Finish";
import { Coin, lin } from "./RealShared";

/**
 * One picture drawn by a GPU node, from its words to its receipt. 15 s at 30 frames a second, 120 beats a minute.
 * Real: the wave is the output file of job 0x683f3ada…2bc2, taken from its receipt on lumeo.technology/compute/r/<id>
 * (2026-12-26; the file's SHA-256 is the one on the receipt), and every word and figure beside it is from that same
 * receipt: the whole prompt, 768 × 768, 30 steps, seed 41862, filed 2026-12-18 00:36:12 UTC, 15.3 s from filed to
 * ended, status verified. The three pictures after it are three other verified jobs, each with words from its
 * own prompt: 0xca7c4241… (agate), 0x121e3bbf… (stairs), 0xa31e5652… (ridges).
 * Ours: the halftone (the files are plain grey pictures) and the way the picture resolves over the 30 steps; the
 * shot says so. Nothing here says a node is online now, and nothing says this receipt is onchain (not checked).
 * Its look is "newsprint giant": billboard halftone, black, paper white and one hot orange, glossy perforated job
 * tickets, a rubber stamp, and every cut is a ticket tear. The glossy coin is the only 3D.
 */
export const NODE_FRAMES = 450, NODE_CUTS = [0, 75, 150, 225, 315, 375];
const HEAD = loadFont("normal", { subsets: ["latin"] }).fontFamily;
const TEAR = 14, INK = "#0B0B0C", PAPER = "#F5F1E7", HOT = "#FF5A1C", STAMP = "#BF3000";
const PROMPT = "giant ocean wave breaking, curling crest, spray, black and white photography, dramatic side light, deep black shadows, high contrast, minimal, sharp focus, 8k";
const JOB = "0x683f…2bc2";
const after = (f: number, at: number, k = 190, d = 15) => (f < at ? 0 : pop(f, at, 30, k, d));

/* ---------------- the press: a picture as a crisp halftone ---------------- */
const loaded = new Map<string, HTMLImageElement>();
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
type Plate = { src: string; w: number; h: number; at: [number, number, number]; pitch?: number; photo?: number; ink?: string; paper?: string; t?: number };
/** `at` is the crop in the 768 px file: left, top, width. `photo`: how much of the plain grey picture shows through. `t` (0 to 1): how far it has resolved. */
const Press: React.FC<Plate> = ({ src, w, h, at: [sx, sy, sw], pitch = 7, photo = 0.62, ink = INK, paper = PAPER, t = 1 }) => {
  const ref = React.useRef<HTMLCanvasElement>(null);
  React.useLayoutEffect(() => {
    const draw = (img: HTMLImageElement) => {
      const c = ref.current?.getContext("2d");
      if (!c) return;
      const p = Math.round(pitch + (40 - pitch) * (1 - t) ** 1.6), amp = 0.95 * (1 - t) ** 1.15, small = Math.round(6 * (w / 6) ** Math.min(1, 0.12 + t * 0.9)), sh = (sw * h) / w;
      const tiny = new OffscreenCanvas(small, Math.max(3, Math.round((small * h) / w))), q = tiny.getContext("2d")!;
      c.imageSmoothingQuality = q.imageSmoothingQuality = "high";
      if (t < 1) { q.drawImage(img, sx, sy, sw, sh, 0, 0, tiny.width, tiny.height); c.drawImage(tiny, 0, 0, w, h); } else c.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
      const px = c.getImageData(0, 0, w, h), d = px.data, A = rgb(ink), B = rgb(paper), k = Math.SQRT1_2 / p, aa = 1.25 / p;
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
        const a = (x + y) * k, b = (x - y) * k;
        let g = d[i] / 255;
        g += (g * g * (3 - 2 * g) - g) * 0.6;
        if (amp > 0) { const n = Math.sin(Math.round(a) * 127.1 + Math.round(b) * 311.7) * 43758.5453; g = g * (1 - amp) + (n - Math.floor(n)) * amp; }
        const th = 0.5 - 0.235 * (Math.cos(6.28319 * a) + Math.cos(6.28319 * b)), dot = Math.min(1, Math.max(0, (g - th) / (2 * aa) + 0.5)), m = photo * t, v = dot * (1 - m) + g * m;
        d[i] = A[0] + (B[0] - A[0]) * v; d[i + 1] = A[1] + (B[1] - A[1]) * v; d[i + 2] = A[2] + (B[2] - A[2]) * v;
      }
      c.putImageData(px, 0, 0);
    };
    const have = loaded.get(src);
    if (have) return draw(have);
    const wait = delayRender(src), img = new Image();
    img.onload = () => { loaded.set(src, img); draw(img); continueRender(wait); };
    img.src = staticFile(`idea-node/${src}.png`);
  }, [src, w, h, sx, sy, sw, pitch, photo, ink, paper, t]);
  return <canvas ref={ref} width={w} height={h} style={{ display: "block", width: w, height: h }} />;
};

/* ---------------- printed parts ---------------- */
/** Headline set on a pasted strip, with a hard shadow. */
const Strip: React.FC<{ size: number; hot?: boolean; shadow?: string; children: React.ReactNode }> = ({ size, hot, shadow = "rgba(0,0,0,.55)", children }) => (
  <div style={{ display: "inline-block", fontFamily: HEAD, fontSize: size, lineHeight: 1, whiteSpace: "nowrap", color: hot ? INK : PAPER, padding: `${size * 0.13}px ${size * 0.2}px ${size * 0.17}px`, background: hot ? `linear-gradient(176deg, #FF8A55 0%, ${HOT} 26%, ${HOT} 74%, #F04A0C 100%)` : "linear-gradient(176deg, #37373B 0%, #151517 24%, #0B0B0C 100%)", boxShadow: `inset 0 3px 0 rgba(255,255,255,${hot ? 0.55 : 0.28}), ${size * 0.09}px ${size * 0.1}px 0 ${shadow}` }}>{children}</div>
);
/** A glossy ticket: bites along both short sides, a real row of holes where the stub tears off, a glare, a hard shadow. */
const Ticket: React.FC<{ w: number; h: number; stub?: number; hot?: boolean; glare?: number; shadow?: string; children?: React.ReactNode }> = ({ w, h, stub, hot, glare = 0.4, shadow = "rgba(0,0,0,.6)", children }) => {
  const holes = [`radial-gradient(circle 15px at 0 50%, transparent 14px, #000 15px) 0 0/100% ${h / Math.round(h / 46)}px`, `radial-gradient(circle 15px at 100% 50%, transparent 14px, #000 15px) 0 0/100% ${h / Math.round(h / 46)}px`, ...(stub ? [`radial-gradient(circle 7px at ${stub}px 50%, transparent 6px, #000 7px) 0 0/100% ${h / Math.round(h / 26)}px`] : [])].join(", ");
  const cut: React.CSSProperties = { position: "absolute", inset: 0, WebkitMask: holes, WebkitMaskComposite: "source-in", mask: holes, maskComposite: "intersect" };
  return (
    <div style={{ position: "relative", width: w, height: h }}>
      <div style={{ ...cut, background: shadow, transform: "translate(20px, 24px)" }} />
      <div style={{ ...cut, background: hot ? `linear-gradient(172deg, #FF8E5B 0%, ${HOT} 22%, ${HOT} 78%, #EB460A 100%)` : "linear-gradient(172deg, #FFFFFF 0%, #FBF8F0 30%, #EFE9DB 100%)" }}>
        <div style={{ position: "absolute", inset: "0 0 auto 0", height: 4, background: "rgba(255,255,255,.9)" }} />
        <div style={{ position: "absolute", inset: 0, background: `linear-gradient(112deg, transparent ${glare * 100}%, #fff ${glare * 100 + 0.1}%, rgba(255,255,255,.2) ${glare * 100 + 9}%, transparent ${glare * 100 + 9.1}%, transparent ${glare * 100 + 11}%, rgba(255,255,255,.32) ${glare * 100 + 11.1}%, transparent ${glare * 100 + 14}%)` }} />
        {children}
      </div>
    </div>
  );
};
const box = (left: number, top: number, more: React.CSSProperties = {}): React.CSSProperties => ({ position: "absolute", left, top, ...more });
const mono = (size: number, color = INK): React.CSSProperties => ({ fontFamily: MONO, fontWeight: 500, fontSize: size, lineHeight: 1.25, color, whiteSpace: "nowrap" });

/* ---------------- 1. the photo nobody took ---------------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 88), tag = after(f, 30);
  return (
    <AbsoluteFill style={{ background: INK }}>
      <Push p={p} from={1.02} to={1.08} at="78% 40%"><Press src="wave" w={1920} h={1080} at={[0, 196, 768]} /></Push>
      <div style={{ position: "absolute", left: 122, top: 122, width: 430, height: 430, borderRadius: "50%", background: "rgba(0,0,0,.8)" }} />
      <Coin x={312} y={306} size={214} turn={[0.16 + Math.sin(f / 22) * 0.05, -0.42 + f * 0.014]} />
      <div style={box(64, 708, { transform: "rotate(-1.6deg)", transformOrigin: "0 0" })}><Strip size={128}>Nobody took this photo.</Strip></div>
      <div style={box(104, 876, { transform: "rotate(-1.6deg)", transformOrigin: "0 0" })}><Strip size={128} hot>A GPU node drew it.</Strip></div>
      <div style={box(626, 78, { transform: `translateY(${(1 - tag) * -260}px) rotate(1.4deg)` })}>
        <Ticket w={520} h={138} glare={0.7}><div style={box(44, 24)}><div style={mono(38)}>Job {JOB}</div><div style={mono(34)}>Dec 18, 2026</div></div></Ticket>
      </div>
    </AbsoluteFill>
  );
};

/* ---------------- 2. the words ---------------- */
const Words: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 89);
  return (
    <AbsoluteFill style={{ background: HOT }}>
      <Push p={p} from={1.06} to={1} at="60% 60%"><Press src="wave" w={1920} h={1080} at={[60, 200, 640]} pitch={22} photo={0} paper={HOT} ink="#1A0B05" /></Push>
      <div style={box(64, 44, { transform: "rotate(-1.2deg)", transformOrigin: "0 0" })}><Strip size={138}>It went out as words.</Strip></div>
      <div style={box(84, 274, { transform: `rotate(${1.1 - p * 0.8}deg)` })}>
        <Ticket w={1740} h={730} stub={1310} glare={0.08 + p * 0.5}>
          <div style={box(74, 48, mono(38))}>Prompt</div>
          <div style={box(74, 112, { width: 1190, fontFamily: DISPLAY, fontWeight: 800, fontSize: 82, lineHeight: 1.09, letterSpacing: "-0.035em", color: INK })}>
            {PROMPT.split(" ").map((w, i) => { const on = f >= 6 + i * 1.5; return <span key={i} style={{ display: "inline-block", marginRight: "0.24em", opacity: on ? 1 : 0.13, background: on && f < 11 + i * 1.5 ? HOT : "transparent", boxShadow: on && f < 11 + i * 1.5 ? `0 0 0 6px ${HOT}` : undefined }}>{w}</span>; })}
          </div>
          <div style={box(1364, 48, mono(38))}>Job {JOB.slice(0, 6)}…</div>
          {[["768 × 768", "pixels"], ["30", "steps"], ["41862", "seed"]].map(([a, b], i) => <div key={b} style={box(1364, 122 + i * 192)}><div style={{ fontFamily: HEAD, fontSize: i ? 118 : 84, lineHeight: 1.1, height: i ? 130 : 104, color: INK, whiteSpace: "nowrap" }}>{a}</div><div style={mono(38)}>{b}</div></div>)}
        </Ticket>
      </div>
    </AbsoluteFill>
  );
};

/* ---------------- 3. thirty steps ---------------- */
export const STEP_FROM = 8, STEP = 2;
const Steps: React.FC = () => {
  const f = useCurrentFrame(), n = Math.min(30, Math.max(1, Math.floor((f - STEP_FROM) / STEP) + 1)), done = n === 30, hit = done ? 1 - lin(f, STEP_FROM + 29 * STEP, STEP_FROM + 29 * STEP + 8) : 0;
  return (
    <AbsoluteFill style={{ background: INK }}>
      <Push p={lin(f, 0, 89)} from={1.12} to={1.02} at="62% 62%"><Press src="wave" w={1920} h={1080} at={[0, 196, 768]} t={((n - 1) / 29) ** 0.9} /></Push>
      <div style={{ position: "absolute", inset: 0, boxShadow: `inset 0 0 0 ${hit * 40}px ${HOT}` }} />
      <div style={box(64, 58, { transform: "rotate(-1.6deg)", transformOrigin: "0 0" })}><Strip size={250} hot={done}><span style={{ display: "inline-block", width: 238, textAlign: "right" }}>{n}</span><span style={{ fontSize: 118, marginLeft: 24 }}>of 30 steps</span></Strip></div>
      <div style={box(1310, 76)}><div style={{ ...mono(36, PAPER), background: INK, padding: "12px 24px 14px" }}>Steps: our illustration</div></div>
      {/* thirty stubs, one torn on for every step */}
      <div style={box(64, 948, { display: "flex", gap: 10 })}>{Array.from({ length: 30 }, (_, i) => <div key={i} style={{ width: 50, height: 76, background: i < n ? `linear-gradient(172deg, #FF9A6C, ${HOT} 30%)` : "rgba(11,11,12,.82)", boxShadow: i < n ? "6px 7px 0 rgba(0,0,0,.65), inset 0 2px 0 rgba(255,255,255,.7)" : "inset 0 0 0 2px rgba(245,241,231,.4)", transform: i === n - 1 && !done ? "translateY(-16px)" : undefined }} />)}</div>
    </AbsoluteFill>
  );
};

/* ---------------- 4. the receipt ---------------- */
export const STAMP_AT = 45;
const Receipt: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 104), s = after(f, 2, 150, 17), down = lin(f, STAMP_AT - 7, STAMP_AT) ** 2, up = lin(f, STAMP_AT + 4, STAMP_AT + 14), jolt = f >= STAMP_AT ? Math.exp(-(f - STAMP_AT) / 3) * Math.cos((f - STAMP_AT) * 2) : 0;
  return (
    <AbsoluteFill style={{ background: INK, transform: `translateY(${jolt * 14}px) scale(${1 + Math.abs(jolt) * 0.012})` }}>
      <div style={{ position: "absolute", left: 1000, top: 0 }}><Press src="wave" w={920} h={1080} at={[380, 290, 300]} pitch={30} photo={0} /></div>
      <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1080, overflow: "hidden", boxShadow: "0 0 0 10px #0B0B0C" }}><Push p={p} from={1} to={1.06} at="66% 70%"><Press src="wave" w={1080} h={1080} at={[0, 0, 768]} pitch={8} photo={0.5} /></Push></div>
      <div style={box(806, 92, { transform: `translateX(${(1 - s) * 1200}px) rotate(${-1.4 + (1 - s) * 7}deg)` })}>
        <Ticket w={1040} h={890} stub={760} glare={0.1 + p * 0.45}>
          <div style={box(66, 46, mono(38))}>Receipt, job {JOB}</div>
          <div style={box(66, 94, mono(37))}>SHA-256 fabc7232…5a460d86</div>
          <div style={box(58, 132, { fontFamily: HEAD, fontSize: 310, lineHeight: 1.12, color: INK, whiteSpace: "nowrap" })}>15.3</div>
          <div style={box(66, 466, { fontFamily: HEAD, fontSize: 88, lineHeight: 1.15, color: INK, whiteSpace: "nowrap" })}>seconds</div>
          <div style={box(66, 570, mono(37))}>from filed to verified</div>
          {[["30", "steps"], ["768", "px wide"], ["sd15", "model"]].map(([a, b], i) => <div key={b} style={box(806, 90 + i * 262)}><div style={{ fontFamily: HEAD, fontSize: 92, lineHeight: 1.15, color: INK }}>{a}</div><div style={mono(37)}>{b}</div></div>)}
        </Ticket>
        {f >= STAMP_AT && (
          <div style={box(74, 652, { transform: "rotate(-4.5deg)", border: `12px solid ${STAMP}`, outline: `5px solid ${STAMP}`, outlineOffset: 8, borderRadius: 10, padding: "0 34px 10px", fontFamily: HEAD, fontSize: 156, lineHeight: 1.12, letterSpacing: "0.02em", color: STAMP, background: "rgba(251,247,238,.93)", whiteSpace: "nowrap" })}>VERIFIED</div>
        )}
        {/* the rubber stamp from above: a black block and its round knob, down on the beat and off again */}
        {f >= STAMP_AT - 7 && up < 1 && (
          <div style={box(50, 634, { width: 660, height: 236, transform: `translate(${up * 900}px, ${-(1 - down) * 300 - up * 900}px) rotate(-4.5deg) scale(${1.9 - 0.9 * down + up * 0.7})` })}>
            <div style={{ position: "absolute", inset: 0, transform: `translate(${20 + (1 - down + up) * 90}px, ${24 + (1 - down + up) * 110}px)`, background: "rgba(0,0,0,.55)", borderRadius: 18 }} />
            <div style={{ position: "absolute", inset: 0, borderRadius: 18, background: "linear-gradient(172deg, #5A5A60 0%, #202023 14%, #0E0E10 70%, #2A2A2E 100%)", boxShadow: "inset 0 4px 0 rgba(255,255,255,.5), inset 0 -10px 0 #000" }} />
            <div style={{ position: "absolute", left: 235, top: 23, width: 190, height: 190, borderRadius: "50%", background: `linear-gradient(150deg, #FFB18C 0%, ${HOT} 34%, #C93A05 100%)`, boxShadow: "16px 18px 0 rgba(0,0,0,.6), inset 0 0 0 4px rgba(255,255,255,.28)" }} />
            <div style={{ position: "absolute", left: 272, top: 45, width: 74, height: 40, borderRadius: "50%", background: "rgba(255,255,255,.9)", transform: "rotate(-32deg)" }} />
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};

/* ---------------- 5. three more ---------------- */
const Three: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 74);
  return (
    <AbsoluteFill style={{ background: HOT }}>
      {([["agate", [150, 0, 444], "cut agate slice"], ["spiral", [300, 0, 444], "spiral staircase"], ["peaks", [140, 0, 444], "mountain ridges"]] as const).map(([src, at, words], i) => {
        const on = pop(f, i * 4 - 11, 30, 200, 21);
        return (
          <div key={src} style={{ position: "absolute", left: i * 648, top: (1 - on) * (i % 2 ? 1100 : -1100), width: 624, height: 1080, overflow: "hidden" }}>
            <Push p={p} from={1.02} to={1.09} at="50% 40%"><div style={{ width: 624 }}><Press src={src} w={624} h={1080} at={[at[0], at[1], at[2]]} pitch={8} photo={0.5} /></div></Push>
            <div style={box(i ? 34 : 60, 934, { ...mono(37, PAPER), background: INK, padding: "12px 22px 16px" })}>{words}</div>
          </div>
        );
      })}
      <div style={box(64, 92, { transform: "rotate(-1.6deg)", transformOrigin: "0 0" })}><Strip size={154} hot>GPU nodes drew these too.</Strip></div>
    </AbsoluteFill>
  );
};

/* ---------------- 6. the end card ---------------- */
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 75), t = after(f, 8);
  return (
    <AbsoluteFill style={{ background: HOT }}>
      <Push p={p} from={1.05} to={1} at="30% 60%"><Press src="wave" w={1920} h={1080} at={[300, 330, 420]} pitch={26} photo={0} paper={HOT} ink="#E03E05" /></Push>
      <div style={box(1010, 74, { transform: `rotate(${2.6 - p * 0.8}deg)`, background: PAPER, padding: 26, boxShadow: "24px 28px 0 rgba(0,0,0,.75)" })}><Press src="wave" w={800} h={860} at={[54, 0, 714]} pitch={8} photo={0.5} /></div>
      <div style={{ position: "absolute", left: 868, top: 120, width: 250, height: 250, borderRadius: "50%", background: "rgba(0,0,0,.7)" }} />
      <Coin x={978} y={228} size={124} turn={[0.16 + Math.sin(f / 22) * 0.05, -0.5 + f * 0.016]} />
      <div style={box(70, 236, { fontFamily: HEAD, fontSize: 262, lineHeight: 1.1, color: INK, whiteSpace: "nowrap" })}>See the<br />receipt</div>
      <div style={box(70, 868, { transform: `translateY(${(1 - t) * 260}px) rotate(-1.2deg)` })}>
        <Ticket w={930} h={140} glare={0.2 + p * 0.5}><div style={box(56, 32, { fontFamily: DISPLAY, fontWeight: 800, fontSize: 62, lineHeight: 1.2, letterSpacing: "-0.035em", color: INK, whiteSpace: "nowrap" })}>lumeo.technology/compute</div></Ticket>
      </div>
    </AbsoluteFill>
  );
};

/* ---------------- the cut: the shot is a ticket and tears along its perforation ---------------- */
const Tear: React.FC<{ len: number; x: number; last: boolean; children: React.ReactNode }> = ({ len, x, last, children }) => {
  const f = useCurrentFrame(), t = last ? 0 : lin(f, len, len + TEAR), punch = last ? 0 : lin(f, len - 9, len - 2), k = t * t * (1.6 - 0.6 * t), N = 27, S = 1080 / N;
  if (t === 0) return <AbsoluteFill>{children}{punch > 0 && Array.from({ length: Math.ceil(N * punch) }, (_, i) => <div key={i} style={{ position: "absolute", left: x - 10, top: i * S + S / 2 - 10, width: 20, height: 20, borderRadius: 99, background: INK, boxShadow: `0 0 0 5px ${PAPER}` }} />)}</AbsoluteFill>;
  /** The torn edge: half holes with a little burr of paper between them; `o` pushes it out for the bare paper under the print. */
  const edge = (side: 1 | -1, o: number) => Array.from({ length: N }, (_, i) => [[x + o * side, i * S], [x + (o + (i % 3) * 3) * side, i * S + S * 0.22], ...[0, 45, 90, 135, 180].map((a) => [x + (o - Math.sin((a * Math.PI) / 180) * 12) * side, i * S + S / 2 - Math.cos((a * Math.PI) / 180) * 11]), [x + (o + ((i + 1) % 3) * 3) * side, i * S + S * 0.78]]).flat().concat([[x + o * side, 1080]]).map(([a, b]) => `${a}px ${b}px`).join(", ");
  return (
    <>
      {([1, -1] as const).map((side) => {
        const far = side === 1 ? 0 : 1920, clip = (o: number) => `polygon(${far}px 0px, ${edge(side, o)}, ${far}px 1080px)`;
        return (
          <AbsoluteFill key={side} style={{ transformOrigin: `${x}px 1180px`, transform: `translate(${-side * k * k * 1500}px, ${k * k * 340}px) rotate(${-side * k * 34}deg)`, filter: `drop-shadow(${side * 16}px 18px 0 rgba(0,0,0,.5))` }}>
            <AbsoluteFill style={{ background: "#FFFDF6", clipPath: clip(9) }} />
            <AbsoluteFill style={{ clipPath: clip(-3) }}>{children}</AbsoluteFill>
          </AbsoluteFill>
        );
      })}
    </>
  );
};

const SHOTS = [Opening, Words, Steps, Receipt, Three, End], TEAR_X = [1240, 1395, 700, 1566, 1284, 0];
export const IdeaNodeFilm: React.FC = () => (
  <AbsoluteFill style={{ background: INK, overflow: "hidden" }}>
    {/* the earlier shot lies on top, so it is the one that tears away */}
    {SHOTS.map((Shot, i) => {
      const last = i === SHOTS.length - 1, len = (NODE_CUTS[i + 1] ?? NODE_FRAMES) - NODE_CUTS[i];
      return <Sequence key={i} from={NODE_CUTS[i]} durationInFrames={len + (last ? 0 : TEAR)} style={{ zIndex: SHOTS.length - i }}><Tear len={len} x={TEAR_X[i]} last={last}><Shot /></Tear></Sequence>;
    })}
    <Audio src={staticFile("idea-node/music.wav")} />
  </AbsoluteFill>
);
