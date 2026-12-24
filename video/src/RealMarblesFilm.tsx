import React from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY, MONO, TEXT, io } from "./Ad";
import { Layer, pop, Push } from "./Finish";
import { Coin, lin } from "./RealShared";
import takes from "./real-marbles-hidden-takes.json";

/**
 * Marble drop (/marbles), from a real take of the page and the files it saved (scripts/record-real-marbles-hidden.mjs)
 * with a made-up kit, Pim: a P whose bowl holds a ball. Replay is pressed and the marbles pour; then the MP4 the page
 * saved plays its last seconds; the end card stands on the three PNGs it saved. Everything runs at the page's own speed.
 * 15 s at 30 frames a second, 116 beats a minute.
 * Its look is "sunlit glass cabinet": pale polished stone slabs in hard morning sun, with the shadows of a window frame;
 * each picture sits in a thick clear acrylic block whose edges bend it (a second copy of the picture, shifted, shows in
 * the bevel); every cut is a sliding glass door with a brass pull. The glossy coin is the only 3D. No CA, prices or charts.
 */
const T = takes.marbles;
export const MARBLES_FRAMES = 450, MARBLES_CUTS = [0, 92, 222, 358];
const DOOR = 18, INK = "#15192B", MUTED = "#565B6B", COBALT = "#1F4FD8", BRASS = "#8A5A12";
const after = (f: number, at: number, k = 170, d = 14) => (f < at ? 0 : pop(f, at, 30, k, d));

/* ---------------- polished stone in the sun ---------------- */
/** Two courses of polished slabs, a floor that mirrors, and the sun through a window: hard bars that drift a little. */
const Stone: React.FC<{ f: number; children: React.ReactNode }> = ({ f, children }) => {
  const d = f * 0.45;
  return (
    <AbsoluteFill style={{ background: "#EDE6DA" }}>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        <defs>
          {["#F7F2E9", "#F1EADF", "#F9F5EE", "#EFE7DA"].map((c, i) => <linearGradient key={i} id={`slab${i}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFFDF8" /><stop offset=".5" stopColor={c} /><stop offset="1" stopColor="#E3DACB" /></linearGradient>)}
          <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#CFC4B2" /><stop offset=".12" stopColor="#E6DDCE" /><stop offset="1" stopColor="#F5EFE4" /></linearGradient>
        </defs>
        {[0, 1].flatMap((r) => [0, 1, 2, 3].map((c) => <rect key={`${r}${c}`} x={c * 640 - (r ? 320 : 0)} y={r * 470} width={638} height={468} fill={`url(#slab${(r * 2 + c) % 4})`} />))}
        {/* fine veins, crisp, a few per wall */}
        {["M-20 210 L260 150 L420 176 L700 60", "M860 470 L1010 300 L1190 262 L1400 90 L1500 0", "M1300 938 L1480 760 L1700 700 L1940 520", "M120 938 L300 820 L520 790"].map((p) => <path key={p} d={p} fill="none" stroke="#B9A98F" strokeOpacity={0.4} strokeWidth={1.4} />)}
        {/* the shade between the window's bars: the sunlit part keeps the stone's own white */}
        {[[-520, 300], [60, 210], [560, 440], [1290, 190], [1760, 420]].map(([x, w], i) => <polygon key={i} points={`${x + 640 + d},0 ${x + w + 640 + d},0 ${x + w - 60 + d},940 ${x - 60 + d},940`} fill="#8D7B62" opacity={0.17} />)}
        <rect x={0} y={940} width={1920} height={140} fill="url(#floor)" />
        <rect x={0} y={940} width={1920} height={2} fill="#fff" opacity={0.75} />
        {[[-520, 300], [60, 210], [560, 440], [1290, 190], [1760, 420]].map(([x, w], i) => <polygon key={i} points={`${x - 60 + d},942 ${x + w - 60 + d},942 ${x + w - 230 + d},1080 ${x - 230 + d},1080`} fill="#8D7B62" opacity={0.2} />)}
      </svg>
      {children}
    </AbsoluteFill>
  );
};

/* ---------------- type ---------------- */
const Two: React.FC<{ f: number; lines: [string, string]; size: number; from?: number }> = ({ f, lines, size, from = 0 }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.045em", color: INK, whiteSpace: "nowrap" }}>
    {lines.map((l, k) => (
      <div key={k} style={{ overflow: "hidden", paddingBottom: size * 0.14, marginBottom: -size * 0.05, paddingRight: size * 0.1 }}>
        <div style={{ transform: `translateY(${(1 - io(f, from + k * 5, from + k * 5 + 16)) * 118}%)`, color: k ? COBALT : INK }}>{l}</div>
      </div>
    ))}
  </div>
);
const Kicker: React.FC<{ children: React.ReactNode; size?: number }> = ({ children, size = 21 }) => <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.07em", textTransform: "uppercase", color: BRASS }}>{children}</div>;

/* ---------------- a thick acrylic block ---------------- */
const EDGE = 30;
/** The picture inside a clear block: in the bevel a second copy of it, shifted and squeezed, as thick acrylic bends what is behind it. */
const Block: React.FC<{ w: number; h: number; edge?: number; picture: React.ReactNode; f: number }> = ({ w, h, edge = EDGE, picture, f }) => {
  const W = w + edge * 2, H = h + edge * 2, ring = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${edge}px ${edge}px, ${W - edge}px ${edge}px, ${W - edge}px ${H - edge}px, ${edge}px ${H - edge}px, ${edge}px ${edge}px)`;
  return (
    <div style={{ position: "relative", width: W, height: H }}>
      {/* the hard shadow, falling left and down from the sun, with the light the block lets through */}
      <div style={{ position: "absolute", inset: 0, transform: "translate(-34px, 40px) skewX(-3deg)", background: "rgba(98,78,48,.34)", borderRadius: 8 }} />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: edge, transform: "translate(-34px, 40px) skewX(-3deg)", background: "linear-gradient(90deg, rgba(255,255,255,.6), rgba(190,236,232,.75) 40%, rgba(255,255,255,.5))", borderRadius: 4 }} />
      <div style={{ position: "absolute", inset: 0, borderRadius: 8, overflow: "hidden", background: "#DDEBE8" }}>
        <div style={{ position: "absolute", inset: 0, clipPath: ring }}>
          <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, transform: "scale(1.05, 1.08)", filter: "saturate(1.15) brightness(1.12)", opacity: 0.6 }}>{picture}</div>
          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(135deg, rgba(255,255,255,.75), rgba(188,232,228,.45) 45%, rgba(120,190,186,.5))" }} />
        </div>
        <div style={{ position: "absolute", left: edge, top: edge, width: w, height: h, overflow: "hidden", background: "#0B0A0A" }}>{picture}</div>
        <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
          {/* the bevel's own lines: where the faces meet, each a bright line beside a green one */}
          {[[1.5, "#fff", 3], [edge * 0.42, "rgba(63,140,134,.6)", 1.5], [edge * 0.42 + 2.5, "rgba(255,255,255,.95)", 2], [edge * 0.76, "rgba(63,140,134,.45)", 1.2], [edge - 1, "rgba(255,255,255,.95)", 2]].map(([i, c, s]) => <rect key={String(i)} x={Number(i)} y={Number(i)} width={W - Number(i) * 2} height={H - Number(i) * 2} rx={i === 1.5 ? 7 : 2} fill="none" stroke={String(c)} strokeWidth={Number(s)} />)}
          {[[0, 0, edge, edge], [W, 0, W - edge, edge], [0, H, edge, H - edge], [W, H, W - edge, H - edge]].map((l) => <line key={l.join()} x1={l[0]} y1={l[1]} x2={l[2]} y2={l[3]} stroke="rgba(255,255,255,.9)" strokeWidth={2} />)}
          {/* one hard glint sliding along the top edge */}
          <polygon points={`${W * 0.12 + f * 3},0 ${W * 0.12 + 150 + f * 3},0 ${W * 0.12 + 150 - edge + f * 3},${edge} ${W * 0.12 - edge + f * 3},${edge}`} fill="#fff" opacity={0.9} />
        </svg>
      </div>
      {/* brass standoffs at the corners */}
      {[[edge / 2, edge / 2], [W - edge / 2, edge / 2], [edge / 2, H - edge / 2], [W - edge / 2, H - edge / 2]].map(([x, y]) => <div key={`${x}${y}`} style={{ position: "absolute", left: x - 11, top: y - 11, width: 22, height: 22, borderRadius: 99, background: "linear-gradient(145deg, #FFF0B8, #E0AA3C 42%, #8F6114)", boxShadow: "-4px 5px 0 rgba(70,50,20,.28), inset 0 0 0 1px rgba(90,60,10,.4)" }} />)}
    </div>
  );
};
const fill: React.CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" };
/** A small acrylic plate carrying one fact. */
const Plate: React.FC<{ on: number; big: string; small: string }> = ({ on, big, small }) => (
  <div style={{ opacity: Math.min(1, on * 2), transform: `translateY(${(1 - on) * 34}px)`, background: "linear-gradient(150deg, rgba(255,255,255,.96), rgba(232,245,243,.9) 60%, rgba(205,232,229,.92))", borderRadius: 8, padding: "16px 26px 20px", boxShadow: "inset 0 0 0 2px #fff, inset 0 0 0 3.5px rgba(63,140,134,.4), -14px 17px 0 rgba(98,78,48,.28)" }}>
    <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 62, lineHeight: 1.05, letterSpacing: "-0.04em", color: INK }}>{big}</div>
    <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 25, lineHeight: 1.25, color: MUTED }}>{small}</div>
  </div>
);

/* ---------------- 1. the problem ---------------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 110);
  return (
    <Stone f={f}>
      <Push p={p} to={1.05} at="80% 20%">
        <div style={{ position: "absolute", left: 1250, top: 128, width: 460, height: 460, background: "rgba(98,78,48,.32)", borderRadius: "50%" }} />
        <Coin x={1550} y={292} size={236} turn={[0.2 + Math.sin(f / 26) * 0.05, -0.75 + f * 0.013]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 556, opacity: io(f, 2, 12) }}><Kicker size={24}>Lumeo · Marble drop</Kicker></div>
      <div style={{ position: "absolute", left: 98, top: 604 }}><Two f={f} lines={["Most logos just fade in.", "This one obeys gravity."]} size={124} from={3} /></div>
    </Stone>
  );
};

/* ---------------- 2. the page: press Replay, they pour ---------------- */
const Pour: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 150), s = after(f, 0, 120, 17);
  const take = <OffthreadVideo src={staticFile("rec/real/marbles-pour.mp4")} trimBefore={2} muted style={fill} />;
  return (
    <Stone f={f + 92}>
      <Push p={p} to={1.03} at="65% 50%">
        <Layer p={p} depth={1} dx={-16}>
          <div style={{ position: "absolute", left: 556, top: 108 + (1 - s) * 70 }}><Block w={1248} h={702} picture={take} f={f} /></div>
        </Layer>
      </Push>
      <div style={{ position: "absolute", left: 96, top: 124 }}><Kicker>The real page</Kicker><div style={{ marginTop: 12 }}><Two f={f} lines={["Nobody", "steers them."]} size={70} from={4} /></div></div>
      <div style={{ position: "absolute", left: 96, top: 400, width: 400 }}>
        <Plate on={after(f, 26)} big={T.count.toLocaleString("en-US")} small="marbles in this one, all worked out in the browser" />
        <div style={{ height: 34 }} />
        <Plate on={after(f, 42)} big={`${T.seconds} seconds`} small="from first bounce to last" />
      </div>
    </Stone>
  );
};

/* ---------------- 3. the video it saved ---------------- */
const Land: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 150);
  const film = <OffthreadVideo src={staticFile("rec/real/marbles-wide.mp4")} trimBefore={132} muted style={fill} />;
  return (
    <Stone f={f + 222}>
      <Push p={p} to={1.025} at="50% 40%"><div style={{ position: "absolute", left: 252, top: 34 }}><Block w={1360} h={765} edge={34} picture={film} f={f} /></div></Push>
      <div style={{ position: "absolute", left: 0, right: 0, top: 926, display: "flex", justifyContent: "center", gap: 26, fontFamily: DISPLAY, fontWeight: 800, fontSize: 78, letterSpacing: "-0.045em", color: INK, whiteSpace: "nowrap" }}>
        <span style={{ opacity: io(f, 6, 18), transform: `translateY(${(1 - io(f, 6, 22)) * 50}px)` }}>The last one lands.</span>
        <span style={{ color: COBALT, opacity: io(f, 84, 94), transform: `translateY(${(1 - io(f, 84, 98)) * 50}px)` }}>It’s your logo.</span>
      </div>
    </Stone>
  );
};

/* ---------------- 4. the end card, on the three pictures it saved ---------------- */
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 92), pill = after(f, 20);
  return (
    <Stone f={f + 358}>
      <Push p={p} to={1.025} at="70% 60%">
        {([["tall", 356, 633, 1500, 206, 4], ["square", 520, 520, 910, 319, 9], ["wide", 700, 394, 120, 445, 14]] as const).map(([name, w, h, x, y, at]) => {
          const on = after(f, at, 130, 16);
          return <div key={name} style={{ position: "absolute", left: x - 26, top: y + 40 + (1 - on) * 120, opacity: Math.min(1, on * 2) }}><Block w={w} h={h} edge={24} f={f} picture={<Img src={staticFile(`rec/real/marbles-${name}.png`)} style={fill} />} /></div>;
        })}
        <Coin x={1290} y={190} size={104} turn={[0.2 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.012]} />
      </Push>
      <div style={{ position: "absolute", left: 94, top: 62 }}><Two f={f} lines={["Pour yours.", "Save it as a video."]} size={104} from={3} /></div>
      <div style={{ position: "absolute", left: 98, top: 316, opacity: Math.min(1, pill * 2), transform: `translateY(${(1 - pill) * 24}px)`, background: "linear-gradient(175deg, #2B3357, #15192B 60%)", color: "#fff", fontFamily: DISPLAY, fontWeight: 800, fontSize: 46, letterSpacing: "-0.02em", padding: "16px 34px 20px", borderRadius: 12, boxShadow: "inset 0 2px 0 rgba(255,255,255,.35), -14px 17px 0 rgba(98,78,48,.3)" }}>lumeo.technology/marbles</div>
    </Stone>
  );
};

/** The cut: a glass door slides in from the right and brings the next shot with it. */
const Door: React.FC<{ first: boolean; children: React.ReactNode }> = ({ first, children }) => {
  const f = useCurrentFrame(), t = first ? 1 : lin(f, 0, DOOR), k = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, x = 1920 - (1920 + 96) * k;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: k < 1 ? `inset(0 0 0 ${Math.max(0, x)}px)` : undefined }}>{children}</AbsoluteFill>
      {k < 1 && (
        <div style={{ position: "absolute", left: x, top: 0, width: 96, height: 1080, background: "linear-gradient(90deg, rgba(255,255,255,.95) 0 4px, rgba(150,214,208,.75) 4px 18px, rgba(255,255,255,.9) 18px 23px, rgba(196,234,230,.55) 23px 70px, rgba(255,255,255,.95) 70px 75px, rgba(110,180,174,.7) 75px 91px, #fff 91px)", boxShadow: "-30px 0 0 rgba(98,78,48,.22)" }}>
          <div style={{ position: "absolute", left: 33, top: 410, width: 28, height: 260, borderRadius: 14, background: "linear-gradient(90deg, #8F6114, #FFE9A8 38%, #D79E34 62%, #7E5410)" }} />
        </div>
      )}
    </AbsoluteFill>
  );
};

const SHOTS = [Opening, Pour, Land, End];
export const RealMarblesFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#EDE6DA", overflow: "hidden" }}>
    {SHOTS.map((Shot, i) => (
      <Sequence key={i} from={MARBLES_CUTS[i]} durationInFrames={(MARBLES_CUTS[i + 1] ?? MARBLES_FRAMES) - MARBLES_CUTS[i] + (i < SHOTS.length - 1 ? DOOR : 0)}><Door first={i === 0}><Shot /></Door></Sequence>
    ))}
    <Audio src={staticFile("audio/lumeo-real-marbles.wav")} />
  </AbsoluteFill>
);
