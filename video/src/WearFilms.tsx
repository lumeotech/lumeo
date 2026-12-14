import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, Img, staticFile } from "remotion";
import { cardMotion, frameOf } from "@/components/cards/motion";
import { drawLayout } from "@/components/render";
import { movingAssets } from "@/components/video";
import { surfaceSrc } from "@/lib/background";
import { planCard, type CardSpec } from "@/lib/cards";
import { openCast, type CastSurface } from "@/lib/cast";
import { cutGround } from "@/lib/cutout";
import { milestoneSpec, recapSpec } from "@/lib/data-cards";
import { formatById, type FormatId } from "@/lib/formats";
import { drawIntro, introFar, introTurn } from "@/lib/intro";
import type { Kit } from "@/lib/kit";
import { manualWords, PNL_EXAMPLE, pnlSpec } from "@/lib/pnl-card";
import { openShader } from "@/lib/shader-scene";
import { drawWear } from "@/lib/wear";
import { C, DISPLAY, MONO, io } from "./Ad";
import { Grid, INK, Type } from "./HolderFilm";
import { pop, up } from "./IdlexCollab";
import { Caret, colorsOf, film, Head, LUMEO, Pane, Pointer, Said, shadow, Stand, starter, type Cue } from "./SceneFilms";
import { Coin, At, type Opening } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";

/**
 * Four short videos: community pictures, wallpapers, cards of numbers beside the scene and the logo intro. The pictures,
 * cards and clips in them are made by the site's own code. The members and the numbers are made up. Times in thirtieths.
 */
type Made = { w: number; h: number; draw: (ctx: CanvasRenderingContext2D, t: number) => void; close?: () => void };
/** A canvas the site's code draws on, at `t` seconds. */
const Drawn: React.FC<{ make: () => Promise<Made>; t?: number; style?: React.CSSProperties }> = ({ make, t = 0, style }) => {
  const el = useRef<HTMLCanvasElement>(null), [made, setMade] = useState<Made | null>(null), [wait] = useState(() => delayRender("drawn"));
  useEffect(() => {
    let mine: Made | null = null, off = false;
    void document.fonts.ready.then(make).then((m) => { if (off) return m.close?.(); mine = m; el.current!.width = m.w; el.current!.height = m.h; setMade(m); });
    return () => { off = true; mine?.close?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useLayoutEffect(() => { if (!made) return; made.draw(el.current!.getContext("2d")!, t); continueRender(wait); }, [made, t, wait]);
  return <canvas ref={el} style={{ display: "block", width: "100%", height: "100%", ...style }} />;
};
const picture = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const member = (n: number) => staticFile(`brand-films/m${n}.svg`);

/** What /wear makes of a member's picture: cut out by the site's own code and set before the scene, or in a ring of it. */
const wear = (n: number, look: string, colors: string[], behind = true) => async (): Promise<Made> => {
  const img = await picture(member(n)), c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = c.height = 800;
  g.drawImage(img, 0, 0, 800, 800);
  if (behind) { const px = g.getImageData(0, 0, 800, 800); if (!cutGround(px.data, 800, 800)) throw new Error(`member ${n} was not cut`); g.putImageData(px, 0, 0); }
  const s = openShader(`shader:${look}`, colors, 800), copy = document.createElement("canvas");
  s.draw(1); copy.width = copy.height = 800; copy.getContext("2d")!.drawImage(s.canvas, 0, 0); s.close();
  return { w: 800, h: 800, draw: (ctx) => drawWear(ctx, 800, copy, colors[0], c, behind, { zoom: 1, x: 0, y: 0 }) };
};
/** The scene at the shape of a screen, as the wallpaper is. */
const wall = (look: string, colors: string[], w: number, h: number) => async (): Promise<Made> => {
  const s = openShader(`shader:${look}`, colors, [w, h]);
  return { w, h, draw: (ctx) => { s.draw(1); ctx.drawImage(s.canvas, 0, 0, w, h); }, close: s.close };
};
/** A card beside the kit's scene, at `t` seconds of the video Studio makes of it. */
const card = (kit: Kit, spec: CardSpec | { error: string }, look: string, fmt: FormatId = "post-16x9") => async (): Promise<Made> => {
  if ("error" in spec) throw new Error(spec.error);
  // The assets loader reads pictures by address: the scene gets one pixel to start with, then its canvas.
  const dot = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='9' height='9'/%3E", l = planCard(kit, formatById(fmt)!, spec, 1, { scene: dot }).find((x) => x.variant === "scene" && x.pass);
  if (!l) throw new Error(`no card for ${kit.name}`);
  const bg = { imageUrl: dot, scene: `shader:${look}`, palette: colorsOf(kit), seed: 1, cast: null };
  const m = await movingAssets(l, kit.logo.src, bg, 5, 1400), motion = cardMotion(l, { autoplay: false });
  return { w: l.width, h: l.height, close: m.close, draw: (ctx, t) => { motion.tl.seek(Math.min(t * 1000, motion.tl.duration)); m.assets.scene?.(t); const f = frameOf(motion, l); ctx.clearRect(0, 0, l.width, l.height); drawLayout(ctx, f.layout, m.assets, bg, f.frame); } };
};
/** The logo intro at `t` of its three seconds. */
const intro = (kit: Kit, surface: CastSurface["look"], look: string, w: number, h: number, px = 1600) => async (): Promise<Made> => {
  const s = await openCast(kit.logo.src, { src: staticFile(`brand-films${surfaceSrc(surface).replace("/surfaces", "")}`), look: surface, back: `shader:${look}` }, colorsOf(kit), px, introFar({ w, h }));
  return { w, h, close: s.close, draw: (ctx, t) => { s.draw(introTurn(t)); ctx.imageSmoothingQuality = "high"; drawIntro(ctx, w, h, s.canvas, t, kit.name, DISPLAY); } };
};
const Chip: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => <span style={{ position: "absolute", background: "#FFFFFF", borderRadius: 99, padding: "16px 34px", boxShadow: "0 20px 40px -14px rgba(60,25,10,.5)", fontFamily: MONO, fontWeight: 500, fontSize: 32, color: INK, whiteSpace: "nowrap", ...style }}>{children}</span>;

/* ---------- the openings: an amber crowd, an old desktop, a spreadsheet, a film leader ---------- */

const OpenWear: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: "#FFB020", overflow: "hidden" }}>
    {[...Array(8)].map((_, i) => (
      <div key={i} style={{ position: "absolute", left: -60 + i * 262, top: 560 + (i % 2) * 120 + Math.sin(f / 14 + i * 1.7) * 9, width: 350, height: 350, borderRadius: 999, overflow: "hidden", boxShadow: "0 0 0 12px #FFB020, 0 40px 50px -16px rgba(110,50,0,.6)", zIndex: i % 2 ? 2 : 1 }}><Img src={member(i + 1)} style={{ width: "100%", display: "block" }} /></div>
    ))}
    <Coin f={f} x={1625} y={280} size={222} lean={-0.4} glow="rgba(110,50,0,.55)" />
    <At x={90} y={70}><Type size={186}>They love you.</Type><Type size={186} color="#FFFFFF">It doesn't show.</Type></At>
  </AbsoluteFill>
);

/** Two-tone edges, as windows had before they had shadows. */
const bevel = "inset 4px 4px 0 #FFFFFF, inset -4px -4px 0 #7B7B7B";
const OpenWalls: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: "#0B7C7C", overflow: "hidden" }}>
    {["Deck v9 FINAL", "Deck v9 FINAL (2)", "Untitled", "Do not open"].map((n, i) => (
      <div key={n} style={{ position: "absolute", left: 40, top: 44 + i * 232, width: 230, textAlign: "center", fontFamily: MONO, fontWeight: 500, fontSize: 25, color: "#FFFFFF" }}>
        <svg width="104" height="104" viewBox="0 0 13 13" shapeRendering="crispEdges">{i % 2 ? <><path d="M1 3h4l1 1h6v7H1z" fill="#F2C14E" /><path d="M1 5h11v1H1z" fill="#FFE39A" /></> : <><path d="M2 1h6l3 3v8H2z" fill="#FFFFFF" /><path d="M8 1v3h3" fill="#BDBDBD" /><path d="M4 6h5v1H4zM4 8h5v1H4z" fill="#2A3A8F" /></>}</svg><br />{n}
      </div>
    ))}
    <div style={{ position: "absolute", left: 330, top: 120, width: 1500, height: 760, background: "#C6C6C6", boxShadow: `${bevel}, 14px 14px 0 rgba(0,0,0,.35)`, padding: 10, boxSizing: "border-box" }}>
      <div style={{ height: 66, background: "#12127E", color: "#FFFFFF", fontFamily: MONO, fontWeight: 500, fontSize: 32, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 10px 0 24px" }}>You are sharing your screen<span style={{ display: "flex", gap: 8 }}>{["_", "x"].map((c) => <b key={c} style={{ width: 48, height: 46, background: "#C6C6C6", boxShadow: bevel, color: INK, textAlign: "center", lineHeight: "40px" }}>{c}</b>)}</span></div>
      <div style={{ padding: "62px 0 0 54px" }}><Type size={172}>Your brand</Type><Type size={172}>is not</Type><Type size={172} color="#B3261E">in the room.</Type></div>
    </div>
    <Coin f={f} x={1565} y={470} size={228} lean={-0.5} glow="rgba(0,0,0,.4)" />
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 92, background: "#C6C6C6", boxShadow: "inset 0 5px 0 #FFFFFF", fontFamily: MONO, fontWeight: 500, fontSize: 32, color: INK }}><span style={{ position: "absolute", left: 14, top: 16, padding: "12px 34px", boxShadow: bevel }}>Menu</span><span style={{ position: "absolute", right: 14, top: 16, padding: "12px 34px", boxShadow: "inset 4px 4px 0 #7B7B7B, inset -4px -4px 0 #FFFFFF" }}>9:41 AM</span></div>
  </AbsoluteFill>
);

const CELLS = [["Week 50", "This week", "Last week"], ["Releases", "12", "7"], ["Partners", "3", "1"], ["New chains", "1", "0"], ["Calls", "4", "2"]], CW = 330, CH = 90;
const OpenNumbers: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: "#FFFFFF", overflow: "hidden" }}>
    <div style={{ position: "absolute", left: 0, top: 0, right: 0, height: CH, background: "#E9ECEA", borderBottom: "3px solid #B9BFBB", fontFamily: LIGHT, fontWeight: 500, fontSize: 34, color: "#5D6660" }}>{"ABCDEF".split("").map((c, i) => <span key={c} style={{ position: "absolute", left: 100 + i * CW, width: CW, textAlign: "center", lineHeight: `${CH}px`, boxShadow: "inset 3px 0 0 #D3D8D5" }}>{c}</span>)}</div>
    {[...Array(11)].map((_, r) => <div key={r} style={{ position: "absolute", left: 0, right: 0, top: CH * (r + 1), height: CH, boxShadow: "inset 0 -3px 0 #E1E5E2" }}><span style={{ position: "absolute", left: 0, width: 100, height: CH, background: "#E9ECEA", textAlign: "center", lineHeight: `${CH}px`, fontFamily: LIGHT, fontSize: 32, color: "#5D6660" }}>{r + 1}</span>{[1, 2, 3, 4, 5].map((c) => <i key={c} style={{ position: "absolute", left: 100 + c * CW, top: 0, width: 3, height: CH, background: "#E1E5E2" }} />)}</div>)}
    {CELLS.map((row, r) => row.map((v, c) => <span key={`${r}${c}`} style={{ position: "absolute", left: 100 + c * CW, top: CH * (6 + r), width: CW, height: CH, padding: "0 26px", boxSizing: "border-box", textAlign: c ? "right" : "left", fontFamily: LIGHT, fontWeight: r ? 400 : 600, fontSize: 44, lineHeight: `${CH}px`, color: "#39423D" }}>{v}</span>))}
    <div style={{ position: "absolute", left: 100, top: CH * 1, width: CW * 5, height: CH * 5, background: "#FFFFFF", boxShadow: "0 0 0 8px #15803D", padding: "34px 44px", boxSizing: "border-box" }}><Type size={180}>Great week.</Type><Type size={180} color="#15803D">Dull screenshot.</Type><i style={{ position: "absolute", right: -18, bottom: -18, width: 28, height: 28, background: "#15803D", boxShadow: "0 0 0 5px #FFFFFF" }} /></div>
    <Coin f={f} x={1490} y={780} size={240} lean={-0.45} glow="rgba(20,40,30,.4)" />
  </AbsoluteFill>
);

const OpenIntro: Opening = ({ f }) => {
  const sweep = (f % 30) / 30, cx = 1340, cy = 540, edge = `${cx}px ${cy}px`;
  return (
    <AbsoluteFill style={{ background: "#D83791", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, background: `conic-gradient(from 0deg at ${edge}, rgba(80,0,50,.5) ${sweep * 360}deg, rgba(80,0,50,0) 0)` }} />
      <div style={{ position: "absolute", left: cx - 3, top: 0, bottom: 0, width: 6, background: C.cream }} /><div style={{ position: "absolute", top: cy - 3, left: 0, right: 0, height: 6, background: C.cream }} />
      {[480, 400].map((r) => <div key={r} style={{ position: "absolute", left: cx - r, top: cy - r, width: r * 2, height: r * 2, borderRadius: 9999, border: `9px solid ${C.cream}`, boxSizing: "border-box" }} />)}
      <Coin f={f} x={cx} y={cy} size={320} lean={-0.3} glow="rgba(60,0,40,.6)" />
      <div style={{ position: "absolute", left: 76, top: 120, padding: "0 30px 22px 14px", background: "#D83791" }}><Type size={180} color={C.cream}>3 seconds.</Type></div>
      <div style={{ position: "absolute", left: 76, top: 640, padding: "0 30px 22px 14px", background: "#D83791" }}><Type size={180}>Then they</Type><Type size={180}>scroll.</Type></div>
    </AbsoluteFill>
  );
};

/* ---------- 1. community pictures ---------- */

const ONE = 62, CREW = ONE + 88, LINK = CREW + 112, OWN = "twist:30", CLUB = starter("midnight");
const One: React.FC<{ f: number }> = ({ f }) => {
  const t = f - ONE, on = io(t, 30, 50), press = t > 24 && t < 30, go = 1 - io(t, 4, 24);
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={ONE + 4} a="Add your" b="picture." />
      <div style={{ position: "absolute", left: 1010, top: 250, width: 700, height: 700, borderRadius: 999, overflow: "hidden", boxShadow: shadow, transform: `scale(${pop(f, ONE - 4, 14) * (1 + 0.06 * Math.sin(Math.PI * io(t, 30, 46)))})` }}>
        <Img src={member(2)} style={{ position: "absolute", width: "100%" }} />
        <div style={{ position: "absolute", inset: 0, clipPath: `circle(${on * 110}% at 50% 60%)` }}><Drawn make={wear(2, OWN, colorsOf(CLUB))} /></div>
      </div>
      <div style={{ position: "absolute", left: 210, top: 330, width: 620, ...up(f, ONE + 2, 50) }}>
        <div style={{ display: "flex", alignItems: "center", gap: 22, fontFamily: LIGHT, fontWeight: 600, fontSize: 52, letterSpacing: "-0.03em", color: INK }}><Img src={CLUB.logo.src} style={{ width: 76, height: 76, background: colorsOf(CLUB)[0], borderRadius: 20, padding: 12, boxSizing: "border-box" }} />{CLUB.name}</div>
        <div style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 88, lineHeight: 1.06, letterSpacing: "-0.05em", color: INK, margin: "44px 0" }}>Wear {CLUB.name}.<br />Keep your face.</div>
        <span style={{ display: "inline-flex", fontFamily: LIGHT, fontWeight: 600, fontSize: 40, letterSpacing: "-0.02em", background: "#FFFFFF", borderRadius: 999, padding: 12, boxShadow: "0 24px 50px -20px rgba(60,25,10,.45)" }}>{["Around you", "Behind you"].map((s, i) => <b key={s} style={{ fontWeight: 600, borderRadius: 999, padding: "20px 36px", background: (t > 28) === !!i ? INK : "transparent", color: (t > 28) === !!i ? C.cream : INK }}>{s}</b>)}</span>
      </div>
      <Pointer x={650 + go * 420} y={770 + go * 240} press={press} />
    </AbsoluteFill>
  );
};
const Crew: React.FC<{ f: number }> = ({ f }) => {
  const t = f - CREW;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={CREW + 2} a="Their faces." b="Your brand." />
      <div style={{ position: "absolute", inset: 0, perspective: 2200 }}><div style={{ position: "absolute", inset: 0, transform: `rotateY(${-6 + t / 10}deg) rotateX(4deg)` }}>
        {[...Array(8)].map((_, i) => {
          const on = io(t, 26 + i * 4, 40 + i * 4), s = pop(f, CREW - 6 + i * 2, 14);
          return <div key={i} style={{ position: "absolute", left: 178 + (i % 4) * 400, top: 230 + Math.floor(i / 4) * 400, width: 364, height: 364, borderRadius: 999, overflow: "hidden", boxShadow: "0 40px 60px -26px rgba(60,25,10,.6)", transform: `scale(${s * (1 + 0.1 * Math.sin(Math.PI * on))})` }}>
            <Img src={member(i + 1)} style={{ position: "absolute", width: "100%" }} />
            <div style={{ position: "absolute", inset: 0, clipPath: `circle(${on * 110}% at 50% 60%)` }}><Drawn make={wear(i + 1, OWN, colorsOf(CLUB), i % 3 !== 1)} /></div>
          </div>;
        })}
      </div></div>
    </AbsoluteFill>
  );
};
const Wear = film(LINK + 54, [ONE, CREW, LINK], [["click", ONE + 25, 0.6], ["boom", ONE + 30, 0.45], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i): Cue => ["tick", CREW + 28 + i * 4, 0.4])],
  OpenWear, ({ f }) => (f < CREW ? <One f={f} /> : f < LINK ? <Crew f={f} /> : <Said f={f - LINK} src={`shader:${OWN}`} a="Share one link." b="They wear it." />));

/* ---------- 2. wallpapers ---------- */

const DESK = 62, TEAM = DESK + 100, ROOM = TEAM + 104;
const Laptop: React.FC<{ on: number; look: string; colors: string[]; w: number }> = ({ on, look, colors, w }) => {
  const h = (w * 9) / 16;
  return (
    <div style={{ position: "relative", width: w }}>
      <div style={{ background: "#17151A", borderRadius: w * 0.028, padding: w * 0.018, boxShadow: shadow }}><div style={{ position: "relative", height: h, borderRadius: w * 0.014, overflow: "hidden", background: "#8E979B" }}><div style={{ position: "absolute", inset: 0, clipPath: `inset(0 ${(1 - on) * 100}% 0 0)` }}><Drawn make={wall(look, colors, 1920, 1080)} /></div></div></div>
      <div style={{ height: w * 0.026, margin: `0 ${-w * 0.06}px`, borderRadius: `4px 4px ${w * 0.03}px ${w * 0.03}px`, background: "linear-gradient(180deg,#D9D7DA,#8F8C92)" }}><div style={{ width: w * 0.16, height: w * 0.01, margin: "0 auto", background: "#77747A", borderRadius: "0 0 12px 12px" }} /></div>
    </div>
  );
};
const Phone: React.FC<{ on: number; look: string; colors: string[]; w: number }> = ({ on, look, colors, w }) => (
  <div style={{ width: w, background: "#17151A", borderRadius: w * 0.17, padding: w * 0.032, boxSizing: "border-box", boxShadow: `inset 0 0 0 3px #5B585F, ${shadow}` }}>
    <div style={{ position: "relative", aspectRatio: "1290 / 2796", borderRadius: w * 0.14, overflow: "hidden", background: "#8E979B" }}>
      <div style={{ position: "absolute", inset: 0, clipPath: `inset(${(1 - on) * 100}% 0 0 0)` }}><Drawn make={wall(look, colors, 645, 1398)} /></div>
      <div style={{ position: "absolute", left: "34%", right: "34%", top: "2.4%", height: "3.4%", borderRadius: 99, background: "#0B0A0C" }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: "11%", textAlign: "center", fontFamily: LIGHT, fontWeight: 600, fontSize: w * 0.25, letterSpacing: "-0.04em", color: "#FFFFFF", textShadow: "0 3px 18px rgba(0,0,0,.35)" }}>9:41</div>
    </div>
  </div>
);
const Desk: React.FC<{ f: number }> = ({ f }) => {
  const t = f - DESK;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={DESK + 4} a="Your scene," b="on every screen." />
      <Stand f={f} at={DESK - 4} x={210} y={240} w={1130} h={700} turn={5 - t / 18}><Laptop w={1130} on={io(t, 28, 48)} look="glass:12" colors={colorsOf(LUMEO)} /></Stand>
      <Stand f={f} at={DESK + 2} x={1400} y={238} w={330} h={720} turn={-7 + t / 18}><Phone w={330} on={io(t, 40, 60)} look="glass:12" colors={colorsOf(LUMEO)} /></Stand>
      <div style={up(f, DESK + 50, 30)}><Chip style={{ left: 590, top: 962 }}>3840 x 2160</Chip></div><div style={up(f, DESK + 60, 30)}><Chip style={{ left: 1430, top: 962 }}>1290 x 2796</Chip></div>
    </AbsoluteFill>
  );
};
const TEAMS: [string, string][] = [["midnight", "silk:83"], ["neon", "glass:49"], ["ocean", "orbit:40"], ["candy", "twist:71"], ["sunset", "silk:22"]];
const Team: React.FC<{ f: number }> = ({ f }) => {
  const t = f - TEAM;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={TEAM + 2} a="Every kit" b="draws its own." />
      {TEAMS.map(([id, look], i) => <Stand key={id} f={f} at={TEAM - 6 + i * 5} x={130 + i * 340} y={222 + Math.abs(i - 2) * 26} w={300} h={660} turn={(i - 2) * -7 + Math.sin(t / 30) * 4}><Phone w={300} on={1} look={look} colors={colorsOf(starter(id))} /></Stand>)}
      {TEAMS.map(([id], i) => <div key={id} style={up(f, TEAM + 16 + i * 5, 30)}><Chip style={{ left: 280 + i * 340, top: 950, transform: "translateX(-50%)", fontFamily: LIGHT, fontWeight: 600, letterSpacing: "-0.02em" }}>{starter(id).name}</Chip></div>)}
    </AbsoluteFill>
  );
};
const Walls = film(ROOM + 54, [DESK, TEAM, ROOM], [["scan", DESK + 28, 0.3], ["click", DESK + 48, 0.45], ["click", DESK + 60, 0.45], ...[0, 1, 2, 3, 4].map((i): Cue => ["flip", TEAM + i * 5, 0.35])],
  OpenWalls, ({ f }) => (f < TEAM ? <Desk f={f} /> : f < ROOM ? <Team f={f} /> : <Said f={f - ROOM} src="shader:glass:12" a="Open your laptop." b="It's your brand." />));

/* ---------- 3. numbers beside the scene ---------- */

const TYPED = 62, STANDS = TYPED + 78, MORE = STANDS + 104, CUT = 40, pnl = manualWords(PNL_EXAMPLE);
const TILES = [{ label: "Releases", value: "12" }, { label: "Partners", value: "3" }, { label: "New chains", value: "1" }, { label: "Community calls", value: "4" }];
const Typed: React.FC<{ f: number }> = ({ f }) => {
  const t = f - TYPED;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={TYPED + 4} a="Type" b="the numbers." />
      <Stand f={f} at={TYPED - 2} x={360} y={250} w={1200} h={650} turn={-4 + t / 16}>
        <Pane size={50}>{TILES.map((x, i) => { const at = t - 16 - i * 12, now = at >= 0 && at < 12; return <div key={x.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 132, padding: "0 30px", margin: "0 -20px", borderRadius: 22, boxShadow: now ? `inset 0 0 0 4px ${C.ember}` : "none" }}><span style={{ fontFamily: LIGHT, color: "#B9B2A9" }}>{x.label}</span><span style={{ fontSize: 70 }}>{x.value.slice(0, Math.max(0, Math.floor(at / 4)))}{now && <Caret f={f} />}</span></div>; })}</Pane>
      </Stand>
    </AbsoluteFill>
  );
};
const Beside: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill><Grid />
    <Head f={f} at={STANDS + 4} a="Same numbers," b="your scene." />
    <Stand f={f} at={STANDS - 8} x={300} y={222} w={1320} h={742} turn={-5 + (f - STANDS) / 15}><Drawn make={card(starter("sunset"), recapSpec({ project: "Sunset", title: "Week 50", tiles: TILES }), "silk:56")} t={Math.max(0, (f - STANDS + 2) / 30)} style={{ borderRadius: 30, boxShadow: shadow }} /></Stand>
  </AbsoluteFill>
);
const MORES: [Kit, () => CardSpec | { error: string }, string][] = [[starter("neon"), () => ("error" in pnl ? pnl : pnlSpec(pnl)), "glass:49"], [starter("ocean"), () => milestoneSpec({ project: "Ocean", label: "holders", now: "10,000", before: "8,460" }), "orbit:40"], [starter("midnight"), () => recapSpec({ project: "Midnight", title: "November recap", tiles: TILES }), "twist:30"]];
const More: React.FC<{ f: number }> = ({ f }) => {
  const i = Math.min(2, Math.floor((f - MORE) / CUT)), [kit, spec, look] = MORES[i], t = f - MORE - i * CUT;
  return <AbsoluteFill style={{ overflow: "hidden" }}><Drawn key={i} make={card(kit, spec(), look)} t={0.35 + t / 24} style={{ transform: `scale(${1.06 - 0.05 * io(t, 0, CUT)})` }} /></AbsoluteFill>;
};
const NUM_SAID = MORE + CUT * 3;
const Numbers = film(NUM_SAID + 54, [TYPED, STANDS, MORE, NUM_SAID], [...[0, 1, 2, 3].map((i): Cue => ["key", TYPED + 18 + i * 12, 0.4]), ["boom", STANDS, 0.45], ["flip", MORE + CUT, 0.45], ["flip", MORE + CUT * 2, 0.45]],
  OpenNumbers, ({ f }) => (f < STANDS ? <Typed f={f} /> : f < MORE ? <Beside f={f} /> : f < NUM_SAID ? <More f={f} /> : <Said f={f - NUM_SAID} src="shader:silk:56" a="Great numbers." b="Now they look it." />));

/* ---------- 4. the logo intro ---------- */

const FLAT = 62, PLAY = FLAT + 60, SIZES = PLAY + 96, INTRO_SAID = SIZES + 106;
const Flat: React.FC<{ f: number }> = ({ f }) => {
  const t = f - FLAT, go = 1 - io(t, 10, 34), press = t > 36 && t < 42;
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={FLAT + 4} a="One flat" b="logo file." />
      <Stand f={f} at={FLAT - 4} x={660} y={220} w={600} h={600} turn={-5 + t / 12}><div style={{ position: "absolute", inset: 0, borderRadius: 60, background: colorsOf(CLUB)[0], boxShadow: shadow }}><Img src={CLUB.logo.src} style={{ position: "absolute", left: "18%", top: "18%", width: "64%" }} /></div></Stand>
      <div style={up(f, FLAT + 14, 40)}><span style={{ position: "absolute", left: 960, top: 884, transform: `translateX(-50%) scale(${press ? 0.93 : 1})`, fontFamily: LIGHT, fontWeight: 600, fontSize: 46, letterSpacing: "-0.02em", color: C.cream, background: INK, borderRadius: 999, padding: "28px 54px", whiteSpace: "nowrap" }}>Make the intro</span></div>
      <Pointer x={1090 + go * 420} y={930 + go * 160} press={press} />
    </AbsoluteFill>
  );
};
const CLIPS: [Kit, CastSurface["look"], string, FormatId, number, number, number, number, number, number][] = [[starter("neon"), "holo", "glass:49", "story", 130, 230, 420, 746, 1080, 1920], [LUMEO, "satin", "twist:30", "square", 610, 293, 620, 620, 1080, 1080], [starter("sunset"), "liquid", "silk:22", "story", 1290, 230, 420, 746, 1080, 1920]];
const Sizes: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill><Grid />
    <Head f={f} at={SIZES + 2} a="Any size." b="Any brand." />
    {CLIPS.map(([kit, surface, look, , x, y, w, h, pw, ph], i) => <Stand key={i} f={f} at={SIZES - 6 + i * 4} x={x + 40} y={y} w={w} h={h} turn={(1 - i) * 7}><Drawn make={intro(kit, surface, look, pw, ph, 1300)} t={Math.max(0, Math.min(2.99, (f - SIZES - i * 4) / 30))} style={{ borderRadius: 34, boxShadow: shadow }} /></Stand>)}
  </AbsoluteFill>
);
const Intro = film(INTRO_SAID + 54, [FLAT, SIZES, INTRO_SAID], [["click", FLAT + 37, 0.6], ["boom", PLAY, 0.55], ["whoosh", PLAY - 4, 0.35], ["tick", PLAY + 34, 0.4], ...[0, 1, 2].map((i): Cue => ["flip", SIZES + i * 4, 0.35])],
  OpenIntro, ({ f }) => (f < PLAY ? <Flat f={f} /> : f < SIZES ? <AbsoluteFill><Drawn make={intro(CLUB, "chrome", OWN, 1920, 1080, 2000)} t={Math.min(2.99, (f - PLAY) / 30)} /></AbsoluteFill> : f < INTRO_SAID ? <Sizes f={f} /> : <Said f={f - INTRO_SAID} src={`shader:${OWN}`} a="Put it first." b="On any video." />));

export const FILMS = { Wear, Walls, Numbers, Intro };
