import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, Audio, continueRender, delayRender, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { dotsOf, drawGather, gatherBox, type Dot } from "@/lib/intro-gather";
import { C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { BOT, Chat, type Msg } from "./HelpFilms";
import { ALL, Grid, INK, Type } from "./HolderFilm";
import { PixelWipe, SUNSET_STOPS, type From } from "./HubFilm";
import { pop, up } from "./IdlexCollab";
import { Shader } from "./LinkKitFilm";
import { colorsOf, facesReady, FONTS, INKS, LUMEO, Post, shadow, Stand, starter, type Cue } from "./SceneFilms";
import { At, Coin } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";
import { Card } from "./TechPictures";

/**
 * Twelve short films for the posts after 17 December 2026. Each has its own look (a receipt, shader slates, dots that
 * gather into a logo, a wall of headers, a mosaic, a leaderboard, a chat, a ringed page, one giant number, a fan of
 * cards, kit slates, one word per beat) and its own cut between scenes. All open whole on frame 0 with the coin and a
 * two-line head and end on the CA card. Pictures are the live site's (library files, /radar, a Hub page, 17 Dec);
 * scenes, intros and posts are drawn by the site's own code. Times in thirtieths.
 */

const N = (n: string) => staticFile(`next12/${n}`);
const OPEN = 60, END_CARD = 84;
const TRACK: Record<string, number> = { "lumeo-holders.wav": 28.8, "lumeo-series.wav": 48, "lumeo-identity.wav": 48, "lumeo-every-channel.wav": 40, "lumeo-home-film.wav": 35, "lumeo-alarm.wav": 22.5, "lumeo-ecosystem.wav": 25, "robinhood-chain-hub.wav": 38, "lumeo-mcp.wav": 32, "lumeo-design-demo.wav": 32.4, "lumeo-brand-ad.wav": 15, "lumeo-week-recap.wav": 23 };

type Cut = "flash" | "shutter" | "iris" | "pixel";
type Part = readonly [len: number, Body: React.FC<{ t: number }>];
const WIPE_FROM: From[] = ["l", "br", "c", "tl"];

/** The cut between two scenes, `at` in film time. */
const Cutter: React.FC<{ kind: Cut; f: number; at: number; tint: string; k: number }> = ({ kind, f, at, tint, k }) => {
  if (kind === "pixel") return <PixelWipe f={f} at={at} stops={SUNSET_STOPS} from={WIPE_FROM[k % 4]} />;
  if (f < at - 15 || f > at + 18) return null;
  if (kind === "flash") return f < at ? null : <AbsoluteFill style={{ background: tint, opacity: 1 - io(f, at, at + 8) }} />;
  if (kind === "shutter") {
    const bars = 8, h = 1080 / bars;
    return (
      <AbsoluteFill>
        {Array.from({ length: bars }, (_, i) => {
          const s = f < at ? io(f, at - 15 + i * 0.8, at - 8 + i * 0.8) : 1 - io(f, at + 1 + i * 0.8, at + 9 + i * 0.8);
          return <div key={i} style={{ position: "absolute", left: 0, right: 0, top: i * h, height: h + 1, background: tint, transform: `scaleY(${s})`, transformOrigin: f < at ? "top" : "bottom" }} />;
        })}
      </AbsoluteFill>
    );
  }
  const r = f < at ? io(f, at - 14, at) * 1150 : io(f, at + 1, at + 16) * 1150;
  return f < at
    ? <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 50%, ${tint} ${r}px, transparent ${r + 1}px)` }} />
    : <AbsoluteFill style={{ background: tint, WebkitMaskImage: `radial-gradient(circle at 50% 50%, transparent ${r}px, #000 ${r + 1}px)`, maskImage: `radial-gradient(circle at 50% 50%, transparent ${r}px, #000 ${r + 1}px)` }} />;
};

/** A film: its opening (whole from frame 0), its scenes, the CA card, the cuts and the sound. */
const reel = (o: { Open: React.FC<{ f: number }>; parts: Part[]; cut: Cut; tint: string; music: string; cues?: Cue[] }) => {
  const starts: number[] = [];
  let end = OPEN;
  for (const [len] of o.parts) { starts.push(end); end += len; }
  const frames = (end + END_CARD) * 2, cuts = [OPEN, ...starts.slice(1), end];
  // The track is cut so its last bar falls on the end card.
  const trim = Math.max(0, Math.round(TRACK[o.music] * 60) - frames);
  const sfx: Cue[] = [["flip", 24, 0.3], ...cuts.map((at): Cue => (o.cut === "flash" ? ["tick", at, 0.45] : ["whoosh", at - 14, 0.3])), ...(o.cues ?? [])];
  const Film: React.FC = () => {
    const f = useCurrentFrame() / 2;
    let i = -1;
    for (let k = 0; k < starts.length; k++) if (f >= starts[k]) i = k;
    const Body = i >= 0 ? o.parts[i][1] : null;
    return (
      <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
        <style>{FONTS}</style>
        {f < OPEN && <o.Open f={f + 40} />}
        {Body && f < end && <Body t={f - starts[i]} />}
        {f >= end && <Card f={f - end} world={0} />}
        {cuts.map((at, k) => <Cutter key={at} kind={o.cut} f={f} at={at} tint={o.tint} k={k} />)}
        <Audio src={staticFile(`audio/${o.music}`)} trimBefore={trim} volume={(t) => 0.85 * Math.min(1, t / 20)} />
        {sfx.map(([s, at, volume], k) => <Sequence key={k} from={Math.max(0, Math.round(at * 2))} layout="none"><Audio src={staticFile(`v2/sfx/${s}.wav`)} volume={volume} /></Sequence>)}
      </AbsoluteFill>
    );
  };
  return { film: Film, frames };
};

/* ---------- small pieces ---------- */

const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#$%&*+/<>";
/** Letters arrive as scrambled glyphs and settle into the line, left to right. */
const Decode: React.FC<{ t: number; at: number; text: string; speed?: number }> = ({ t, at, text, speed = 1.6 }) => {
  const n = (t - at) * speed;
  return <>{[...text].map((c, i) => <span key={i} style={{ opacity: n > i ? 1 : 0 }}>{c === " " || n > i + 6 ? c : GLYPHS[Math.floor(rnd(i * 31 + Math.floor(t / 2)) * GLYPHS.length)]}</span>)}</>;
};
const Caption: React.FC<{ t: number; at: number; text: string; color?: string }> = ({ t, at, text, color = C.cream }) => (
  <div style={{ position: "absolute", left: 0, right: 0, bottom: 70, textAlign: "center", fontFamily: TEXT, fontWeight: 600, fontSize: 52, color, whiteSpace: "pre" }}><Decode t={t} at={at} text={text} /></div>
);
/** A thin iridescent ring that snaps around the one thing the line is about. */
const Ring: React.FC<{ t: number; at: number; x: number; y: number; w: number; h: number; r?: number }> = ({ t, at, x, y, w, h, r = 22 }) => {
  const p = pop(t, at, 13);
  return <div style={{ position: "absolute", left: x - 12, top: y - 12, width: w + 24, height: h + 24, boxSizing: "border-box", borderRadius: r + 12, padding: 6, background: "linear-gradient(120deg, #FF9AD5, #B98CFF 40%, #7FD4FF 70%, #FF9AD5)", WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)", WebkitMaskComposite: "xor", maskComposite: "exclude", opacity: Math.min(1, p * 1.6), transform: `scale(${1.3 - 0.3 * p})` }} />;
};
const Mono: React.FC<{ size?: number; color?: string; style?: React.CSSProperties; children: React.ReactNode }> = ({ size = 26, color = C.muted, style, children }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.12em", textTransform: "uppercase", color, ...style }}>{children}</span>
);
const Pill: React.FC<{ x: number; y: number; s: number; bg?: string; color?: string; turn?: number; size?: number; children: React.ReactNode }> = ({ x, y, s, bg = C.cream, color = INK, turn = 0, size = 46, children }) => (
  <span style={{ position: "absolute", left: x, top: y, transform: `rotate(${turn}deg) scale(${s})`, padding: "18px 40px", borderRadius: 99, background: bg, color, fontFamily: LIGHT, fontWeight: 600, fontSize: size, whiteSpace: "nowrap", boxShadow: "0 24px 44px -16px rgba(0,0,0,.45)" }}>{children}</span>
);
const Head2: React.FC<{ t: number; a: string; b: string; x?: number; y?: number; size?: number; color?: string; sun?: string }> = ({ t, a, b, x = 96, y = 80, size = 112, color = INK, sun = ALL }) => (
  <At x={x} y={y}><div style={up(t, 2, 50)}><Type size={size} color={color}>{a}</Type></div><div style={up(t, 8, 50)}><Type size={size} color={color} sun={sun}>{b}</Type></div></At>
);
const full: React.CSSProperties = { inset: 0, width: 1920, height: 1080 };
const Shade = ({ to = 0.9 }: { to?: number }) => <AbsoluteFill style={{ background: `linear-gradient(0deg, rgba(8,7,7,${to}) 6%, rgba(8,7,7,${to * 0.7}) 28%, rgba(8,7,7,0) 58%)` }} />;

/* ---------- 1. The first hours, credited: a receipt ---------- */

const PAID: [string, string][] = [["Lumeo Pixel share", ""], ["17 Dec 2026", "WIB"], ["-", ""], ["Hour 07:00-08:00", "Credited"], ["Hour 08:00-09:00", "Credited"], ["-", ""], ["Read on chain", "10:02"], ["Next", "Every hour"]];
const Receipt: React.FC<{ lines: number; w?: number }> = ({ lines, w = 820 }) => (
  <div style={{ width: w, background: "#F7F3EA", padding: "40px 52px 70px", boxSizing: "border-box", fontFamily: MONO, fontSize: 36, color: INK, boxShadow: shadow, WebkitMaskImage: "linear-gradient(#000, #000), conic-gradient(from -45deg at 50% 100%, #000 90deg, transparent 0)", WebkitMaskSize: "100% calc(100% - 22px), 44px 22px", WebkitMaskPosition: "top, bottom", WebkitMaskRepeat: "no-repeat, repeat-x" }}>
    {PAID.slice(0, lines).map(([a, b], i) => a === "-"
      ? <div key={i} style={{ borderTop: "4px dotted rgba(20,18,17,.35)", margin: "22px 0" }} />
      : <div key={i} style={{ display: "flex", justifyContent: "space-between", lineHeight: 1.7, fontWeight: i === 0 ? 600 : 500, textTransform: "uppercase", letterSpacing: "0.04em" }}><span>{a}</span><span style={{ color: b === "Credited" ? "#13804F" : INK, fontWeight: b === "Credited" ? 600 : 500 }}>{b}</span></div>)}
  </div>
);
const OpenPaid: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}><Grid dark />
    <At x={96} y={100}><Type size={150} color={C.cream}>Can an open tab</Type><Type size={150} sun={ALL}>pay you back?</Type></At>
    <div style={{ position: "absolute", left: 150, top: 560, transform: "rotate(-4deg)" }}><Receipt lines={5} w={760} /></div>
    <Coin f={f - 40} x={1530} y={720} size={250} lean={-0.4} glow="rgba(255,120,40,.35)" />
  </AbsoluteFill>
);
const PaidReceipt: React.FC<{ t: number }> = ({ t }) => {
  const lines = Math.min(PAID.length, 1 + Math.floor(t / 7)), drop = io(t, 0, 60) * 40;
  return (
    <AbsoluteFill style={{ background: C.ink }}><Grid dark />
      <div style={{ position: "absolute", left: 500, top: 70, width: 920, height: 54, borderRadius: 27, background: "#1E1B19", boxShadow: "inset 0 -10px 18px rgba(0,0,0,.6)" }} />
      <div style={{ position: "absolute", left: 550, top: 96, width: 820, height: 760, overflow: "hidden" }}>
        <div style={{ transform: `translateY(${-760 + lines * 92 + drop}px)` }}><Receipt lines={lines} /></div>
      </div>
      <Caption t={t} at={66} text="The first two hours were credited on chain." />
    </AbsoluteFill>
  );
};
const PaidSteps: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill><Shader src="shader:pixels:37" colors={INKS} at={t / 120} style={full} /><Shade to={0.5} />
    <Head2 t={t} a="Every hour that ends" b="is credited after it." color={C.cream} />
    {["Hold 3M $LUMEO", "Leave /pixels open", "Claim on the same page"].map((s, i) => (
      <Pill key={s} x={240 + i * 150} y={470 + i * 150} s={pop(t, 16 + i * 10, 12)} turn={i % 2 ? 2 : -2} bg={i === 2 ? C.ember : C.cream} color={i === 2 ? C.cream : INK} size={58}><Mono size={30} color={i === 2 ? C.cream : C.muted} style={{ marginRight: 26 }}>0{i + 1}</Mono>{s}</Pill>
    ))}
  </AbsoluteFill>
);
const FirstPaid = reel({ Open: OpenPaid, parts: [[124, PaidReceipt], [104, PaidSteps]], cut: "flash", tint: C.cream, music: "lumeo-holders.wav", cues: [...[0, 7, 14, 21, 28, 35, 42, 49].map((d): Cue => ["key", OPEN + d, 0.35]), ["lock", OPEN + 28, 0.4]] });

/* ---------- 2. Seven looks: shader slates on hard cuts ---------- */

const LOOKS: [string, string, string][] = [["orbit", "Orbit", "lumeo"], ["twist", "Twist", "sunset"], ["silk", "Silk", "ocean"], ["glass", "Glass", "candy"], ["pillars", "Pillars", "lime"], ["tiles", "Tiles", "neon"], ["pixels", "Pixels", "lumeo"]];
const paletteOf = (k: string) => (k === "lumeo" ? INKS : colorsOf(starter(k)));
const kitName = (k: string) => (k === "lumeo" ? "Lumeo" : starter(k).name);
const OpenLooks: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill style={{ background: C.cream }}><Grid />
    <At x={96} y={100}><Type size={150}>Brand pictures</Type><Type size={150} sun={ALL}>all look alike?</Type></At>
    {Array.from({ length: 7 }, (_, i) => <div key={i} style={{ position: "absolute", left: 110 + i * 168, top: 640, width: 140, height: 140, borderRadius: 26, background: "#CFCAC1", transform: `rotate(${(i % 2 ? 3 : -3)}deg)` }} />)}
    <Coin f={f - 40} x={1600} y={720} size={230} lean={-0.4} glow="rgba(60,25,10,.35)" />
  </AbsoluteFill>
);
const lookPart = (i: number): Part => [22, ({ t }) => {
  const [look, name, kit] = LOOKS[i];
  return (
    <AbsoluteFill style={{ transform: `scale(${1.06 - 0.06 * io(t, 0, 22)})` }}>
      <Shader src={`shader:${look}:${17 + i * 11}`} colors={paletteOf(kit)} at={0.6 + t / 90} style={full} /><Shade to={0.75} />
      <At x={96} y={70}><Mono size={30} color={C.cream}>0{i + 1} / 07</Mono></At>
      <div style={{ position: "absolute", left: 90, bottom: 80 }}><Type size={250} color={C.cream}>{name}</Type><Mono size={28} color="rgba(244,241,234,.75)" style={{ marginLeft: 12 }}>in the {kitName(kit)} kit</Mono></div>
    </AbsoluteFill>
  );
}];
const LooksAll: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: C.ink }}>
    {LOOKS.map(([look, , kit], i) => (
      <div key={look} style={{ position: "absolute", left: 40 + i * 264, top: 360, width: 240, height: 640, borderRadius: 30, overflow: "hidden", transform: `translateY(${(1 - pop(t, i * 3, 14)) * 700}px)`, boxShadow: "0 40px 60px -30px rgba(0,0,0,.8)" }}>
        <Shader src={`shader:${look}:${17 + i * 11}`} colors={paletteOf(kit)} at={0.6 + (t + 22) / 90} size={720} style={{ inset: 0, width: 240, height: 640 }} />
      </div>
    ))}
    <Head2 t={t} a="Seven looks." b="A new one each picture." color={C.cream} y={60} />
  </AbsoluteFill>
);
const SevenLooks = reel({ Open: OpenLooks, parts: [...LOOKS.map((_, i) => lookPart(i)), [100, LooksAll]], cut: "flash", tint: "#FFFFFF", music: "lumeo-series.wav" });

/* ---------- 3. Gather: a logo's own pixels fly home ---------- */

/** The Gather intro (lib/intro-gather.ts) drawn over the Pixels look, `t` in thirtieths from its start. */
const Gather: React.FC<{ t: number; logo: string; name: string; colors: string[]; scene: string }> = ({ t, logo, name, colors, scene }) => {
  const ref = useRef<HTMLCanvasElement>(null), [ready, setReady] = useState<{ dots: Dot[]; mark: HTMLCanvasElement; dot: number } | null>(null), [wait] = useState(() => delayRender(`gather ${name}`));
  useEffect(() => {
    void (async () => {
      const img = new Image();
      img.src = logo;
      await img.decode();
      await facesReady([DISPLAY], ["700", "800"]);
      const side = 512, mark = document.createElement("canvas"), m = mark.getContext("2d", { willReadFrequently: true })!, a = img.naturalWidth / Math.max(1, img.naturalHeight);
      mark.width = mark.height = side;
      const [lw, lh] = a >= 1 ? [side, side / a] : [side * a, side];
      m.drawImage(img, (side - lw) / 2, (side - lh) / 2, lw, lh);
      // Seeded, so every render tab draws the same dots.
      let s = 7;
      const random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
      const box = gatherBox(1920, 1080, true), step = side / 64;
      setReady({ dots: dotsOf(m.getImageData(0, 0, side, side).data, side, step, box, 1920, 1080, random), mark, dot: (box.side / side) * step * 0.8 });
    })();
  }, [logo]);
  useLayoutEffect(() => {
    if (!ready || !ref.current) return;
    const ctx = ref.current.getContext("2d")!;
    ctx.clearRect(0, 0, 1920, 1080);
    drawGather(ctx, 1920, 1080, t / 30, ready.dots, ready.dot, ready.mark, name, DISPLAY);
    continueRender(wait);
  }, [ready, t, name, wait]);
  return (
    <AbsoluteFill>
      <Shader src={scene} colors={colors} at={t / 90} style={full} />
      <canvas ref={ref} width={1920} height={1080} style={{ position: "absolute", ...full }} />
    </AbsoluteFill>
  );
};
const LIME = starter("lime");
const OpenGather: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill><Shader src="shader:pixels:52" colors={INKS} at={0.4} style={full} /><Shade to={0.4} />
    <At x={96} y={100}><Type size={150} color={C.cream}>Every logo intro</Type><Type size={150} sun={ALL}>spins the same way.</Type></At>
    <Coin f={f - 40} x={1560} y={760} size={230} lean={-0.4} glow="rgba(255,120,40,.35)" />
  </AbsoluteFill>
);
const GatherLumeo: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill><Gather t={t} logo={staticFile("scene-films/lumeo-icon.svg")} name="Lumeo" colors={INKS} scene="shader:pixels:52" />
    <Pill x={240} y={300} s={pop(t, 74, 12)} turn={-3} bg="rgba(20,18,17,.85)" color={C.cream} size={34}><Mono size={28} color={C.amber}>The logo&apos;s own pixels</Mono></Pill>
    <Pill x={1300} y={620} s={pop(t, 80, 12)} turn={2} bg="rgba(20,18,17,.85)" color={C.cream} size={34}><Mono size={28} color="#B98CFF">3 s, 1920 x 1080</Mono></Pill>
  </AbsoluteFill>
);
const GatherLime: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill><Gather t={t} logo={staticFile("scene-films/kits/lime.svg")} name="Lime" colors={colorsOf(LIME)} scene="shader:pixels:71" />
    <Caption t={t} at={70} text="Any brand's logo, from its own pixels." />
  </AbsoluteFill>
);
const GatherFilm = reel({ Open: OpenGather, parts: [[112, GatherLumeo], [104, GatherLime]], cut: "iris", tint: C.ink, music: "lumeo-identity.wav", cues: [["riser", OPEN + 4, 0.3], ["boom", OPEN + 48, 0.35], ["boom", OPEN + 112 + 48, 0.35]] });

/* ---------- 4. X headers: a tilted wall of banners ---------- */

const Banner: React.FC<{ look: string; kit: string; seed: number; t: number; w: number }> = ({ look, kit, seed, t, w }) => (
  <div style={{ position: "relative", width: w, height: w / 3, borderRadius: 18, overflow: "hidden", flex: "none", boxShadow: "0 30px 50px -26px rgba(0,0,0,.55)" }}>
    <Shader src={`shader:${look}:${seed}`} colors={paletteOf(kit)} at={0.5 + t / 120} size={720} style={{ inset: 0, width: w, height: w / 3 }} />
  </div>
);
const ROWS: [string, string][][] = [[["silk", "sunset"], ["pillars", "lumeo"], ["tiles", "ocean"]], [["pixels", "lime"], ["glass", "candy"], ["twist", "lumeo"]], [["orbit", "ocean"], ["silk", "neon"], ["pillars", "sunset"]]];
const OpenHeaders: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill style={{ background: C.cream }}><Grid />
    <At x={96} y={100}><Type size={150}>Your X header</Type><Type size={150} sun={ALL}>is two years old?</Type></At>
    <div style={{ position: "absolute", left: 150, top: 600, width: 1050, height: 350, borderRadius: 22, background: "linear-gradient(120deg, #BDB8AF, #D7D2C8)", transform: "rotate(-4deg)", boxShadow: shadow }}>
      <span style={{ position: "absolute", right: -30, top: -30, padding: "14px 30px", borderRadius: 99, background: INK, color: C.cream, fontFamily: MONO, fontSize: 34, transform: "rotate(8deg)" }}>2024</span>
    </div>
    <Coin f={f - 40} x={1600} y={760} size={220} lean={-0.4} glow="rgba(60,25,10,.35)" />
  </AbsoluteFill>
);
const HeaderWall: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: "#FFB627" }}>
    <div style={{ position: "absolute", left: -500, top: -120, width: 3000, transform: "rotate(-9deg)", display: "flex", flexDirection: "column", gap: 34 }}>
      {ROWS.map((row, r) => (
        <div key={r} style={{ display: "flex", gap: 34, transform: `translateX(${(r % 2 ? -1 : 1) * (t * 1.6) - 60 - 120 * r}px)` }}>
          {row.map(([look, kit], i) => <Banner key={i} look={look} kit={kit} seed={11 + r * 23 + i * 7} t={t} w={940} />)}
        </div>
      ))}
    </div>
    <div style={{ position: "absolute", left: 96, bottom: 70, padding: "24px 44px 34px", borderRadius: 34, background: C.cream, boxShadow: shadow, ...up(t, 10, 40) }}><Type size={104}>Headers, drawn</Type><Type size={104} sun={ALL}>in your brand&apos;s colors.</Type></div>
  </AbsoluteFill>
);
const HeaderProfile: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: "#FFB627" }}>
    <Stand f={t} at={-6} x={260} y={110} w={1400} h={860} turn={-2 + t / 40}>
      <div style={{ position: "absolute", inset: 0, borderRadius: 34, background: "#000", overflow: "hidden", boxShadow: shadow }}>
        <Banner look="pillars" kit="lumeo" seed={34} t={t + 40} w={1400} />
        <Img src={staticFile("scene-films/lumeo-icon.svg")} style={{ position: "absolute", left: 60, top: 360, width: 190, height: 190, borderRadius: 999, background: "#0B0A0A", border: "8px solid #000", padding: 20, boxSizing: "border-box" }} />
        <div style={{ position: "absolute", left: 64, top: 580, fontFamily: TEXT, fontWeight: 700, fontSize: 54, color: "#E7E9EA" }}>Lumeo</div>
        <div style={{ position: "absolute", left: 64, top: 650, fontFamily: TEXT, fontSize: 38, color: "#71767B" }}>@lumeotechnology</div>
      </div>
    </Stand>
    <Pill x={1180} y={860} s={pop(t, 30, 12)} turn={-3} bg={INK} color={C.cream} size={42}>1500 x 500, free to download</Pill>
  </AbsoluteFill>
);
const XHeaders = reel({ Open: OpenHeaders, parts: [[124, HeaderWall], [100, HeaderProfile]], cut: "shutter", tint: INK, music: "lumeo-every-channel.wav", cues: [["click", OPEN + 124 + 30, 0.5]] });

/* ---------- 5. The library: a mosaic of real files ---------- */

const LIB: [string, number][] = [["desktop-ae2298.jpg", 16 / 9], ["scene-9f9fce.jpg", 1], ["phone-ff0bb2.jpg", 0.46], ["desktop-4e8ebb.jpg", 16 / 9], ["scene-737bd4.jpg", 1], ["desktop-66d4ed.jpg", 16 / 9], ["phone-2e7b27.jpg", 0.46], ["scene-77b1d4.jpg", 1], ["desktop-b6ee3a.jpg", 16 / 9], ["scene-a52881.jpg", 1], ["desktop-1adcfb.jpg", 16 / 9], ["phone-40f25c.jpg", 0.46], ["scene-60b2cc.jpg", 1], ["desktop-062bbc.jpg", 16 / 9], ["scene-68190d.jpg", 1], ["phone-9c01ef.jpg", 0.46], ["desktop-3eb7fb.jpg", 16 / 9], ["scene-825ea9.jpg", 1], ["desktop-5098e0.jpg", 16 / 9], ["scene-a98dd7.jpg", 1], ["phone-e59f1c.jpg", 0.46], ["desktop-571d33.jpg", 16 / 9], ["scene-da49fe.jpg", 1], ["desktop-66cb83.jpg", 16 / 9]];
const HERO = "desktop-66d4ed.jpg";
const OpenLib: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill style={{ background: C.ink }}><Grid dark />
    <At x={96} y={100}><Type size={150} color={C.cream}>Need a wallpaper</Type><Type size={150} sun={ALL}>for your brand?</Type></At>
    {[["scene-9f9fce.jpg", 120, 600, 340, -5], ["desktop-ae2298.jpg", 500, 640, 600, 3], ["phone-ff0bb2.jpg", 1160, 560, 200, -2]].map(([s, x, y, w, r]) => <Img key={s as string} src={N(`lib/${s}`)} style={{ position: "absolute", left: x as number, top: y as number, width: w as number, borderRadius: 18, transform: `rotate(${r}deg)`, boxShadow: shadow }} />)}
    <Coin f={f - 40} x={1640} y={760} size={210} lean={-0.4} glow="rgba(255,120,40,.35)" />
  </AbsoluteFill>
);
const Mosaic: React.FC<{ t: number }> = ({ t }) => {
  const cols = [0, 1, 2, 3, 4, 5].map((c) => LIB.filter((_, i) => i % 6 === c)), zoom = io(t, 60, 112);
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <div style={{ position: "absolute", inset: 0, transform: `scale(${1 + zoom * 2.4})`, transformOrigin: "1040px 470px" }}>
        {cols.map((col, c) => (
          <div key={c} style={{ position: "absolute", left: 20 + c * 318, top: 0, width: 300, display: "flex", flexDirection: "column", gap: 18, transform: `translateY(${(c % 2 ? -260 : -60) + (c % 2 ? 1 : -1) * t * 1.6}px)` }}>
            {[...col, ...col].map(([s, r], i) => <Img key={i} src={N(`lib/${s}`)} style={{ width: 300, height: 300 / r, objectFit: "cover", borderRadius: 14, display: "block", outline: s === HERO && i < col.length ? `6px solid ${C.cream}` : undefined, opacity: s === HERO ? 1 : 1 - zoom * 0.6 }} />)}
          </div>
        ))}
      </div>
      {zoom > 0.98 && <Img src={N(`lib/${HERO}`)} style={{ position: "absolute", ...full, objectFit: "cover" }} />}
      <Caption t={t} at={14} text="Pictures holders' tabs drew, kept on /pixels." />
    </AbsoluteFill>
  );
};
const LibHero: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill><Img src={N(`lib/${HERO}`)} style={{ position: "absolute", ...full, objectFit: "cover", transform: `scale(${1 + t / 900})` }} /><Shade />
    <div style={{ position: "absolute", left: 96, bottom: 84 }}><div style={up(t, 2, 50)}><Type size={130} color={C.cream}>Full size,</Type></div><div style={up(t, 8, 50)}><Type size={130} sun={ALL}>free to download.</Type></div></div>
    <Pill x={1360} y={880} s={pop(t, 24, 12)} bg={C.cream} size={44}>Download</Pill>
    <Pill x={1300} y={780} s={pop(t, 18, 12)} bg="rgba(20,18,17,.8)" color={C.cream} size={34}><Mono size={28} color={C.cream}>3840 x 2160</Mono></Pill>
  </AbsoluteFill>
);
const LibraryFilm = reel({ Open: OpenLib, parts: [[126, Mosaic], [94, LibHero]], cut: "pixel", tint: C.ink, music: "lumeo-home-film.wav", cues: [["riser", OPEN + 50, 0.25], ["click", OPEN + 126 + 24, 0.5]] });

/* ---------- 6. Most copied this week: a leaderboard ---------- */

const RED = "#B3122E";
const TOP: [string, number][] = [["@packdigxyz", 3], ["@agentfloorworks", 3], ["@tilviaxyz", 3], ["@ratchet_on", 2], ["@hexseam", 2]];
const OpenCopied: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill style={{ background: RED }}>
    <At x={96} y={100}><Type size={150} color={C.cream}>Got copied this week?</Type><Type size={150} color="#FFD9A0">You&apos;re not alone.</Type></At>
    {[0, 1, 2].map((i) => <div key={i} style={{ position: "absolute", left: 140 + i * 70, top: 600 + i * 50, width: 900, height: 120, borderRadius: 24, background: i === 2 ? C.ink : "rgba(11,10,10,.35)", transform: "rotate(-3deg)" }}>{i === 2 && <span style={{ position: "absolute", left: 40, top: 30, fontFamily: LIGHT, fontWeight: 600, fontSize: 56, color: C.cream }}>1&nbsp;&nbsp;@packdigxyz</span>}</div>)}
    <Coin f={f - 40} x={1600} y={760} size={220} lean={-0.4} glow="rgba(40,0,0,.45)" />
  </AbsoluteFill>
);
const Board: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: C.ink }}>
    <At x={120} y={80}><Mono size={30} color="#FF6B7D">Most copied, last 7 days, 17 Dec</Mono></At>
    {TOP.map(([h, n], i) => {
      const p = pop(t, 8 + i * 12, 15);
      return (
        <div key={h} style={{ position: "absolute", left: 120, top: 170 + i * 168, width: 1680, height: 140, borderRadius: 30, background: i < 3 ? "#1C1615" : "#141211", display: "flex", alignItems: "center", padding: "0 50px", boxSizing: "border-box", transform: `translateX(${(1 - p) * 1900}px)` }}>
          <span style={{ width: 110, fontFamily: MONO, fontSize: 52, color: C.muted }}>{i + 1}</span>
          <span style={{ flex: 1, fontFamily: LIGHT, fontWeight: 600, fontSize: 76, color: C.cream, letterSpacing: "-0.03em" }}>{h}</span>
          <span style={{ padding: "14px 34px", borderRadius: 99, background: RED, fontFamily: LIGHT, fontWeight: 600, fontSize: 44, color: C.cream }}>{n} copies</span>
        </div>
      );
    })}
  </AbsoluteFill>
);
const BoardShot: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: RED }}>
    <Head2 t={t} a="On /radar," b="each with the real one." color={C.cream} sun="linear-gradient(100deg, #FFD9A0, #FFFFFF)" />
    <Stand f={t} at={-4} x={300} y={340} w={1320} h={650} turn={-3 + t / 40}><Img src={N("radar-most.png")} style={{ width: 1320, borderRadius: 26, boxShadow: shadow, background: "#0B0A0A" }} /><Ring t={t} at={40} x={1062} y={98} w={240} h={52} r={14} /></Stand>
  </AbsoluteFill>
);
const MostCopied = reel({ Open: OpenCopied, parts: [[110, Board], [100, BoardShot]], cut: "shutter", tint: C.ink, music: "lumeo-alarm.wav", cues: TOP.map((_, i): Cue => ["boom", OPEN + 8 + i * 12, 0.22]) });

/* ---------- 7. /copied in Telegram: lime and black ---------- */

const LIMEG = "#B8F03C", LIME_INK = "#0E1410";
const OpenBot: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill style={{ background: LIME_INK }}>
    <div style={{ position: "absolute", left: 0, top: 0, width: 1060, height: 1080, background: LIMEG }} />
    <At x={90} y={120}><Type size={140} color={LIME_INK}>Who got copied</Type><Type size={140} color={LIME_INK}>this week?</Type></At>
    <div style={{ position: "absolute", left: 1150, top: 260, width: 640, padding: "30px 40px", borderRadius: 30, background: "#1A2219", fontFamily: MONO, fontSize: 54, color: LIMEG }}>/copied<span style={{ opacity: f % 16 < 9 ? 1 : 0 }}>|</span></div>
    <Coin f={f - 40} x={1480} y={760} size={220} lean={-0.4} glow="rgba(184,240,60,.25)" />
  </AbsoluteFill>
);
const REPLY = <><b>Copied most this week</b><br /><br />1. @packdigxyz: 3 copies<br />2. @agentfloorworks: 3 copies<br />3. @tilviaxyz: 3 copies<br />4. @ratchet_on: 2 copies<br />5. @hexseam: 2 copies<br /><br />Copies used the brand&apos;s name or wore its X picture. Check any contract with /check.</>;
const BOT_MSGS: Msg[] = [{ at: -10, who: "Mia", text: "who's getting copied lately?" }, { at: 6, who: "Mia", text: "/copied" }, { at: 26, who: BOT, text: REPLY }];
const BotChat: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: LIMEG }}>
    <Stand f={t} at={-6} x={240} y={60} w={980} h={960} turn={-3 + t / 50}><Chat f={t} msgs={BOT_MSGS} w={980} h={960} /></Stand>
    <At x={1300} y={300}><div style={up(t, 30, 40)}><Type size={96} color={LIME_INK}>The radar&apos;s</Type><Type size={96} color={LIME_INK}>week, in chat.</Type></div></At>
  </AbsoluteFill>
);
const BotCommands: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: LIME_INK }}>
    {[["/check", "a contract's verdict"], ["/copied", "the most copied brands"], ["/points", "your points"]].map(([c, s], i) => (
      <div key={c} style={{ position: "absolute", left: 120 + i * 260, top: 120 + i * 230, ...up(t, 4 + i * 8, 60) }}>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 170, color: i === 1 ? LIMEG : C.cream, letterSpacing: "-0.04em" }}>{c}</span>
        <Mono size={30} color={C.muted} style={{ marginLeft: 30 }}>{s}</Mono>
      </div>
    ))}
    <Caption t={t} at={40} text="Add the Lumeo bot to your group." color={LIMEG} />
  </AbsoluteFill>
);
const CopiedBot = reel({ Open: OpenBot, parts: [[120, BotChat], [96, BotCommands]], cut: "flash", tint: LIMEG, music: "lumeo-ecosystem.wav", cues: [["click", OPEN + 6, 0.5], ["boom", OPEN + 26, 0.35]] });

/* ---------- 8. Tell the team: a real page, ringed ---------- */

const POST_TEXT = "@virtuals_io Virtuals Protocol's page on the Robinhood Chain Hub is ready for your team to claim: the contract, your links and a brand kit, plus an alarm when a launch copies your name or logo.";
const OpenTell: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill><Shader src="shader:pixels:64" colors={["#0B0A0A", "#43BBC2", "#F4F1EA", "#7B3FE4"]} at={0.4} style={full} /><Shade to={0.35} />
    <At x={96} y={100}><Type size={150} color={C.cream}>Found a project page</Type><Type size={150} sun={ALL}>nobody claimed?</Type></At>
    <Coin f={f - 40} x={1580} y={760} size={220} lean={-0.4} glow="rgba(67,187,194,.3)" />
  </AbsoluteFill>
);
/** The Hub page shot is 2000 x 1146; its Know the team? box sits at about 1325, 756, 375 x 170. */
const TellPage: React.FC<{ t: number }> = ({ t }) => {
  const z = io(t, 30, 100), k = 0.72 * (1 + z * 0.5), ox = -z * 640, oy = -z * 380;
  return (
    <AbsoluteFill><Shader src="shader:pixels:64" colors={["#0B0A0A", "#43BBC2", "#F4F1EA", "#7B3FE4"]} at={0.4 + t / 120} style={full} />
      <div style={{ position: "absolute", left: 200, top: 70, width: 1520, height: 880, borderRadius: 30, background: "#101010", boxShadow: shadow, overflow: "hidden", border: "2px solid rgba(255,255,255,.08)" }}>
        <div style={{ height: 54, display: "flex", alignItems: "center", justifyContent: "center", borderBottom: "1px solid rgba(255,255,255,.08)" }}><Mono size={22} color={C.muted}>Robinhood Chain Hub · Virtuals Protocol</Mono></div>
        <div style={{ position: "absolute", left: 0, top: 54, transform: `translate(${ox}px, ${oy}px) scale(${k})`, transformOrigin: "0 0" }}>
          <Img src={N("hub-tell.png")} style={{ width: 2000, display: "block" }} />
          <Ring t={t} at={96} x={1325} y={756} w={375} h={170} />
        </div>
      </div>
      <Caption t={t} at={70} text="Tell them on X. Only the team can claim it." />
    </AbsoluteFill>
  );
};
const TellPost: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: "#43BBC2" }}>
    <Head2 t={t} a="One tap" b="writes the post." color={INK} />
    <Stand f={t} at={-4} x={360} y={390} w={1200} h={600} turn={-2 + t / 50}>
      <div style={{ position: "absolute", inset: 0, borderRadius: 34, background: "#000", padding: "48px 56px", boxSizing: "border-box", boxShadow: shadow, fontFamily: TEXT, fontSize: 44, lineHeight: 1.4, color: "#E7E9EA" }}>
        {POST_TEXT.slice(0, Math.floor(t * 3.2))}<span style={{ color: "#1D9BF0", opacity: t % 16 < 9 ? 1 : 0 }}>|</span>
        <span style={{ position: "absolute", right: 50, bottom: 44, padding: "16px 44px", borderRadius: 99, background: "#EFF3F4", color: "#0F1419", fontWeight: 700, fontSize: 38 }}>Post</span>
      </div>
    </Stand>
  </AbsoluteFill>
);
const TellTeam = reel({ Open: OpenTell, parts: [[140, TellPage], [100, TellPost]], cut: "iris", tint: C.ink, music: "robinhood-chain-hub.wav", cues: [["lock", OPEN + 96, 0.4]] });

/* ---------- 9. The big number ---------- */

const STAT = "Exports are 40% faster: same kit, same checks";
const OpenNumber: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill style={{ background: C.cream }}><Grid />
    <At x={96} y={100}><Type size={150}>Your best number,</Type><Type size={150} sun={ALL}>lost in a sentence?</Type></At>
    <div style={{ position: "absolute", left: 120, top: 680, fontFamily: TEXT, fontWeight: 500, fontSize: 64, color: "#8F8A83" }}>Exports are <span style={{ color: INK, borderBottom: `8px solid ${C.ember}` }}>40%</span> faster: same kit, same checks</div>
    <Coin f={f - 40} x={1660} y={480} size={190} lean={-0.4} glow="rgba(60,25,10,.35)" />
  </AbsoluteFill>
);
const NumberSlam: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: C.ember, display: "grid", placeItems: "center" }}>
    <span style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 640, letterSpacing: "-0.07em", color: C.cream, lineHeight: 1, transform: `rotate(${-4 + io(t, 0, 30) * 4}deg) scale(${0.7 + 0.3 * pop(t, 0, 11)})` }}>{Math.round(40 * io(t, 2, 34))}%</span>
  </AbsoluteFill>
);
const NumberPost: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill><Grid />
    <Head2 t={t} a="Big number," b="read from your words." />
    <Stand f={t} at={-4} x={360} y={330} w={1200} h={675} turn={-3 + t / 40}><div style={{ borderRadius: 26, overflow: "hidden", boxShadow: shadow }}><Post kit={LUMEO} text={STAT} scene="shader:silk:30" t={1.5 + t / 30} variant="stat" /></div></Stand>
  </AbsoluteFill>
);
const NumberRules: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: C.ink }}>
    <Head2 t={t} a="Never a version," b="a time or a date." color={C.cream} />
    {["v2", "17:00", "03"].map((s, i) => (
      <div key={s} style={{ position: "absolute", left: 220 + i * 520, top: 520, ...up(t, 8 + i * 6, 60) }}>
        <span style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 200, color: "#5F5A53", letterSpacing: "-0.05em" }}>{s}</span>
        <div style={{ position: "absolute", left: -20, right: -20, top: 120, height: 14, borderRadius: 7, background: C.ember, transform: `rotate(-8deg) scaleX(${io(t, 18 + i * 6, 28 + i * 6)})`, transformOrigin: "left" }} />
      </div>
    ))}
  </AbsoluteFill>
);
const BigNumber = reel({ Open: OpenNumber, parts: [[60, NumberSlam], [116, NumberPost], [80, NumberRules]], cut: "flash", tint: C.cream, music: "lumeo-mcp.wav", cues: [["boom", OPEN + 2, 0.4], ...[0, 1, 2].map((i): Cue => ["deny", OPEN + 176 + 18 + i * 6, 0.3])] });

/* ---------- 10. Ten templates: a fan of cards ---------- */

const VIOLET = "#5B2BC4";
const TEMPLATES: [string, string][] = [["Release", "A new version is out"], ["Update", "Short news for the feed"], ["Event", "A call or a stream"], ["Big news", "A number to celebrate"], ["Weekly recap", "What shipped this week"], ["Docs", "A guide or a how-to"], ["Quote", "A line from the team"], ["Hiring", "An open role"], ["Stat", "One number, said loud"], ["Heads-up", "Planned downtime"]];
const CARD_INKS = [C.cream, "#FFD9A0", "#FFFFFF", "#F6C9E0", "#D9F7A8"];
const OpenTemplates: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill style={{ background: VIOLET }}>
    <At x={96} y={100}><Type size={150} color={C.cream}>Same post,</Type><Type size={150} color="#FFD9A0">every single week?</Type></At>
    {[0, 1, 2].map((i) => <div key={i} style={{ position: "absolute", left: 260 + i * 26, top: 560 - i * 18, width: 520, height: 380, borderRadius: 30, background: i === 2 ? C.cream : "rgba(244,241,234,.4)", transform: `rotate(${-6 + i * 3}deg)`, boxShadow: shadow }} />)}
    <Coin f={f - 40} x={1560} y={760} size={220} lean={-0.4} glow="rgba(20,0,60,.4)" />
  </AbsoluteFill>
);
const Fan: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: VIOLET }}>
    {TEMPLATES.map(([name, note], i) => {
      const p = pop(t, 4 + i * 3, 15), a = (i - 4.5) * 8.5 * p;
      return (
        <div key={name} style={{ position: "absolute", left: 810, top: 470, width: 300, height: 420, transformOrigin: "150px 1100px", transform: `rotate(${a}deg) translateY(${(1 - p) * 500}px)` }}>
          <div style={{ position: "absolute", inset: 0, borderRadius: 26, background: CARD_INKS[i % CARD_INKS.length], boxShadow: "0 30px 50px -20px rgba(0,0,0,.5)", padding: 30, boxSizing: "border-box" }}>
            <Mono size={20} color="#5F5A53">{String(i + 1).padStart(2, "0")}</Mono>
            <div style={{ marginTop: 16, fontFamily: LIGHT, fontWeight: 600, fontSize: 46, lineHeight: 1.05, color: INK, letterSpacing: "-0.03em" }}>{name}</div>
            <div style={{ marginTop: 14, fontFamily: TEXT, fontSize: 24, color: "#5F5A53" }}>{note}</div>
          </div>
        </div>
      );
    })}
    <Head2 t={t} a="Ten post templates" b="in Studio." color={C.cream} sun="linear-gradient(100deg, #FFD9A0, #FFFFFF)" y={60} />
  </AbsoluteFill>
);
const THREE: [string, string, string, string][] = [["Weekend update: v2 is live", "sunset", "stack", "shader:twist:22"], ["We're hiring: a product designer who loves type", "ocean", "panel", "shader:glass:40"], ["Ship small, ship every day: our team motto", "candy", "quote", "shader:silk:12"]];
const Three: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill><Grid />
    <Head2 t={t} a="Pick one," b="your kit stays." />
    {THREE.map(([text, kit, variant, scene], i) => (
      <Stand key={text} f={t} at={i * 6} x={70 + i * 610} y={420 + (i % 2) * 70} w={560} h={315} turn={(i - 1) * 8}><div style={{ borderRadius: 18, overflow: "hidden", boxShadow: shadow }}><Post kit={starter(kit)} text={text} scene={scene} t={1 + t / 30} variant={variant} /></div></Stand>
    ))}
  </AbsoluteFill>
);
const TemplatesFilm = reel({ Open: OpenTemplates, parts: [[110, Fan], [116, Three]], cut: "shutter", tint: C.cream, music: "lumeo-design-demo.wav", cues: TEMPLATES.map((_, i): Cue => ["tick", OPEN + 4 + i * 3, 0.25]) });

/* ---------- 11. Five ready kits: flat color slates ---------- */

const KITS = ["sunset", "ocean", "mono", "candy", "lime"];
const OpenKits: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill>
    {KITS.map((k, i) => <div key={k} style={{ position: "absolute", left: i * 384, top: 0, width: 385, height: 1080, background: starter(k).colors[0].value }} />)}
    <div style={{ position: "absolute", left: 80, top: 90, padding: "26px 48px 40px", borderRadius: 40, background: C.cream, boxShadow: shadow }}><Type size={140}>No brand kit yet?</Type><Type size={140} sun={ALL}>Start from one.</Type></div>
    <Coin f={f - 40} x={1600} y={800} size={200} lean={-0.4} glow="rgba(0,0,0,.45)" />
  </AbsoluteFill>
);
const kitPart = (i: number): Part => [30, ({ t }) => {
  const k = starter(KITS[i]), [ground, accent, text, extra] = colorsOf(k), note = ["Warm and glowing, for launches", "Cool and clear, for docs and how-tos", "Black, white and grey, for engineering", "Light and playful, for community", "Dark with a sharp green, for stats"][i];
  return (
    <AbsoluteFill style={{ background: ground }}>
      <Img src={staticFile(`scene-films/kits/${KITS[i]}.svg`)} style={{ position: "absolute", left: 130, top: 300, width: 380, height: 380, transform: `scale(${0.85 + 0.15 * pop(t, 0, 12)}) rotate(${-6 + t / 5}deg)` }} />
      <div style={{ position: "absolute", left: 640, top: 300 }}>
        <Type size={240} color={text}>{k.name}</Type>
        <div style={{ fontFamily: TEXT, fontSize: 46, color: text, opacity: 0.8, marginTop: 10 }}>{note}</div>
        <div style={{ display: "flex", gap: 22, marginTop: 44 }}>{[ground, accent, text, extra].map((c, j) => <i key={j} style={{ width: 90, height: 90, borderRadius: 99, background: c, border: `5px solid ${text}`, transform: `scale(${pop(t, 4 + j * 3, 12)})` }} />)}</div>
      </div>
      <At x={96} y={70}><Mono size={30} color={text}>0{i + 1} / 05</Mono></At>
    </AbsoluteFill>
  );
}];
const KitsAll: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: C.cream }}><Grid />
    <Head2 t={t} a="Five kits," b="ready in Studio." />
    {KITS.map((id, i) => {
      const k = starter(id), [ground, accent, text] = colorsOf(k);
      return (
        <div key={id} style={{ position: "absolute", left: 90 + i * 352, top: 430, width: 330, height: 460, borderRadius: 30, background: ground, boxShadow: shadow, transform: `translateY(${(1 - pop(t, i * 4, 14)) * 700}px) rotate(${(i - 2) * 2}deg)`, padding: 34, boxSizing: "border-box" }}>
          <Img src={staticFile(`scene-films/kits/${id}.svg`)} style={{ width: 150, height: 150 }} />
          <div style={{ marginTop: 40, fontFamily: LIGHT, fontWeight: 600, fontSize: 64, color: text, letterSpacing: "-0.04em" }}>{k.name}</div>
          <div style={{ marginTop: 20, height: 18, width: 160, borderRadius: 9, background: accent }} />
        </div>
      );
    })}
  </AbsoluteFill>
);
const KitsFilm = reel({ Open: OpenKits, parts: [...KITS.map((_, i) => kitPart(i)), [90, KitsAll]], cut: "flash", tint: "#FFFFFF", music: "lumeo-brand-ad.wav" });

/* ---------- 12. The week: one word per beat on flat colors ---------- */

const WEEK: [string, string, string, string][] = [
  ["Radar.", "Every new launch on Robinhood Chain, checked", C.ink, C.cream],
  ["Search.", "By contract, name or ticker", C.ember, C.cream],
  ["Official.", "The mark on a Hub page", "#0E2219", "#3DDC97"],
  ["/check", "A verdict in your Telegram group", "#B8F03C", "#0E1410"],
  ["Alarm.", "A launch wears your X picture? You hear it", C.rose, C.cream],
  ["Pixel share.", "Your tab draws for brands", C.violet, C.cream],
  ["Claim.", "Every hour that ends, credited", C.cream, INK],
  ["Most copied.", "The radar's week, on /radar", "#B3122E", C.cream],
  ["Tell the team.", "On any unclaimed Hub page", "#43BBC2", INK],
  ["Library.", "Free brand pictures, full size", C.amber, INK],
  ["Seven looks.", "Pillars, Tiles and Pixels are new", "#141211", "#FFD9A0"],
];
const OpenWeek: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill style={{ background: C.cream }}><Grid />
    <At x={96} y={100}><Type size={150}>What did Lumeo</Type><Type size={150} sun={ALL}>ship this week?</Type></At>
    <At x={110} y={520}><Mono size={34} color={INK}>Dec 11 - Dec 17</Mono></At>
    <div style={{ position: "absolute", left: 110, top: 600, display: "flex", gap: 14 }}>{WEEK.map(([, , bg], i) => <i key={i} style={{ width: 70, height: 70, borderRadius: 16, background: bg, border: "3px solid rgba(20,18,17,.12)" }} />)}</div>
    <Coin f={f - 40} x={1600} y={760} size={220} lean={-0.4} glow="rgba(60,25,10,.35)" />
  </AbsoluteFill>
);
const wordPart = (i: number): Part => [17, ({ t }) => {
  const [w, s, bg, ink] = WEEK[i];
  return (
    <AbsoluteFill style={{ background: bg }}>
      <At x={96} y={70}><Mono size={28} color={ink}>{String(i + 1).padStart(2, "0")} / {WEEK.length}</Mono></At>
      <div style={{ position: "absolute", left: 90, top: 330, transform: `translateX(${(1 - pop(t, 0, 13)) * 160}px)` }}>
        <Type size={250} color={ink}>{w}</Type>
        <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 54, color: ink, opacity: 0.85, marginTop: 18, marginLeft: 10 }}>{s}</div>
      </div>
    </AbsoluteFill>
  );
}];
const WeekEnd: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: C.ink }}><Grid dark />
    <Head2 t={t} a="All live today." b="Try any of them." color={C.cream} y={340} size={150} />
  </AbsoluteFill>
);
const WeekFilm = reel({ Open: OpenWeek, parts: [...WEEK.map((_, i) => wordPart(i)), [70, WeekEnd]], cut: "flash", tint: "#FFFFFF", music: "lumeo-week-recap.wav" });

export const NEXT = { FirstPaid, SevenLooks, GatherFilm, XHeaders, LibraryFilm, MostCopied, CopiedBot, TellTeam, BigNumber, TemplatesFilm, KitsFilm, WeekFilm };
