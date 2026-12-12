import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import { FORMATS } from "../../src/lib/formats.ts";
import { planLayouts } from "../../src/lib/layout.ts";
import { parseAnnouncement } from "../../src/lib/parse.ts";
import { Burst, C, DISPLAY, MONO, TEXT, Wordmark, io } from "./Ad";
import { CA } from "./Demo";
import { Post, starter } from "./RecapMotion";

/**
 * Update 46, Lumeo inside AI assistants, as dark motion graphics (the owner's reference, 2026-12-12): a pixel grid,
 * line-drawn isometric objects joined by dashed flows with mono labels, cards that fill in, and one subtitle line per
 * scene that resolves out of noise. Silent, 16:9, about 33 s. The post on screen is drawn by the site's layout engine
 * with the same request the live endpoint answered (midnight kit, square, "Orbit 2.0 is live: sync is 40% faster"), so
 * it is real Lumeo output. No assistant brand or chat is drawn. The CA shows only on the end card.
 * Render: npx remotion render src/index-46.tsx Update46Motion ../brand/video/lumeo-update-46-motion.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
 */

const W = 1920, H = 1080;
const CREAM = C.cream, MUTED = "#8F8A83", LINE = "rgba(244,241,234,.82)", CARD = "#121010";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const HUES = [C.amber, C.ember, C.rose, C.violet, "#5B8CFF"];
const hash = (a: number, b = 0) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

/* ---------- the real post ---------- */
const KIT = starter("midnight");
const SENTENCE = "Orbit 2.0 is live: sync is 40% faster";
const SQUARE = FORMATS.find((f) => f.id === "square")!;
const LAYOUT = (() => { const ls = planLayouts(KIT, SQUARE, parseAnnouncement(SENTENCE), 3); return ls.find((l) => l.id === "square-stack-3" && l.pass) ?? ls.find((l) => l.pass)!; })();
const CHECKS = LAYOUT.checks.map((c) => c.name);

/* ---------- background: a dark pixel grid with a few cells glowing ---------- */
const CELL = 48;
const Grid: React.FC = () => {
  const f = useCurrentFrame();
  const cols = Math.ceil(W / CELL), rows = Math.ceil(H / CELL);
  const cells: React.ReactNode[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const k = r * cols + c, h = hash(k);
    const lit = h > 0.93 ? Math.max(0, Math.sin(f / 26 + h * 40)) : 0;
    cells.push(<rect key={k} x={c * CELL + 2} y={r * CELL + 2} width={CELL - 4} height={CELL - 4} rx={3} fill={lit > 0 ? HUES[k % HUES.length] : "#FFFFFF"} opacity={lit > 0 ? 0.05 + lit * 0.13 : 0.022} />);
  }
  return (
    <AbsoluteFill style={{ background: "#0B0A0A" }}>
      <svg width={W} height={H}>{cells}</svg>
      <AbsoluteFill style={{ background: "radial-gradient(70% 70% at 50% 45%, transparent 40%, rgba(11,10,10,.85) 100%)" }} />
    </AbsoluteFill>
  );
};

/* ---------- isometric drawing ---------- */
type Pt = [number, number];
const iso = (ox: number, oy: number, S: number) => (x: number, y: number, z: number): Pt => [ox + (x - y) * S * 0.866, oy + (x + y) * S * 0.5 - z * S];
const pts = (p: Pt[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/** A line-drawn box. `deco` gets the three visible faces as (u, v) → point maps, to draw on them. */
const IsoBox: React.FC<{ ox: number; oy: number; S: number; w?: number; d?: number; h?: number; p: number; glow?: number; deco?: (top: (u: number, v: number) => Pt, right: (u: number, v: number) => Pt, left: (u: number, v: number) => Pt) => React.ReactNode }> = ({ ox, oy, S, w = 3, d = 3, h = 2, p, glow = 0, deco }) => {
  const P = iso(ox, oy, S);
  const top = (u: number, v: number) => P(u * w, v * d, h);
  const right = (u: number, v: number) => P(w, u * d, h * (1 - v));
  const left = (u: number, v: number) => P(u * w, d, h * (1 - v));
  const faces = [
    [top(0, 0), top(1, 0), top(1, 1), top(0, 1)],
    [right(0, 0), right(1, 0), right(1, 1), right(0, 1)],
    [left(0, 0), left(1, 0), left(1, 1), left(0, 1)],
  ];
  const stroke = glow > 0 ? C.ember : LINE;
  return (
    <g style={{ filter: glow > 0 ? `drop-shadow(0 0 ${18 * glow}px rgba(255,107,53,${0.55 * glow}))` : undefined }}>
      {faces.map((fp, i) => <polygon key={i} points={pts(fp)} fill={["#1A1716", "#100E0E", "#141211"][i]} fillOpacity={p} stroke={stroke} strokeWidth={1.6} strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />)}
      {p > 0.85 && deco ? <g opacity={io(p, 0.85, 1)}>{deco(top, right, left)}</g> : null}
    </g>
  );
};
const quad = (fn: (u: number, v: number) => Pt, u0: number, v0: number, u1: number, v1: number) => pts([fn(u0, v0), fn(u1, v0), fn(u1, v1), fn(u0, v1)]);

/** The assistant: text lines on one side, a typing bubble on the other. */
const assistantDeco = (f: number) => (top: (u: number, v: number) => Pt, right: (u: number, v: number) => Pt, left: (u: number, v: number) => Pt) => (
  <>
    {[0.22, 0.36, 0.5, 0.64].map((v, i) => <polyline key={i} points={pts([left(0.12, v), left(i === 3 ? 0.5 : 0.7, v)])} stroke={LINE} strokeWidth={1.4} opacity={0.6} />)}
    <polygon points={quad(right, 0.18, 0.28, 0.82, 0.72)} fill="none" stroke={LINE} strokeWidth={1.4} />
    {[0.36, 0.5, 0.64].map((u, i) => { const [x, y] = right(u, 0.5); return <circle key={i} cx={x} cy={y} r={4.5} fill={HUES[i + 1]} opacity={0.35 + 0.65 * Math.max(0, Math.sin(f / 5 - i))} />; })}
    <polygon points={quad(top, 0.3, 0.3, 0.7, 0.7)} fill="none" stroke={LINE} strokeWidth={1.2} opacity={0.4} />
  </>
);

/** Lumeo: the twelve rays on top, the kit's colors on the side. */
const lumeoDeco = (top: (u: number, v: number) => Pt, right: (u: number, v: number) => Pt, left: (u: number, v: number) => Pt) => (
  <>
    {Array.from({ length: 12 }, (_, k) => {
      const a = (k * Math.PI) / 6;
      const [x0, y0] = top(0.5 + 0.11 * Math.cos(a), 0.5 + 0.11 * Math.sin(a)), [x1, y1] = top(0.5 + 0.27 * Math.cos(a), 0.5 + 0.27 * Math.sin(a));
      return <line key={k} x1={x0} y1={y0} x2={x1} y2={y1} stroke={HUES[Math.floor(k / 3)]} strokeWidth={5} strokeLinecap="round" />;
    })}
    {KIT.colors.map((c, i) => <polygon key={i} points={quad(right, 0.12 + i * 0.2, 0.62, 0.26 + i * 0.2, 0.78)} fill={c.value} stroke={LINE} strokeWidth={1} />)}
    {[0.25, 0.4].map((v, i) => <polyline key={i} points={pts([right(0.12, v), right(i ? 0.55 : 0.85, v)])} stroke={LINE} strokeWidth={1.4} opacity={0.55} />)}
    {[0.25, 0.4, 0.55].map((v, i) => <polyline key={i} points={pts([left(0.12, v), left(0.6, v)])} stroke={LINE} strokeWidth={1.4} opacity={0.5} />)}
  </>
);

/* ---------- text ---------- */
const Label: React.FC<{ x: number; y: number; text: string; o: number; color?: string }> = ({ x, y, text, o, color = MUTED }) => (
  <div style={{ position: "absolute", left: x - 300, top: y, width: 600, textAlign: "center", fontFamily: MONO, fontSize: 17, letterSpacing: "0.2em", color, opacity: o }}>{text}</div>
);
const GLYPHS = "▖▗▘▝▚▞█▓▒░";
/** One subtitle line that resolves out of noise, left to right, then fades. */
const Subtitle: React.FC<{ text: string; from: number; to: number }> = ({ text, from, to }) => {
  const f = useCurrentFrame();
  if (f < from || f > to) return null;
  const shown = [...text].map((ch, i) => {
    const at = from + 4 + i * 0.7;
    if (f >= at + 5 || ch === " ") return ch;
    if (f < at) return "";
    return GLYPHS[Math.floor(hash(i, Math.floor(f / 2)) * GLYPHS.length)];
  }).join("");
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 922, textAlign: "center", fontFamily: TEXT, fontWeight: 600, fontSize: 44, letterSpacing: "-0.01em", color: CREAM, opacity: io(f, to - 10, to, 1, 0), whiteSpace: "pre" }}>{shown}</div>
  );
};
const Pill: React.FC<{ text: string; o?: number; style?: React.CSSProperties }> = ({ text, o = 1, style }) => (
  <span style={{ display: "inline-block", padding: "6px 14px", borderRadius: 999, background: SUNSET, fontFamily: MONO, fontSize: 15, fontWeight: 500, letterSpacing: "0.16em", color: "#fff", opacity: o, ...style }}>{text}</span>
);
const Card: React.FC<{ x: number; y: number; w: number; h: number; o: number; head: [string, string]; children: React.ReactNode }> = ({ x, y, w, h, o, head, children }) => (
  <div style={{ position: "absolute", left: x, top: y + (1 - o) * 30, width: w, height: h, opacity: o, borderRadius: 18, background: "rgba(20,18,17,.92)", boxShadow: "0 0 0 1px rgba(244,241,234,.12), 0 40px 90px rgba(0,0,0,.55)", padding: "26px 30px" }}>
    <div style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 15, letterSpacing: "0.18em", color: MUTED }}><span>{head[0]}</span><span>{head[1]}</span></div>
    {children}
  </div>
);
const typed = (s: string, f: number, at: number, cps = 1.4) => s.slice(0, Math.max(0, Math.floor((f - at) * cps)));

/* ---------- a dashed flow with a moving packet and a label ---------- */
const Flow: React.FC<{ d: string; p: number; t: number; color?: string }> = ({ d, p, t, color = C.ember }) => (
  <>
    <path d={d} fill="none" stroke="rgba(244,241,234,.55)" strokeWidth={1.6} strokeDasharray="7 9" pathLength={1000} strokeDashoffset={-t * 2} opacity={p} style={{ clipPath: `inset(0 ${(1 - p) * 100}% 0 0)` }} />
    {p >= 1 ? <circle r={6} fill={color} style={{ offsetPath: `path("${d}")`, offsetDistance: `${(t * 1.4) % 100}%`, filter: `drop-shadow(0 0 8px ${color})` } as React.CSSProperties} /> : null}
  </>
);

/* ---------- scenes (absolute frames) ---------- */
const S = { flow: [0, 330], config: [330, 510], tools: [510, 700], checks: [700, 850], end: [850, 990] } as const;
export const UPDATE_46_MOTION_FRAMES = S.end[1];
const fade = (f: number, [a, b]: readonly [number, number]) => io(f, a, a + 12) * io(f, b - 12, b, 1, 0);

/** 1 and 2: the assistant, then Lumeo beside it, a sentence going over and an image coming back. */
const FlowScene: React.FC = () => {
  const f = useCurrentFrame();
  const ax = 960 - io(f, 130, 166) * 400;
  const lx = 1360;
  return (
    <AbsoluteFill style={{ opacity: io(f, S.flow[1] - 12, S.flow[1], 1, 0) }}>
      <svg width={W} height={H} style={{ position: "absolute" }}>
        <IsoBox ox={ax} oy={400} S={70} p={io(f, 6, 50)} deco={assistantDeco(f)} />
        {f > 140 ? <IsoBox ox={lx} oy={400} S={70} p={io(f, 150, 194)} glow={io(f, 250, 270) * (0.6 + 0.4 * Math.sin(f / 8))} deco={lumeoDeco} /> : null}
        <Flow d={`M ${ax + 200} 430 C ${ax + 360} 330, ${lx - 360} 330, ${lx - 200} 430`} p={io(f, 196, 226)} t={f} />
        <Flow d={`M ${lx - 200} 560 C ${lx - 360} 660, ${ax + 360} 660, ${ax + 200} 560`} p={io(f, 236, 266)} t={f + 40} color={C.amber} />
      </svg>
      <Label x={ax} y={640} text="YOUR AI ASSISTANT" o={io(f, 40, 60)} />
      <Label x={lx} y={640} text="LUMEO, WITH YOUR KIT" o={io(f, 180, 200)} />
      <Label x={(ax + lx) / 2} y={316} text="ONE SENTENCE" o={io(f, 216, 236)} color={CREAM} />
      <Label x={(ax + lx) / 2} y={668} text="IMAGE LINK + SIX CHECKS" o={io(f, 256, 276)} color={CREAM} />
    </AbsoluteFill>
  );
};

/** 3: one URL in any MCP client. */
const ConfigScene: React.FC = () => {
  const f = useCurrentFrame() + S.config[0];
  const url = "https://lumeo.technology/api/mcp";
  const json = `{\n  "mcpServers": {\n    "lumeo": {\n      "type": "http",\n      "url": "${url}"\n    }\n  }\n}`;
  const saved = io(f, 470, 480);
  const ring = io(f, 466, 488);
  return (
    <AbsoluteFill style={{ opacity: fade(f, S.config) }}>
      <Card x={230} y={140} w={820} h={665} o={io(f, 336, 356)} head={["ANY MCP CLIENT", "CONNECTOR"]}>
        <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 38, color: CREAM, marginTop: 18 }}>Add Lumeo</div>
        <div style={{ fontFamily: TEXT, fontSize: 20, color: MUTED, marginTop: 20 }}>Connector URL</div>
        <div style={{ marginTop: 10, padding: "14px 18px", borderRadius: 10, background: "#0B0A0A", boxShadow: `0 0 0 1.5px ${f > 350 && f < 404 ? C.amber : "rgba(244,241,234,.14)"}`, fontFamily: MONO, fontSize: 24, color: CREAM, height: 60 }}>{typed(url, f, 356, 0.75)}{f > 350 && f < 404 && Math.floor(f / 8) % 2 ? "▍" : ""}</div>
        <div style={{ fontFamily: TEXT, fontSize: 20, color: MUTED, marginTop: 22 }}>or in mcp.json</div>
        <pre style={{ margin: "10px 0 0", padding: "14px 18px", borderRadius: 10, background: "#0B0A0A", boxShadow: "0 0 0 1px rgba(244,241,234,.1)", fontFamily: MONO, fontSize: 18, lineHeight: 1.45, color: "#D9D4CB", height: 252 }}>{typed(json, f, 400, 4)}</pre>
        <div style={{ position: "relative", marginTop: 20, display: "inline-block", padding: "10px 22px", borderRadius: 10, background: CREAM, fontFamily: TEXT, fontWeight: 600, fontSize: 20, color: "#0B0A0A" }}>
          Save
          {ring > 0 && ring < 1 ? <span style={{ position: "absolute", left: "50%", top: "50%", width: 120, height: 120, marginLeft: -60, marginTop: -60, borderRadius: 99, border: "2px solid rgba(244,241,234,.6)", transform: `scale(${0.3 + ring})`, opacity: 1 - ring }} /> : null}
        </div>
      </Card>
      <svg width={W} height={H} style={{ position: "absolute" }}>
        <IsoBox ox={1450} oy={330} S={64} p={io(f, 344, 380)} glow={saved} deco={lumeoDeco} />
      </svg>
      <Label x={1450} y={560} text="LUMEO" o={io(f, 370, 390)} />
      <div style={{ position: "absolute", left: 1450 - 150, top: 150, width: 300, textAlign: "center" }}><Pill text="CONNECTED" o={saved} /></div>
    </AbsoluteFill>
  );
};

/** 4: three tools; make_post sends one sentence and the engine draws the post. */
const ToolsScene: React.FC = () => {
  const f = useCurrentFrame() + S.tools[0];
  const names = ["LIST_KITS", "MAKE_POST", "CHECK_POST"];
  const lit = io(f, 560, 576);
  // The post builds in the engine's own order: background, then each layer.
  const reveal = io(f, 600, 650);
  const css = (cls: string) => `.${cls} svg > g[data-li]{opacity:${reveal < 0.2 ? 0 : 1};transition:none} .${cls} svg > g[data-li]:nth-of-type(n+3){opacity:${reveal < 0.55 ? 0 : 1}} .${cls} svg > g[data-li]:nth-of-type(n+4){opacity:${reveal < 0.85 ? 0 : 1}}`;
  return (
    <AbsoluteFill style={{ opacity: fade(f, S.tools) }}>
      <svg width={W} height={H} style={{ position: "absolute" }}>
        {names.map((n, i) => <IsoBox key={n} ox={330 + i * 230} oy={250} S={46} w={2} d={2} h={1.6} p={io(f, 516 + i * 10, 548 + i * 10)} glow={i === 1 ? lit : 0} />)}
        <Flow d="M 560 440 C 700 560, 980 560, 1180 470" p={io(f, 576, 600)} t={f} />
      </svg>
      {names.map((n, i) => <Label key={n} x={330 + i * 230} y={420} text={n} o={io(f, 530 + i * 10, 550 + i * 10)} color={i === 1 && lit > 0 ? CREAM : MUTED} />)}
      <Card x={150} y={560} w={820} h={190} o={io(f, 566, 586)} head={["TOOLS/CALL", "MAKE_POST"]}>
        <div style={{ fontFamily: MONO, fontSize: 21, lineHeight: 1.6, color: "#FFB627", marginTop: 16, whiteSpace: "pre-wrap" }}>{typed(`text: "${SENTENCE}"\nkit: midnight   format: square`, f, 586, 2.4)}</div>
      </Card>
      <div style={{ position: "absolute", left: 1200, top: 210, opacity: io(f, 596, 612), transform: `translateY(${(1 - io(f, 596, 630)) * 30}px)` }}>
        <Post kit={KIT} layout={LAYOUT} width={520} radius={18} shadow="0 50px 120px rgba(0,0,0,.6), 0 0 0 1px rgba(244,241,234,.12)" css={css} />
      </div>
      <div style={{ position: "absolute", left: 1200, top: 150, width: 520, textAlign: "center" }}><Pill text="DRAWN BY THE ENGINE" o={io(f, 640, 656)} /></div>
    </AbsoluteFill>
  );
};

/** 5: the six checks and the image link that come back. */
const ChecksScene: React.FC = () => {
  const f = useCurrentFrame() + S.checks[0];
  const n = Math.min(6, Math.floor(io(f, 716, 776) * 6.999));
  return (
    <AbsoluteFill style={{ opacity: fade(f, S.checks) }}>
      <Card x={150} y={230} w={780} h={480} o={io(f, 704, 722)} head={["BRAND CHECKS", "EVERY IMAGE"]}>
        <div style={{ fontFamily: MONO, fontSize: 120, color: CREAM, marginTop: 22, letterSpacing: "-0.02em" }}>{n} / 6</div>
        <div style={{ fontFamily: MONO, fontSize: 16, letterSpacing: "0.18em", color: MUTED, marginTop: 4 }}>PASSED BEFORE THE LINK COMES BACK</div>
        <div style={{ height: 8, borderRadius: 99, background: "rgba(244,241,234,.08)", marginTop: 24 }}><div style={{ height: 8, width: `${(n / 6) * 100}%`, borderRadius: 99, background: SUNSET }} /></div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px 24px", marginTop: 30 }}>
          {CHECKS.map((c, i) => (
            <div key={c} style={{ display: "flex", alignItems: "center", gap: 12, fontFamily: TEXT, fontSize: 24, color: i < n ? CREAM : "rgba(244,241,234,.3)" }}>
              <span style={{ width: 26, height: 26, borderRadius: 99, background: i < n ? C.green : "rgba(244,241,234,.1)", display: "inline-flex", alignItems: "center", justifyContent: "center", color: "#0B0A0A", fontSize: 16, fontWeight: 700 }}>{i < n ? "✓" : ""}</span>{c}
            </div>
          ))}
        </div>
      </Card>
      <Card x={990} y={230} w={780} h={480} o={io(f, 724, 742)} head={["IMAGE LINK", "SVG"]}>
        <div style={{ display: "flex", gap: 26, marginTop: 26, alignItems: "flex-start" }}>
          <Post kit={KIT} layout={LAYOUT} width={250} radius={12} />
          <div style={{ fontFamily: MONO, fontSize: 18, lineHeight: 1.6, color: "#D9D4CB", wordBreak: "break-all" }}>{typed("lumeo.technology/api/v1/image?text=Orbit+2.0+is+live%3A+sync+is+40%25+faster&format=square&kit=midnight", f, 744, 3)}</div>
        </div>
        <div style={{ fontFamily: TEXT, fontSize: 24, color: CREAM, marginTop: 34 }}>Square, 1080 x 1080, in your kit.</div>
        <div style={{ fontFamily: TEXT, fontSize: 22, color: MUTED, marginTop: 10 }}>The words and the kit live for one request. Nothing is stored.</div>
      </Card>
    </AbsoluteFill>
  );
};

/** 6: the mark, the URL and the CA. */
const EndScene: React.FC = () => {
  const f = useCurrentFrame() + S.end[0];
  return (
    <AbsoluteFill style={{ opacity: io(f, S.end[0], S.end[0] + 12), alignItems: "center" }}>
      <div style={{ position: "absolute", top: 230 }}><Burst size={200} grow={io(f, 856, 900)} /></div>
      <div style={{ position: "absolute", top: 470, opacity: io(f, 880, 900) }}><Wordmark size={110} /></div>
      <div style={{ position: "absolute", top: 640, display: "flex", flexDirection: "column", alignItems: "center", gap: 18, opacity: io(f, 900, 916) }}>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: "#0B0A0A", background: CREAM, padding: "12px 26px", borderRadius: 14 }}>lumeo.technology/docs</span>
        <span style={{ display: "flex", alignItems: "center", gap: 12, padding: "6px 18px 6px 6px", borderRadius: 999, background: "rgba(20,18,17,.95)", boxShadow: "0 0 0 1px rgba(244,241,234,.16)" }}>
          <span style={{ padding: "5px 12px", borderRadius: 999, background: SUNSET, fontFamily: MONO, fontWeight: 500, fontSize: 17, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
          <span style={{ fontFamily: MONO, fontSize: 19, color: CREAM }}>{CA}</span>
        </span>
      </div>
    </AbsoluteFill>
  );
};

export const Update46Motion: React.FC = () => (
  <AbsoluteFill style={{ background: "#0B0A0A", fontFamily: DISPLAY }}>
    <Grid />
    <Sequence durationInFrames={S.flow[1]}><FlowScene /></Sequence>
    <Sequence from={S.config[0]} durationInFrames={S.config[1] - S.config[0]}><ConfigScene /></Sequence>
    <Sequence from={S.tools[0]} durationInFrames={S.tools[1] - S.tools[0]}><ToolsScene /></Sequence>
    <Sequence from={S.checks[0]} durationInFrames={S.checks[1] - S.checks[0]}><ChecksScene /></Sequence>
    <Sequence from={S.end[0]}><EndScene /></Sequence>
    <Subtitle text="Your team already drafts posts with an AI assistant." from={16} to={128} />
    <Subtitle text="Now it can ask Lumeo for a post in your brand kit." from={140} to={328} />
    <Subtitle text="Add one URL to Claude, ChatGPT or any MCP client." from={340} to={508} />
    <Subtitle text="One sentence in. An on-brand post out." from={520} to={698} />
    <Subtitle text="Every image comes back with the six checks it passed." from={708} to={848} />
    <Subtitle text="Lumeo, inside your AI assistant." from={866} to={990} />
  </AbsoluteFill>
);
