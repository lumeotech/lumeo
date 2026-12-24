import React from "react";
import { AbsoluteFill, Audio, Freeze, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY, MONO, TEXT, io } from "./Ad";
import { CoinShadow, Ground, Layer, lift, pop, Push, Sheen, TopLight } from "./Finish";
import { Coin, lin } from "./RealShared";
import T from "./real-pyramid-takes.json";

/**
 * Phone hologram (/pyramid), from real takes of the page (scripts/record-real-pyramid.mjs) with a made-up kit, Avra: an
 * A whose crossbar floats free of its legs. A phone plays the four-view loop full screen; on a desktop the cut template
 * is saved, then the loop as an 8 second MP4 (its encoding sped up 2.4x). 25 s at 30 frames a second, 112 beats a minute.
 * Its look is "the dark showroom": a black lacquer floor that mirrors what stands on it, a lit horizon line and thin
 * light slats behind; the phone and a display stand on the floor; the pyramid is drawn on the phone as a crisp glass
 * outline seen from above; and every cut opens along the four edges of a pyramid, from the corners in. The glossy coin
 * is the only 3D. No CA, prices or charts.
 */
type Take = { end: number; w: number; h: number } & Record<string, number>;
const K = T.takes as unknown as Record<"phone" | "maker" | "video", Take>;
export const PYRAMID_FRAMES = 750;
export const PYRAMID_CUTS = [0, 105, 320, 500, 660];
const WIPE = 20;
// the maker take from just before its scroll, a little faster; the video take sped up through the encoding, so each
// saved file stays on screen for two seconds or more
export const MAKER_FROM = 40, MAKER_RATE = 1.3, VIDEO_FROM = 50, VIDEO_RATE = 2.4;
// a mark is logged as the pointer sets off; the click lands this many frames of the take later
export const CLICK = 14;
const CYAN = "#39D5FF", VIOLET = "#9B6BFF", ICE = "#EAF6FF", MUTED = "rgba(222,236,250,.66)", TINT = "rgba(0,0,0,.6)";
const LINE2 = `linear-gradient(100deg, ${CYAN}, #7FA8FF 50%, ${VIOLET})`;
const FLOOR = 930;
const after = (f: number, at: number, k = 170, d = 13) => (f < at ? 0 : pop(f, at, 30, k, d));
const rec = (name: string) => staticFile(`rec/real-pyramid/${name}`);

/* ---------------- the showroom ---------------- */
/** Black lacquer: a dark wall with thin light slats, a lit horizon, and a floor whose shine falls off toward us. */
const Room: React.FC<{ f: number; at?: string; children?: React.ReactNode }> = ({ f, at = "60% 34%", children }) => (
  <Ground base="#06080C" light="#18202C" edge="#020304" at={at} grain={0.05} vignette={0.5}>
    {/* the slats: hairlines of light on the back wall, drifting slowly */}
    <AbsoluteFill style={{ opacity: 0.9 }}>
      {Array.from({ length: 15 }, (_, i) => {
        const x = ((i * 151 + f * 0.35) % 2160) - 120;
        return <div key={i} style={{ position: "absolute", left: x, top: 0, width: i % 3 ? 1.5 : 3, height: FLOOR, background: `linear-gradient(180deg, transparent, rgba(160,210,255,${i % 3 ? 0.07 : 0.12}) 45%, rgba(160,210,255,${i % 3 ? 0.1 : 0.18}) 92%, transparent)` }} />;
      })}
    </AbsoluteFill>
    {/* the floor: lacquer that catches the room, then the horizon's light line */}
    <div style={{ position: "absolute", left: 0, right: 0, top: FLOOR, bottom: 0, background: "linear-gradient(180deg, #0D131C 0%, #06080C 55%, #030405 100%)" }} />
    <div style={{ position: "absolute", left: 0, right: 0, top: FLOOR - 1, height: 2, background: `linear-gradient(90deg, transparent, rgba(57,213,255,.55) 30%, rgba(234,246,255,.9) 55%, rgba(155,107,255,.5) 80%, transparent)` }} />
    <div style={{ position: "absolute", left: 0, right: 0, top: FLOOR + 1, height: 90, background: "linear-gradient(180deg, rgba(120,190,255,.10), transparent)" }} />
    {/* the slats again in the lacquer, shorter and fainter */}
    <AbsoluteFill style={{ opacity: 0.55, WebkitMaskImage: `linear-gradient(180deg, transparent ${FLOOR}px, #000 ${FLOOR + 2}px, transparent 1080px)`, maskImage: `linear-gradient(180deg, transparent ${FLOOR}px, #000 ${FLOOR + 2}px, transparent 1080px)` }}>
      {Array.from({ length: 15 }, (_, i) => <div key={i} style={{ position: "absolute", left: ((i * 151 + f * 0.35) % 2160) - 120, top: FLOOR, width: i % 3 ? 1.5 : 3, height: 150, background: `rgba(160,210,255,${i % 3 ? 0.12 : 0.2})` }} />)}
    </AbsoluteFill>
    {children}
  </Ground>
);
/** What stands on the floor shows in it again, upside down and fading. Put the same picture in twice. */
const Mirror: React.FC<{ top: number; h: number; children: React.ReactNode; strength?: number }> = ({ top, h, children, strength = 0.3 }) => (
  <div style={{ position: "absolute", left: 0, right: 0, top: top + 6, height: h, transform: "scaleY(-1)", transformOrigin: "center", opacity: strength, WebkitMaskImage: "linear-gradient(180deg, transparent 70%, #000 100%)", maskImage: "linear-gradient(180deg, transparent 70%, #000 100%)" }}>{children}</div>
);

/* ---------------- type ---------------- */
const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string }> = ({ children, size = 20, color = MUTED }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.1em", textTransform: "uppercase", color }}>{children}</span>
);
/** Two lines rising out of a mask in turn, the second in the film's ice-to-violet. */
const Lines: React.FC<{ f: number; lines: [string, string]; size: number; from?: number; out?: number; center?: boolean }> = ({ f, lines, size, from = 0, out, center }) => {
  const gone = out === undefined ? 0 : io(f, out, out + 8);
  return (
    <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.04, letterSpacing: "-0.04em", color: ICE, textShadow: "0 10px 34px rgba(0,0,0,.6)", opacity: 1 - gone, textAlign: center ? "center" : "left" }}>
      {lines.map((l, k) => (
        <div key={k} style={{ overflow: "hidden", paddingBottom: size * 0.1 }}>
          <div style={{ transform: `translateY(${(1 - io(f, from + k * 6, from + k * 6 + 18) + gone * 0.6) * 110}%)` }}>
            {k ? <span style={{ backgroundImage: LINE2, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", textShadow: "none", filter: "drop-shadow(0 6px 18px rgba(0,0,0,.45))" }}>{l}</span> : l}
          </div>
        </div>
      ))}
    </div>
  );
};
const Head: React.FC<{ f: number; kicker: string; lines: [string, string]; from: number; out?: number; size?: number; x?: number; y?: number }> = ({ f, kicker, lines, from, out, size = 70, x = 104, y = 92 }) => (
  <div style={{ position: "absolute", left: x, top: y }}>
    <div style={{ opacity: io(f, from, from + 10) * (out === undefined ? 1 : 1 - io(f, out, out + 6)) }}><Mono size={21} color={CYAN}>{kicker}</Mono></div>
    <div style={{ marginTop: 12 }}><Lines f={f} lines={lines} size={size} from={from + 3} out={out} /></div>
  </div>
);
/** A glass chip with one plain fact. */
const Chip: React.FC<{ on: number; children: React.ReactNode }> = ({ on, children }) => (
  <div style={{ position: "relative", overflow: "hidden", display: "inline-flex", alignItems: "center", gap: 14, padding: "16px 24px 17px", borderRadius: 18, background: "linear-gradient(170deg, rgba(255,255,255,.13), rgba(255,255,255,.04) 45%, rgba(255,255,255,.02))", boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.3), inset 0 0 0 1px rgba(255,255,255,.12), ${lift(TINT, 0.6)}`, opacity: Math.min(1, on * 2), transform: `translateX(${(1 - on) * -40}px)`, fontFamily: TEXT, fontWeight: 600, fontSize: 27, color: ICE }}>
    <span style={{ width: 10, height: 10, borderRadius: 3, transform: "rotate(45deg)", background: `linear-gradient(135deg, ${CYAN}, ${VIOLET})`, boxShadow: `0 0 0 1px rgba(255,255,255,.35)` }} />
    {children}
  </div>
);

/* ---------------- the phone ---------------- */
const PW = 780, PH = 1688;
/** The pyramid from above, drawn as glass on the phone: its open end, its small end on the screen's middle, four edges. */
const Glass: React.FC<{ w: number; h: number; f: number }> = ({ w, h, f }) => {
  const cx = w / 2, cy = h / 2, R = (w * 0.92) / 2, r = R / 6, glint = (f % 120) / 120;
  const outer = [[-R, -R], [R, -R], [R, R], [-R, R]].map(([x, y]) => [cx + x, cy + y]), inner = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([x, y]) => [cx + x, cy + y]);
  const face = (k: number) => [outer[k], outer[(k + 1) % 4], inner[(k + 1) % 4], inner[k]].map((p) => p.join(",")).join(" ");
  return (
    <svg width={w} height={h} style={{ position: "absolute", inset: 0 }}>
      <defs>
        {[0, 1, 2, 3].map((k) => (
          <linearGradient key={k} id={`g${k}`} x1={k === 3 ? 0 : k === 1 ? 1 : 0.5} y1={k === 0 ? 0 : k === 2 ? 1 : 0.5} x2={0.5} y2={0.5}>
            <stop offset="0" stopColor="#FFFFFF" stopOpacity={k === 0 ? 0.13 : 0.06} /><stop offset="1" stopColor="#BFE9FF" stopOpacity="0.015" />
          </linearGradient>
        ))}
      </defs>
      {[0, 1, 2, 3].map((k) => <polygon key={k} points={face(k)} fill={`url(#g${k})`} />)}
      {[0, 1, 2, 3].map((k) => <line key={`e${k}`} x1={outer[k][0]} y1={outer[k][1]} x2={inner[k][0]} y2={inner[k][1]} stroke="rgba(234,246,255,.85)" strokeWidth={2.2} />)}
      <polygon points={outer.map((p) => p.join(",")).join(" ")} fill="none" stroke="rgba(234,246,255,.9)" strokeWidth={2.6} />
      <polygon points={inner.map((p) => p.join(",")).join(" ")} fill="none" stroke="rgba(234,246,255,.75)" strokeWidth={1.8} />
      {/* a glint running down one edge */}
      <line x1={outer[0][0] + (inner[0][0] - outer[0][0]) * glint} y1={outer[0][1] + (inner[0][1] - outer[0][1]) * glint} x2={outer[0][0] + (inner[0][0] - outer[0][0]) * Math.min(1, glint + 0.18)} y2={outer[0][1] + (inner[0][1] - outer[0][1]) * Math.min(1, glint + 0.18)} stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" opacity={Math.sin(glint * Math.PI)} />
    </svg>
  );
};
/** A glossy black phone standing on the floor, the loop on its screen, the pyramid drawn over it. */
const Phone: React.FC<{ x: number; h: number; f: number; from?: number; glass?: number }> = ({ x, h, f, from = 0, glass = 1 }) => {
  const sw = (h * PW) / PH, bez = h * 0.022, W = sw + bez * 2, H = h + bez * 2;
  const body = (video: boolean) => (
    <div style={{ position: "absolute", left: x - W / 2, top: FLOOR - H, width: W, height: H, borderRadius: W * 0.14, background: "linear-gradient(160deg, #2A3038 0%, #0C0F13 40%, #050608 100%)", boxShadow: `inset 0 0 0 2px rgba(200,225,255,.32), inset 0 2px 0 rgba(255,255,255,.4), inset 0 -8px 20px rgba(0,0,0,.6)${video ? `, ${lift(TINT, 1.1)}` : ""}` }}>
      <div style={{ position: "absolute", left: bez, top: bez, width: sw, height: h, borderRadius: W * 0.11, overflow: "hidden", background: "#000" }}>
        <OffthreadVideo src={rec("phone.mp4")} trimBefore={from} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
        {video && glass > 0 && <div style={{ position: "absolute", inset: 0, opacity: glass }}><Glass w={sw} h={h} f={f} /></div>}
        {video && <Sheen p={lin(f % 150, 0, 60)} strength={0.08} width={22} />}
      </div>
    </div>
  );
  return <>{body(true)}<Mirror top={FLOOR} h={H}><div style={{ position: "absolute", left: 0, top: -FLOOR + H, width: 1920, height: H }}>{body(false)}</div></Mirror></>;
};

/* ---------------- the display ---------------- */
const DW = 1060, DH = (DW * 9) / 16, DB = 16;
/** A showroom display on a slim foot: a black glass bezel, the recording in it, a cyan light strip under it. */
const Display: React.FC<{ x: number; y: number; f: number; children: React.ReactNode; label: string }> = ({ x, y, f, children, label }) => {
  const frame = (live: boolean) => (
    <div style={{ position: "absolute", left: x, top: y, width: DW + DB * 2, height: DH + DB * 2, borderRadius: 22, background: "linear-gradient(170deg, #20262E, #0A0C10 55%, #050608)", boxShadow: `inset 0 0 0 1.5px rgba(200,225,255,.28), inset 0 2px 0 rgba(255,255,255,.3)${live ? `, ${lift(TINT, 1)}` : ""}` }}>
      <div style={{ position: "absolute", left: DB, top: DB, width: DW, height: DH, borderRadius: 8, overflow: "hidden", background: "#000" }}>
        {children}
        {live && <TopLight strength={0.06} />}
        {live && <Sheen p={lin(f, 6, 40)} strength={0.1} width={18} />}
      </div>
      <div style={{ position: "absolute", left: DB, bottom: -34, opacity: live ? 1 : 0 }}><Mono size={16}>{label}</Mono></div>
      <div style={{ position: "absolute", left: "18%", right: "18%", bottom: -5, height: 3, borderRadius: 3, background: `linear-gradient(90deg, transparent, ${CYAN}, transparent)`, opacity: 0.8 }} />
    </div>
  );
  const foot = FLOOR - (y + DH + DB * 2), stand = (live: boolean) => (
    <>
      <div style={{ position: "absolute", left: x + (DW + DB * 2) / 2 - 90, top: y + DH + DB * 2, width: 180, height: foot, background: "linear-gradient(90deg, #0B0E12, #2A313A 50%, #0B0E12)" }} />
      {frame(live)}
    </>
  );
  return <>{stand(true)}<Mirror top={FLOOR} h={FLOOR - y}><div style={{ position: "absolute", left: 0, top: -y, width: 1920, height: FLOOR }}>{stand(false)}</div></Mirror></>;
};
/** A desktop take; once it runs out, its last frame holds. */
const Take: React.FC<{ name: "maker" | "video"; from?: number; rate?: number }> = ({ name, from = 0, rate = 1 }) => {
  const f = useCurrentFrame(), last = Math.floor((K[name].end - from) / rate) - 2;
  const video = <OffthreadVideo src={rec(`${name}.mp4`)} trimBefore={from} playbackRate={rate} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />;
  return f > last ? <Freeze frame={last}>{video}</Freeze> : video;
};

/* ---------------- 1. the problem ---------------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 120);
  return (
    <Room f={f} at="80% 30%">
      <Push p={p} to={1.05} at="80% 36%">
        <Layer p={p} depth={0.5}>
          <CoinShadow x={1640} y={420} size={230} color="rgba(0,0,0,.6)" />
          <Coin x={1640} y={420} size={230} turn={[0.22 + Math.sin(f / 26) * 0.05, -0.7 + f * 0.012]} warm="#EAF4FF" />
        </Layer>
      </Push>
      <div style={{ position: "absolute", left: 104, top: 404 }}><Mono size={23} color={CYAN}>Lumeo · Phone hologram</Mono></div>
      <div style={{ position: "absolute", left: 96, top: 450 }}><Lines f={f + 24} lines={["A hologram usually needs special gear.", "This one needs a phone and a CD case."]} size={70} /></div>
    </Room>
  );
};

/* ---------------- 2. the loop on a phone ---------------- */
const Loop: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 230), glass = io(f, 40, 70);
  const chips = ["Four copies, one for each face", "Mirrored, so they read right", "Full screen, screen kept awake"];
  return (
    <Room f={f + 105} at="68% 40%">
      <Push p={p} to={1.045} at="68% 60%">
        <Layer p={p} depth={1} dx={-30}><Phone x={1360} h={820} f={f} from={20} glass={glass} /></Layer>
      </Push>
      <Head f={f} kicker="The loop · real page, full screen" lines={["Your logo, four times,", "turning on black."]} from={4} y={190} />
      <div style={{ position: "absolute", left: 104, top: 480, display: "grid", gap: 16, justifyItems: "start" }}>
        {chips.map((c, i) => <Chip key={c} on={after(f, 60 + i * 22)}>{c}</Chip>)}
      </div>
      <div style={{ position: "absolute", left: 104, top: 760, opacity: io(f, 70, 90) }}><Mono size={18}>The outline is where the clear pyramid stands</Mono></div>
    </Room>
  );
};

/* ---------------- 3. the cut template ---------------- */
const m = (key: string, click = CLICK) => Math.round((K.maker[key] + click - MAKER_FROM) / MAKER_RATE);
const Template: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 200), saved = m("template"), sheet = after(f, saved + 6, 120, 14);
  return (
    <Room f={f + 320} at="40% 40%">
      <Push p={p} to={1.04} at="40% 55%">
        <Layer p={p} depth={1}><Display x={80} y={262} f={f} label="/pyramid · the maker"><Take name="maker" from={MAKER_FROM} rate={MAKER_RATE} /></Display></Layer>
        <Layer p={p} depth={1.35} dx={-50}>
          <div style={{ position: "absolute", left: 1350, top: 250, width: 470, height: 665, borderRadius: 10, overflow: "hidden", background: "#fff", boxShadow: `inset 0 0 0 1px rgba(0,0,0,.08), ${lift(TINT, 1.1)}`, opacity: Math.min(1, sheet * 2), transform: `translateY(${(1 - sheet) * -260}px) rotate(${2.5 - sheet * 4.5}deg)` }}>
            <Img src={rec("template.png")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
            <Sheen p={lin(f, saved + 20, saved + 50)} strength={0.25} width={16} />
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="The cut template · saved as SVG" lines={["Print it at actual size,", "trace it on clear plastic."]} from={4} size={60} y={40} />
    </Room>
  );
};

/* ---------------- 4. the video save ---------------- */
const v = (key: string, click = CLICK) => Math.round((K.video[key] + click - VIDEO_FROM) / VIDEO_RATE);
const Save: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 170), done = after(f, v("saved", 0) + 2, 170, 13);
  return (
    <Room f={f + 500} at="60% 40%">
      <Push p={p} to={1.04} at="60% 55%">
        <Layer p={p} depth={1}><Display x={740} y={262} f={f} label="/pyramid · save the loop"><Take name="video" from={VIDEO_FROM} rate={VIDEO_RATE} /></Display></Layer>
        <Layer p={p} depth={1.35} dx={-50}>
          <div style={{ position: "absolute", left: 160, top: 330, width: 500, padding: 18, borderRadius: 26, background: "linear-gradient(170deg, #1E252E, #0B0E12 55%, #06080A)", boxShadow: `inset 0 0 0 1.5px rgba(200,225,255,.22), inset 0 2px 0 rgba(255,255,255,.25), ${lift(TINT, 0.9)}`, opacity: Math.min(1, done * 2), transform: `translateY(${(1 - done) * 50}px) scale(${0.94 + 0.06 * done})`, transformOrigin: "left top" }}>
            <div style={{ position: "relative", width: 464, height: 261, borderRadius: 14, overflow: "hidden" }}>
              <Img src={rec("saved-frame.png")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
              <Sheen p={lin(f, v("saved", 0) + 10, v("saved", 0) + 40)} strength={0.16} />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 16, padding: "0 4px" }}>
              <div style={{ width: 46, height: 46, borderRadius: 12, background: `linear-gradient(150deg, ${CYAN}, ${VIOLET})`, boxShadow: "inset 0 1.5px 0 rgba(255,255,255,.55)", display: "grid", placeContent: "center", color: "#06080C", fontFamily: TEXT, fontWeight: 800, fontSize: 24 }}>↓</div>
              <div>
                <div style={{ fontFamily: MONO, fontSize: 20, color: ICE }}>avra-hologram-16x9.mp4</div>
                <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 19, color: MUTED }}>MP4 · 1920 × 1080 · 8 s loop</div>
              </div>
            </div>
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Save the loop · square or wide" lines={["An 8 second MP4,", "made in your browser."]} from={4} size={60} y={40} />
    </Room>
  );
};

/* ---------------- 5. the end card ---------------- */
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 90), pill = after(f, 20);
  return (
    <Room f={f + 660} at="50% 30%">
      <Push p={p} to={1.035} at="50% 40%">
        <CoinShadow x={500} y={320} size={190} color="rgba(0,0,0,.6)" />
        <Coin x={500} y={320} size={190} turn={[0.2 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.012]} warm="#EAF4FF" />
        <Phone x={1460} h={700} f={f + 140} from={140} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 590 }}><Lines f={f} lines={["Print it. Fold it.", "Float your logo."]} size={92} from={4} /></div>
      <div style={{ position: "absolute", left: 104, top: 832, overflow: "hidden", padding: "18px 42px 22px", borderRadius: 999, background: "linear-gradient(180deg, #232A33, #07090C)", boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.28), inset 0 0 0 1px rgba(200,225,255,.16), ${lift(TINT, 0.7)}`, color: ICE, fontFamily: DISPLAY, fontWeight: 800, fontSize: 48, letterSpacing: "-0.02em", opacity: Math.min(1, pill * 2), transform: `translateY(${(1 - pill) * 24}px) scale(${0.96 + 0.04 * pill})`, transformOrigin: "left center" }}>
        lumeo.technology/pyramid
        <Sheen p={lin(f, 36, 70)} strength={0.14} />
      </div>
    </Room>
  );
};

/** The cut: the next shot opens along the four edges of a pyramid seen from above, from the corners in, edges lit. */
const FaceCut: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame(), t = lin(f, 0, WIPE), a = first ? 0 : (1 - t) ** 3;
  const pts = [[0, 0], [960, 540 * a], [1920, 0], [1920 - 960 * a, 540], [1920, 1080], [960, 1080 - 540 * a], [0, 1080], [960 * a, 540]];
  return (
    <AbsoluteFill style={{ clipPath: a <= 0 ? undefined : `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(", ")})` }}>
      {children}
      {a > 0 && (
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          <polygon points={pts.map((q) => q.join(",")).join(" ")} fill="none" stroke={ICE} strokeWidth={2 + 5 * a} opacity={Math.min(1, a * 3)} />
          <polygon points={pts.map((q) => q.join(",")).join(" ")} fill="none" stroke={CYAN} strokeWidth={12 * a} opacity={a * 0.5} />
        </svg>
      )}
    </AbsoluteFill>
  );
};

const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Loop key="l" />, <Template key="t" />, <Save key="s" />, <End key="e" />];
export const RealPyramidFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#06080C", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => {
      const len = (PYRAMID_CUTS[i + 1] ?? PYRAMID_FRAMES) - PYRAMID_CUTS[i] + (i < SHOTS.length - 1 ? WIPE : 0);
      return <Sequence key={i} from={PYRAMID_CUTS[i]} durationInFrames={len}><FaceCut first={i === 0}>{shot}</FaceCut></Sequence>;
    })}
    <Audio src={staticFile("audio/lumeo-real-pyramid.wav")} />
  </AbsoluteFill>
);
