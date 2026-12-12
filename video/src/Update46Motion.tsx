import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { FORMATS } from "../../src/lib/formats.ts";
import { planLayouts } from "../../src/lib/layout.ts";
import { parseAnnouncement } from "../../src/lib/parse.ts";
import { C, DISPLAY, MONO, TEXT, Wordmark, io } from "./Ad";
import { Burst3D, CA } from "./Demo";
import { CELL, Env, GLYPHS, HUES, Pill, SUNSET, bez, ease, hash, sx, sy, typed, useBox, type V3 } from "./Motion3D";
import { Post, groupsOf, only, starter } from "./RecapMotion";

// The dark kit lives in Motion3D now; re-exported so Update40Motion's imports from this file keep working unchanged.
export { Card, GLASS, Grid, Label, Pill, Stage, Stream, Subtitle, Tick, ease, sx, sy, typed, useBox, type V3 } from "./Motion3D";

/**
 * Update 46, Lumeo inside AI assistants, as a light 3D motion explainer (the owner's reference, 2026-12-12: depth and a
 * pixel wipe between scenes, on a white ground at the owner's request). A faint pixel grid on warm paper behind three.js
 * objects: a porcelain speech bubble for the assistant, Lumeo's chrome burst with the kit's colors in orbit, light
 * particles carrying the sentence over and tiles carrying images back, three glossy tool keys, the engine's post
 * splitting into its layers in CSS 3D, and a ring of six tiles turning green. Cards tilt in perspective; one subtitle per
 * scene resolves out of noise. Between scenes, sunset squares grow from the top left until they cover the frame, then
 * shrink away the same way. Silent, 16:9, 34 s. The post is drawn by the site's layout engine with the request the live
 * endpoint answered (midnight kit, square). No assistant brand or chat is drawn. The CA shows only on the end card.
 * Render: npx remotion render src/index-46.tsx Update46Motion ../brand/video/lumeo-update-46-motion.mp4 --codec h264 --crf 18 --gl=angle --config=remotion.site.config.js
 */

const W = 1920, H = 1080;
const PAPER = "#F7F4EF", INK = "#141211", MUTED = "#7A746C", FIELD = "#F1EDE6", HAIR = "rgba(20,18,17,.1)";

/* ---------- the real post ---------- */
const KIT = starter("midnight");
const SENTENCE = "Orbit 2.0 is live: sync is 40% faster";
const SQUARE = FORMATS.find((f) => f.id === "square")!;
const LAYOUT = (() => { const ls = planLayouts(KIT, SQUARE, parseAnnouncement(SENTENCE), 3); return ls.find((l) => l.id === "square-stack-3" && l.pass) ?? ls.find((l) => l.pass)!; })();
const CHECKS = LAYOUT.checks.map((c) => c.name);
const GROUPS = groupsOf(LAYOUT).map((g) => ({ ...g, name: g.name === "Figure and words" ? "Words" : g.name }));

/* ---------- background: a faint pixel grid on paper, a few cells glowing ---------- */
const COLS = W / CELL, ROWS = Math.ceil(H / CELL);
export const PaperGrid: React.FC = () => {
  const f = useCurrentFrame();
  const cells: React.ReactNode[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const k = r * COLS + c, h = hash(k);
    const lit = h > 0.93 ? Math.max(0, Math.sin(f / 26 + h * 40)) : 0;
    cells.push(<rect key={k} x={c * CELL + 2} y={r * CELL + 2} width={CELL - 4} height={CELL - 4} rx={3} fill={lit > 0 ? HUES[k % HUES.length] : INK} opacity={lit > 0 ? 0.06 + lit * 0.16 : 0.03} />);
  }
  return (
    <AbsoluteFill style={{ background: PAPER }}>
      <svg width={W} height={H}>{cells}</svg>
      <AbsoluteFill style={{ background: "radial-gradient(75% 75% at 50% 45%, transparent 45%, rgba(236,230,221,.9) 100%)" }} />
    </AbsoluteFill>
  );
};

/* ---------- the pixel wipe between scenes ---------- */
const CUTS = [330, 510, 730, 880];
/** Sunset squares grow from the top left until the frame is covered, then shrink away in the same direction. */
export const Wipe: React.FC<{ cuts?: number[] }> = ({ cuts = CUTS }) => {
  const f = useCurrentFrame();
  const T = cuts.find((t) => f >= t - 18 && f <= t + 20);
  if (T === undefined) return null;
  const cover = io(f, T - 18, T - 2), reveal = io(f, T + 2, T + 20);
  const cells: React.ReactNode[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const d = (c / COLS + r / ROWS) / 2 + (hash(r * COLS + c, 7) - 0.5) * 0.08;
    const s = Math.min(1, Math.max(0, (cover - d * 0.6) / 0.4)) * (1 - Math.min(1, Math.max(0, (reveal - d * 0.6) / 0.4)));
    if (s <= 0.02) continue;
    const z = (CELL + 1) * s;
    cells.push(<rect key={r * COLS + c} x={c * CELL + (CELL - z) / 2} y={r * CELL + (CELL - z) / 2} width={z} height={z} rx={s > 0.95 ? 0 : 4} fill="url(#wipe)" />);
  }
  return (
    <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <linearGradient id="wipe" gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={W} y2={H}>
          <stop offset="0" stopColor="#FFD9A0" /><stop offset="0.3" stopColor={C.amber} /><stop offset="0.55" stopColor={C.ember} /><stop offset="0.8" stopColor={C.rose} /><stop offset="1" stopColor={C.violet} />
        </linearGradient>
      </defs>
      {cells}
    </svg>
  );
};

/* ---------- three.js ---------- */
export const LightStage: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ThreeCanvas width={W} height={H} camera={{ fov: 30, position: [0, 0, 16], near: 0.1, far: 100 }} gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
    <Env />
    <ambientLight intensity={0.5} />
    <directionalLight position={[4, 6, 8]} intensity={1.6} color="#FFF1E6" />
    <pointLight position={[-7, 3, 5]} intensity={70} distance={40} color={C.ember} />
    <pointLight position={[7, -3, 4]} intensity={60} distance={40} color={C.rose} />
    <pointLight position={[0, 5, -6]} intensity={60} distance={40} color={C.violet} />
    {children}
  </ThreeCanvas>
);

export const PORCELAIN = { color: "#EFEAE3", metalness: 0.05, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 } as const;

/** The assistant: a porcelain speech bubble with three typing lights. */
const Bubble: React.FC<{ f: number; pos: V3; s: number; turn: number }> = ({ f, pos, s, turn }) => {
  const body = useBox(3.0, 2.0, 0.55, 0.32), tail = useBox(0.7, 0.7, 0.45, 0.12);
  return (
    <group position={pos} rotation={[0.1 + Math.sin(f / 70) * 0.04, turn, 0]} scale={s}>
      <mesh geometry={body}><meshPhysicalMaterial {...PORCELAIN} /></mesh>
      <mesh geometry={tail} position={[-0.8, -0.98, -0.04]} rotation={[0, 0, Math.PI / 4]}><meshPhysicalMaterial {...PORCELAIN} /></mesh>
      {[C.amber, C.ember, C.rose].map((c, i) => (
        <mesh key={c} position={[-0.6 + i * 0.6, Math.max(0, Math.sin(f / 6 - i * 0.9)) * 0.14, 0.32]}>
          <sphereGeometry args={[0.17, 32, 32]} />
          <meshStandardMaterial color={c} emissive={c} emissiveIntensity={0.5 + 0.6 * Math.max(0, Math.sin(f / 6 - i * 0.9))} />
        </mesh>
      ))}
    </group>
  );
};

/** Lumeo: the chrome burst, with the kit's colors orbiting it. */
const Lumeo: React.FC<{ f: number; pos: V3; s: number; orbit?: number; spin?: number }> = ({ f, pos, s, orbit = 0, spin = 0 }) => {
  const tile = useBox(0.46, 0.46, 0.46, 0.09);
  const n = KIT.colors.length;
  return (
    <group position={pos} scale={s}>
      <group rotation={[0, 0, spin]} scale={0.42}><Burst3D frame={f} /></group>
      {orbit > 0 ? KIT.colors.map((c, i) => {
        const a = f / 45 + (i * Math.PI * 2) / n;
        return (
          <mesh key={i} geometry={tile} position={[Math.cos(a) * 2.3, Math.sin(a) * 0.6, Math.sin(a) * 1.4]} rotation={[f / 40, f / 30 + i, 0]} scale={orbit}>
            <meshPhysicalMaterial color={c.value} metalness={0.2} roughness={0.3} clearcoat={1} />
          </mesh>
        );
      }) : null}
    </group>
  );
};

/** Lights travelling along an arc: the sentence on its way, or images coming back. */
export const LightStream: React.FC<{ f: number; a: V3; c: V3; b: V3; p: number; color: string; flat?: boolean }> = ({ f, a, c, b, p, color, flat }) => {
  const chip = useBox(0.5, 0.5, 0.08, 0.06);
  const N = flat ? 4 : 9;
  return (
    <>
      {Array.from({ length: N }, (_, k) => {
        const t = (f * 0.014 + k / N) % 1;
        const pos = bez(a, c, b, t);
        const s = Math.min(1, t * 6, (1 - t) * 6) * p;
        return flat ? (
          <mesh key={k} geometry={chip} position={pos} rotation={[0.3, f / 25 + k, 0.2]} scale={s}>
            <meshPhysicalMaterial color={color} clearcoat={1} roughness={0.3} />
          </mesh>
        ) : (
          <mesh key={k} position={pos} scale={s}>
            <sphereGeometry args={[0.09, 16, 16]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.8} />
          </mesh>
        );
      })}
    </>
  );
};

/** A glossy key: one of the three tools. */
const Key: React.FC<{ pos: V3; s: number; lit: number; f: number; i: number }> = ({ pos, s, lit, f, i }) => {
  const geo = useBox(2.0, 0.85, 0.45, 0.2);
  return (
    <mesh geometry={geo} position={[pos[0], pos[1] + Math.sin(f / 30 + i) * 0.06, pos[2] + lit * 0.6]} rotation={[0.35, -0.25 + Math.sin(f / 60 + i) * 0.05, 0]} scale={s}>
      <meshPhysicalMaterial {...PORCELAIN} color={lit > 0.5 ? C.ember : PORCELAIN.color} emissive={C.ember} emissiveIntensity={lit * 0.25} />
    </mesh>
  );
};

/** The six checks as a slow ring of tiles; a tile turns green as its check passes. */
const Ring: React.FC<{ f: number; pos: V3; n: number; p: number }> = ({ f, pos, n, p }) => {
  const tile = useBox(0.72, 0.72, 0.72, 0.14);
  return (
    <group position={pos} rotation={[1.28, 0, 0]} scale={p}>
      <mesh><torusGeometry args={[2.7, 0.018, 12, 160]} /><meshStandardMaterial color={INK} /></mesh>
      <group rotation={[0, 0, f / 70]}>
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i * Math.PI) / 3, ok = i < n;
          return (
            <mesh key={i} geometry={tile} position={[Math.cos(a) * 2.7, Math.sin(a) * 2.7, 0]} rotation={[f / 50, f / 40 + i, 0]}>
              <meshPhysicalMaterial {...PORCELAIN} color={ok ? C.green : PORCELAIN.color} emissive={C.green} emissiveIntensity={ok ? 0.15 : 0} />
            </mesh>
          );
        })}
      </group>
    </group>
  );
};

/* ---------- HTML ---------- */
export const InkLabel: React.FC<{ x: number; y: number; text: string; o: number; color?: string }> = ({ x, y, text, o, color = MUTED }) => (
  <div style={{ position: "absolute", left: x - 300, top: y, width: 600, textAlign: "center", fontFamily: MONO, fontSize: 17, letterSpacing: "0.2em", color, opacity: o }}>{text}</div>
);
/** One subtitle line that resolves out of noise, left to right, then fades. */
export const InkSubtitle: React.FC<{ text: string; from: number; to: number }> = ({ text, from, to }) => {
  const f = useCurrentFrame();
  if (f < from || f > to) return null;
  const shown = [...text].map((ch, i) => {
    const at = from + 4 + i * 0.7;
    if (f >= at + 5 || ch === " ") return ch;
    if (f < at) return "";
    return GLYPHS[Math.floor(hash(i, Math.floor(f / 2)) * GLYPHS.length)];
  }).join("");
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 922, textAlign: "center", fontFamily: TEXT, fontWeight: 600, fontSize: 44, letterSpacing: "-0.01em", color: INK, opacity: io(f, to - 10, to, 1, 0), whiteSpace: "pre" }}>{shown}</div>
  );
};
/** A white card turned slightly in perspective, swaying. */
export const WhiteCard: React.FC<{ x: number; y: number; w: number; h: number; o: number; tilt: number; head: [string, string]; children: React.ReactNode }> = ({ x, y, w, h, o, tilt, head, children }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, opacity: o, transform: `perspective(2200px) rotateY(${tilt + Math.sin(f / 55) * 1.5}deg) rotateX(${2 + (1 - o) * 14}deg) translateY(${(1 - o) * 40}px)`, borderRadius: 18, background: "rgba(255,255,255,.94)", boxShadow: `0 0 0 1px ${HAIR}, 0 50px 110px -30px rgba(70,45,25,.3)`, padding: "26px 30px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 15, letterSpacing: "0.18em", color: MUTED }}><span>{head[0]}</span><span>{head[1]}</span></div>
      {children}
    </div>
  );
};
export const LightTick: React.FC<{ ok: boolean }> = ({ ok }) => (
  <span style={{ width: 26, height: 26, flexShrink: 0, borderRadius: 99, background: ok ? C.green : "rgba(20,18,17,.08)", display: "inline-flex", alignItems: "center", justifyContent: "center", boxShadow: ok ? "0 0 14px rgba(61,220,151,.45)" : "none" }}>
    {ok ? <svg width={15} height={15} viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" /></svg> : null}
  </span>
);

/* ---------- scenes (absolute frames); each cut happens under a full wipe ---------- */
const S = { flow: [0, 330], config: [330, 510], tools: [510, 730], checks: [730, 880], end: [880, 1020] } as const;
export const UPDATE_46_MOTION_FRAMES = S.end[1];

/** 1 and 2: the assistant, then Lumeo beside it, a sentence going over and images coming back. */
const FlowScene: React.FC = () => {
  const f = useCurrentFrame();
  const slide = ease((f - 130) / 40);
  const bx = -4 * slide, Y = 0.3;
  const up = io(f, 196, 226), back = io(f, 236, 266);
  return (
    <AbsoluteFill>
      <LightStage>
        <Bubble f={f} pos={[bx, Y, -6 * (1 - ease((f - 4) / 40))]} s={ease((f - 4) / 34)} turn={(1 - ease((f - 4) / 50)) * 1.2 + 0.28 * slide + Math.sin(f / 80) * 0.08} />
        {f > 140 ? <Lumeo f={f} pos={[4, Y, 0]} s={ease((f - 148) / 36)} orbit={ease((f - 176) / 24)} /> : null}
        <LightStream f={f} a={[-2.2, 0.9, 0]} c={[0, 3.2, 1]} b={[2.2, 0.9, 0]} p={up} color={C.ember} />
        <LightStream f={f + 30} a={[2.2, -0.4, 0]} c={[0, -2.6, 1]} b={[-2.2, -0.4, 0]} p={back} color={C.amber} flat />
      </LightStage>
      <InkLabel x={sx(bx)} y={sy(Y - 1.55)} text="YOUR AI ASSISTANT" o={io(f, 40, 60)} />
      <InkLabel x={sx(4)} y={sy(Y - 1.95)} text="LUMEO, WITH YOUR KIT" o={io(f, 180, 200)} />
      <InkLabel x={960} y={sy(2.45)} text="ONE SENTENCE" o={up} color={INK} />
      <InkLabel x={960} y={sy(-1.95)} text="IMAGE LINK + SIX CHECKS" o={back} color={INK} />
    </AbsoluteFill>
  );
};

/** 3: one URL in any MCP client. */
const ConfigScene: React.FC = () => {
  const f = useCurrentFrame() + S.config[0];
  const url = "https://lumeo.technology/api/mcp";
  const json = `{\n  "mcpServers": {\n    "lumeo": {\n      "type": "http",\n      "url": "${url}"\n    }\n  }\n}`;
  const saved = io(f, 470, 480), ring = io(f, 466, 488);
  return (
    <AbsoluteFill>
      <LightStage>
        <Lumeo f={f} pos={[4.3, 0.2, 0]} s={ease((f - 340) / 30)} orbit={0.4 + 0.6 * saved} spin={(-saved * (f - 470)) / 18} />
        {[0, 1].map((k) => (
          <mesh key={k} position={[4.3, 0.2, 0]} rotation={[1.2 - k * 0.5, k * 0.6, 0]} scale={ease((f - 470 - k * 6) / 20) * (1 + k * 0.15)}>
            <torusGeometry args={[2.1, 0.03, 12, 160]} />
            <meshStandardMaterial color={k ? C.rose : C.amber} emissive={k ? C.rose : C.amber} emissiveIntensity={0.6} />
          </mesh>
        ))}
      </LightStage>
      <WhiteCard x={210} y={140} w={820} h={665} o={io(f, 340, 360)} tilt={9} head={["ANY MCP CLIENT", "CONNECTOR"]}>
        <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 38, color: INK, marginTop: 18 }}>Add Lumeo</div>
        <div style={{ fontFamily: TEXT, fontSize: 20, color: MUTED, marginTop: 20 }}>Connector URL</div>
        <div style={{ marginTop: 10, padding: "14px 18px", borderRadius: 10, background: FIELD, boxShadow: `0 0 0 1.5px ${f > 350 && f < 404 ? C.ember : HAIR}`, fontFamily: MONO, fontSize: 24, color: INK, height: 60 }}>{typed(url, f, 356, 0.75)}{f > 350 && f < 404 && Math.floor(f / 8) % 2 ? "▍" : ""}</div>
        <div style={{ fontFamily: TEXT, fontSize: 20, color: MUTED, marginTop: 22 }}>or in mcp.json</div>
        <pre style={{ margin: "10px 0 0", padding: "14px 18px", borderRadius: 10, background: FIELD, boxShadow: `0 0 0 1px ${HAIR}`, fontFamily: MONO, fontSize: 18, lineHeight: 1.45, color: "#3A3531", height: 252 }}>{typed(json, f, 400, 4)}</pre>
        <div style={{ position: "relative", marginTop: 20, display: "inline-block", padding: "10px 22px", borderRadius: 10, background: INK, fontFamily: TEXT, fontWeight: 600, fontSize: 20, color: "#fff" }}>
          Save
          {ring > 0 && ring < 1 ? <span style={{ position: "absolute", left: "50%", top: "50%", width: 120, height: 120, marginLeft: -60, marginTop: -60, borderRadius: 99, border: "2px solid rgba(20,18,17,.45)", transform: `scale(${0.3 + ring})`, opacity: 1 - ring }} /> : null}
        </div>
      </WhiteCard>
      <InkLabel x={sx(4.3)} y={sy(0.2 - 2.2)} text="LUMEO" o={io(f, 370, 390)} />
      <div style={{ position: "absolute", left: sx(4.3) - 150, top: sy(0.2 + 2.75), width: 300, textAlign: "center" }}><Pill text="CONNECTED" o={saved} /></div>
    </AbsoluteFill>
  );
};

/** 4: three tools; make_post sends one sentence and the engine draws the post, layer on layer. */
const ToolsScene: React.FC = () => {
  const f = useCurrentFrame() + S.tools[0];
  const names = ["LIST_KITS", "MAKE_POST", "CHECK_POST"];
  const KX = [-6.0, -3.6, -1.2], KY = 2.4;
  const lit = io(f, 566, 580);
  // the post splits into its layers in depth, then lands flat again
  const PW = 500, PX = 990, PY = 260;
  const out = io(f, 628, 664) * (1 - io(f, 690, 716));
  const n = GROUPS.length;
  const lift = (k: number) => io(f, 630 + (n - k) * 6, 662 + (n - k) * 6) * (1 - io(f, 686 + k * 4, 712 + k * 4));
  const TILT = 52 * out, TURN = (-22 + Math.sin(f / 46) * 2) * out, GAP = 92, D = 2600;
  return (
    <AbsoluteFill>
      <LightStage>
        {names.map((nm, i) => <Key key={nm} pos={[KX[i], KY, 0]} s={ease((f - 516 - i * 8) / 26)} lit={i === 1 ? lit : 0} f={f} i={i} />)}
        <LightStream f={f} a={[-3.6, 1.75, 0.6]} c={[-1.6, -0.2, 1.5]} b={[0.3, 0.4, 0]} p={io(f, 592, 612)} color={C.ember} />
      </LightStage>
      {names.map((nm, i) => <InkLabel key={nm} x={sx(KX[i])} y={sy(KY - 0.75)} text={nm} o={io(f, 528 + i * 8, 548 + i * 8)} color={i === 1 && lit > 0 ? INK : MUTED} />)}
      <WhiteCard x={140} y={620} w={800} h={170} o={io(f, 572, 590)} tilt={8} head={["TOOLS/CALL", "MAKE_POST"]}>
        <div style={{ fontFamily: MONO, fontSize: 21, lineHeight: 1.6, color: "#C2410C", marginTop: 16, whiteSpace: "pre-wrap" }}>{typed(`text: "${SENTENCE}"\nkit: midnight   format: square`, f, 590, 2.4)}</div>
      </WhiteCard>
      <div style={{ position: "absolute", left: PX, top: PY, width: PW, height: PW, perspective: D, opacity: io(f, 604, 620) }}>
        <div style={{ position: "relative", width: PW, height: PW, transformStyle: "preserve-3d", transform: `translateY(${(1 - io(f, 604, 630)) * 40 + 90 * out}px) rotateX(${TILT}deg) rotateZ(${TURN}deg)` }}>
          {GROUPS.map((g, k) => {
            const z = k * GAP * lift(k), glass = k ? lift(k) : 0;
            return (
              <div key={g.name} style={{ position: "absolute", inset: 0, transform: `translateZ(${z}px)` }}>
                {/* a dark glass pane, so the light words of an upper layer still read while it floats */}
                <div style={{ position: "absolute", inset: 0, borderRadius: 18, background: `rgba(14,20,34,${0.55 * glass})`, boxShadow: `inset 0 0 0 1.5px rgba(255,255,255,${0.5 * glass}), 0 30px 60px -30px rgba(20,30,50,${0.5 * glass})` }} />
                <div style={{ position: "absolute", inset: 0 }}><Post kit={KIT} layout={LAYOUT} width={PW} css={only(g.li)} radius={18} shadow={k === 0 ? "0 50px 110px -30px rgba(30,40,70,.45), 0 0 0 1px rgba(20,18,17,.08)" : undefined} /></div>
              </div>
            );
          })}
        </div>
      </div>
      {GROUPS.map((g, k) => {
        // where the right edge of layer k lands on screen: rotateZ, then rotateX, then perspective
        const t = (TURN * Math.PI) / 180, b = (TILT * Math.PI) / 180, z = k * GAP * lift(k);
        const x1 = (PW / 2) * Math.cos(t) - (PW / 4) * Math.sin(t), y1 = (PW / 2) * Math.sin(t) + (PW / 4) * Math.cos(t);
        const y2 = y1 * Math.cos(b) - z * Math.sin(b), z2 = y1 * Math.sin(b) + z * Math.cos(b), sc = D / (D - z2);
        const o = io(f, 646 + k * 6, 662 + k * 6) * (1 - io(f, 684, 696));
        return (
          <div key={g.name} style={{ position: "absolute", left: PX + PW / 2 + x1 * sc + 14, top: PY + PW / 2 + (y2 + 90 * out) * sc, opacity: o, transform: "translateY(-50%)", display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ width: 54, height: 1.5, background: INK, opacity: 0.4 }} />
            <span style={{ fontFamily: MONO, fontSize: 17, letterSpacing: "0.16em", color: INK, whiteSpace: "nowrap" }}>{g.name.toUpperCase()}</span>
          </div>
        );
      })}
      <div style={{ position: "absolute", left: PX, top: PY - 64, width: PW, textAlign: "center" }}><Pill text="DRAWN BY THE ENGINE" o={io(f, 620, 636)} /></div>
    </AbsoluteFill>
  );
};

/** 5: the six checks and the image link that come back. */
const ChecksScene: React.FC = () => {
  const f = useCurrentFrame() + S.checks[0];
  const n = Math.min(6, Math.floor(io(f, 760, 820) * 6.999));
  const RX = -3.6, RY = -0.55;
  return (
    <AbsoluteFill>
      <LightStage>
        <Ring f={f} pos={[RX, RY, 0]} n={n} p={ease((f - 734) / 30)} />
      </LightStage>
      <div style={{ position: "absolute", left: sx(RX) - 300, top: sy(RY) - 340, width: 600, textAlign: "center", opacity: io(f, 746, 762) }}>
        <div style={{ fontFamily: MONO, fontSize: 16, letterSpacing: "0.2em", color: MUTED, marginBottom: 16 }}>BRAND CHECKS PASSED</div>
        <div style={{ fontFamily: MONO, fontSize: 120, lineHeight: 1, color: INK }}>{n} / 6</div>
      </div>
      <WhiteCard x={1010} y={220} w={760} h={480} o={io(f, 750, 768)} tilt={-10} head={["IMAGE LINK", "SVG"]}>
        <div style={{ display: "flex", gap: 24, marginTop: 24, alignItems: "flex-start" }}>
          <Post kit={KIT} layout={LAYOUT} width={210} radius={12} />
          <div style={{ fontFamily: MONO, fontSize: 17, lineHeight: 1.6, color: "#3A3531", wordBreak: "break-all" }}>{typed("lumeo.technology/api/v1/image?text=Orbit+2.0+is+live%3A+sync+is+40%25+faster&format=square&kit=midnight", f, 770, 3)}</div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px 20px", marginTop: 30 }}>
          {CHECKS.map((c, i) => (
            <div key={c} style={{ display: "flex", alignItems: "center", gap: 12, fontFamily: TEXT, fontSize: 23, color: i < n ? INK : "rgba(20,18,17,.3)" }}><LightTick ok={i < n} />{c}</div>
          ))}
        </div>
        <div style={{ fontFamily: TEXT, fontSize: 20, color: MUTED, marginTop: 28 }}>The words and the kit live for one request. Nothing is stored.</div>
      </WhiteCard>
    </AbsoluteFill>
  );
};

/** 6: the chrome mark, the URL and the CA. */
const EndScene: React.FC = () => {
  const f = useCurrentFrame() + S.end[0];
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <LightStage>
        <Lumeo f={f} pos={[0, 2.0, 0]} s={0.8 * ease((f - 884) / 40)} spin={(1 - ease((f - 884) / 50)) * -2.4} />
      </LightStage>
      <div style={{ position: "absolute", top: 480, opacity: io(f, 906, 924) }}><Wordmark size={104} style={{ color: INK }} /></div>
      <div style={{ position: "absolute", top: 640, display: "flex", flexDirection: "column", alignItems: "center", gap: 18, opacity: io(f, 924, 940) }}>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: "#fff", background: INK, padding: "12px 26px", borderRadius: 14 }}>lumeo.technology/docs</span>
        <span style={{ display: "flex", alignItems: "center", gap: 12, padding: "6px 18px 6px 6px", borderRadius: 999, background: "#fff", boxShadow: `0 0 0 1px ${HAIR}, 0 10px 30px -12px rgba(70,45,25,.25)` }}>
          <span style={{ padding: "5px 12px", borderRadius: 999, background: SUNSET, fontFamily: MONO, fontWeight: 500, fontSize: 17, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
          <span style={{ fontFamily: MONO, fontSize: 19, color: INK }}>{CA}</span>
        </span>
      </div>
    </AbsoluteFill>
  );
};

export const Update46Motion: React.FC = () => (
  <AbsoluteFill style={{ background: PAPER, fontFamily: DISPLAY }}>
    <PaperGrid />
    <Sequence durationInFrames={S.flow[1]}><FlowScene /></Sequence>
    <Sequence from={S.config[0]} durationInFrames={S.config[1] - S.config[0]}><ConfigScene /></Sequence>
    <Sequence from={S.tools[0]} durationInFrames={S.tools[1] - S.tools[0]}><ToolsScene /></Sequence>
    <Sequence from={S.checks[0]} durationInFrames={S.checks[1] - S.checks[0]}><ChecksScene /></Sequence>
    <Sequence from={S.end[0]}><EndScene /></Sequence>
    <InkSubtitle text="Your team already drafts posts with an AI assistant." from={16} to={128} />
    <InkSubtitle text="Now it can ask Lumeo for a post in your brand kit." from={140} to={330} />
    <InkSubtitle text="Add one URL to Claude, ChatGPT or any MCP client." from={344} to={510} />
    <InkSubtitle text="One sentence in. An on-brand post out." from={524} to={730} />
    <InkSubtitle text="Every image comes back with the six checks it passed." from={744} to={880} />
    <InkSubtitle text="Lumeo, inside your AI assistant." from={900} to={1020} />
    <Wipe />
  </AbsoluteFill>
);
