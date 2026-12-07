import React from "react";
import { AbsoluteFill, Easing, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { FORMATS, type FormatId } from "../../src/lib/formats.ts";
import { Backdrop, Burst, C, DISPLAY, MONO, TEXT, Wordmark, io, sunsetText } from "./Ad";
import { Body, Card, Chip, Floor, Scene, Shot, Stage, Tick, Words } from "./Teaser";
import { KITS, Visual, plan } from "./Visual";

/**
 * "What's in Lumeo Studio": a feature rundown for X, 37 s at 30 fps. A 3D wheel of feature names turns while a panel
 * beside it shows each feature (real engine output and real studio captures), then a fan of what comes next.
 * Features only: no token, no ticker, no prices, no partner names.
 */
export const RUNDOWN_FPS = 30;
export const RUNDOWN_FRAMES = 1110;

const STEP = 75;
const S = { hook: [0, 96], title: [84, 92], wheel: [168, 8 * STEP + 10], next: [770, 260], end: [1016, 94] } as const;
const ease = Easing.bezier(0.22, 1, 0.36, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/* ---------- icons (lucide-style strokes, drawn inline) ---------- */

const ICONS: Record<string, React.ReactNode> = {
  spark: <path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z" />,
  chat: <><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z" /><path d="M8.5 11.5h7M8.5 14.5h4" /></>,
  cpu: <><rect x="5" y="5" width="14" height="14" rx="2" /><rect x="9" y="9" width="6" height="6" /><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" /></>,
  film: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" /></>,
  code: <path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />,
  lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
};

const Icon: React.FC<{ name: keyof typeof ICONS; size?: number; color?: string }> = ({ name, size = 28, color = C.cream }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">{ICONS[name]}</svg>
);

/* ---------- 1. hook ---------- */

const DRIFT: { f: FormatId; line: string; x: number; y: number; z: number; r: number }[] = [
  { f: "post-16x9", line: "Weekly update: three new formats", x: -620, y: -250, z: -500, r: -8 },
  { f: "square", line: "Community call this Friday", x: 650, y: -220, z: -700, r: 10 },
  { f: "story", line: "Season two starts today", x: -760, y: 230, z: -900, r: 6 },
  { f: "x-banner", line: "Orbit 2.0 is live: sync is 40% faster", x: 560, y: 260, z: -600, r: -6 },
];

const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const kits = [KITS.orbit, KITS.fern, KITS.nova, KITS.lumeo];
  return (
    <Scene len={S.hook[1]}>
      <Stage perspective={1400}>
        {DRIFT.map((d, i) => (
          <Card key={i} x={d.x + frame * (i % 2 ? -0.6 : 0.6)} y={d.y} z={d.z + frame * 2.4} ry={d.r} w={d.f === "story" ? 220 : 420} opacity={0.55} style={{ filter: "blur(3px)" }}>
            <Visual layout={plan(kits[i], d.f, d.line, undefined, 4 + i)} kit={kits[i]} seed={4 + i} />
          </Card>
        ))}
      </Stage>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", perspective: 800 }}>
        <div style={{ textAlign: "center", textShadow: "0 10px 50px rgba(0,0,0,.7)" }}>
          <Words text="Quiet on here." at={8} size={112} align="center" color="#A29D95" />
          <Words text="Busy in the studio." at={34} size={112} align="center" accent={["studio"]} />
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

/* ---------- 2. title ---------- */

const Title: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 2, fps, config: { damping: 200 } });
  return (
    <Scene len={S.title[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", perspective: 1200 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 30, opacity: s, transform: `rotateX(${(1 - s) * 30}deg) translateZ(${(1 - s) * -260}px)` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
            <Burst size={96} grow={io(frame, 0, 28)} spin={(1 - io(frame, 0, 28)) * -90} />
            <Wordmark size={92} />
          </div>
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 120, letterSpacing: "-0.045em", lineHeight: 1, color: C.cream }}>
            What&rsquo;s in the <span style={sunsetText(frame)}>Studio</span>
          </div>
          <div style={{ textAlign: "center" }}><Body text="Everything you can use today, and what ships next." at={22} /></div>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

/* ---------- 3. the wheel ---------- */

const ORBIT_LINE = "Orbit 2.0 is live: sync is 40% faster";

const Panel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ width: 900, height: 560, display: "flex", alignItems: "center", justifyContent: "center", gap: 28 }}>{children}</div>
);

const KitPanel: React.FC<{ lf: number }> = () => (
  <Panel>
    <div style={{ borderRadius: 18, overflow: "hidden", boxShadow: "0 0 0 1px rgba(255,255,255,.12), 0 40px 90px -30px rgba(0,0,0,.85)" }}><Shot src="kit.png" w={300} h={540} /></div>
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      {[KITS.orbit, KITS.fern, KITS.nova].map((k, i) => (
        <div key={k.name} style={{ width: 520, borderRadius: 14, overflow: "hidden", boxShadow: "0 0 0 1px rgba(255,255,255,.12), 0 30px 70px -30px rgba(0,0,0,.85)" }}>
          <Visual layout={plan(k, "x-banner", ["Orbit 2.0 is live", "Harvest market this Saturday", "Season two starts today"][i], undefined, 3 + i)} kit={k} seed={3 + i} />
        </div>
      ))}
    </div>
  </Panel>
);

const LogoPanel: React.FC<{ lf: number }> = ({ lf }) => {
  const sw = ["#0E1B3D", "#3DDC97", "#F2F5FA"];
  return (
    <Panel>
      <div style={{ width: 240, height: 240, borderRadius: 40, background: "#0F0D0C", display: "grid", placeItems: "center", boxShadow: "0 0 0 1px rgba(255,255,255,.12), 0 30px 80px -30px rgba(0,0,0,.9)" }}>
        <svg width="150" height="150" viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="none" stroke="#3DDC97" strokeWidth="7" /><circle cx="46" cy="18" r="6" fill="#F2F5FA" /></svg>
      </div>
      <div style={{ opacity: interpolate(lf, [8, 20], [0, 1], clamp), transform: `translateX(${interpolate(lf, [8, 24], [-20, 0], clamp)}px)` }}><Icon name="arrow" size={56} color="#FF8A5C" /></div>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {sw.map((c, i) => {
          const t = interpolate(lf, [14 + i * 6, 28 + i * 6], [0, 1], { ...clamp, easing: ease });
          return (
            <div key={c} style={{ display: "flex", alignItems: "center", gap: 18, opacity: t, transform: `translateX(${(1 - t) * 30}px)` }}>
              <span style={{ width: 84, height: 84, borderRadius: 999, background: c, boxShadow: `0 0 0 1px rgba(255,255,255,.18), 0 0 40px -8px ${c}` }} />
              <span style={{ fontFamily: MONO, fontSize: 30, color: C.cream }}>{c}</span>
            </div>
          );
        })}
        <Chip t={interpolate(lf, [36, 50], [0, 1], clamp)} tone="green">✓ contrast 15.5 : 1</Chip>
      </div>
    </Panel>
  );
};

const FORMAT_IDS: FormatId[] = ["x-banner", "post-16x9", "square", "story", "link-preview", "linkedin-banner", "dex-header", "token-logo"];

const FormatsPanel: React.FC<{ lf: number }> = ({ lf }) => (
  <Panel>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 200px)", gap: 18, alignItems: "end" }}>
      {FORMAT_IDS.map((f, i) => {
        const fm = FORMATS.find((x) => x.id === f)!;
        const r = fm.width / fm.height;
        const w = r >= 1 ? 200 : 200 * Math.max(0.5, r * 1.1);
        const t = interpolate(lf, [i * 3, i * 3 + 14], [0, 1], { ...clamp, easing: ease });
        return (
          <div key={f} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, opacity: t, transform: `translateY(${(1 - t) * 24}px)` }}>
            <div style={{ width: w, borderRadius: 10, overflow: "hidden", boxShadow: "0 0 0 1px rgba(255,255,255,.12)" }}>
              <Visual layout={plan(KITS.orbit, f, f === "token-logo" ? "" : f === "dex-header" || f === "linkedin-banner" ? "Orbit 2.0 is live" : ORBIT_LINE, undefined, 5 + i)} kit={KITS.orbit} seed={5 + i} />
            </div>
            <span style={{ fontFamily: MONO, fontSize: 17, color: "#A29D95", whiteSpace: "nowrap" }}>{fm.name}</span>
          </div>
        );
      })}
    </div>
  </Panel>
);

const ShotPanel: React.FC<{ src: string; h: number }> = ({ src, h }) => (
  <Panel>
    <div style={{ borderRadius: 18, overflow: "hidden", boxShadow: "0 0 0 1px rgba(255,255,255,.14), 0 40px 100px -30px rgba(0,0,0,.9), 0 30px 120px -40px rgba(255,107,53,.45)" }}><Shot src={src} w={880} h={h} /></div>
  </Panel>
);

const CHECKS = ["Logo integrity", "Clear space", "Color accuracy", "Text contrast", "Safe area", "Text limits"];

const ChecksPanel: React.FC<{ lf: number }> = ({ lf }) => {
  const { fps } = useVideoConfig();
  const passed = CHECKS.filter((_, i) => lf > 8 + i * 5).length;
  const r = 110, c = 2 * Math.PI * r, gap = 10, seg = c / 6 - gap;
  return (
    <Panel>
      <div style={{ position: "relative", width: 280, height: 280 }}>
        <svg width="280" height="280" viewBox="-140 -140 280 280">
          <g transform="rotate(-90)">
            {CHECKS.map((_, i) => <circle key={i} r={r} fill="none" strokeWidth="18" strokeLinecap="round" stroke={i < passed ? C.green : "rgba(255,255,255,.08)"} strokeDasharray={`${seg} ${c - seg}`} strokeDashoffset={-i * (seg + gap)} />)}
          </g>
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontFamily: DISPLAY, fontWeight: 800, fontSize: 84, color: C.cream }}>{passed}<span style={{ position: "absolute", marginTop: 120, fontFamily: MONO, fontSize: 16, letterSpacing: "0.14em", color: passed === 6 ? C.green : "#8f8a83", fontWeight: 400 }}>{passed === 6 ? "ON BRAND" : "CHECKING"}</span></div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {CHECKS.map((n, i) => {
          const s = spring({ frame: lf - 8 - i * 5, fps, config: { damping: 12, stiffness: 160 } });
          return (
            <div key={n} style={{ display: "flex", alignItems: "center", gap: 14, padding: "10px 20px", borderRadius: 14, background: "rgba(20,18,17,.9)", boxShadow: "0 0 0 1px rgba(255,255,255,.08)", opacity: Math.min(1, 0.3 + s) }}>
              <Tick s={s} size={28} /><span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 24, color: C.cream }}>{n}</span>
            </div>
          );
        })}
        <Chip t={interpolate(lf, [44, 56], [0, 1], clamp)} tone="hot" style={{ marginTop: 6, alignSelf: "flex-start" }}>Auto-fix repairs what fails</Chip>
      </div>
    </Panel>
  );
};

const ExportPanel: React.FC<{ lf: number }> = ({ lf }) => (
  <Panel>
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 26 }}>
      <div style={{ width: 640, borderRadius: 16, overflow: "hidden", boxShadow: "0 0 0 1px rgba(255,255,255,.12), 0 40px 90px -30px rgba(0,0,0,.85)" }}>
        <Visual layout={plan(KITS.orbit, "post-16x9", ORBIT_LINE, "center")} kit={KITS.orbit} />
      </div>
      <div style={{ display: "flex", gap: 12 }}>
        {["PNG", "JPG", "1×", "2×", "One ZIP", "Copy image"].map((c, i) => <Chip key={c} t={interpolate(lf, [6 + i * 4, 18 + i * 4], [0, 1], clamp)} tone={c === "One ZIP" ? "hot" : "plain"}>{c}</Chip>)}
      </div>
    </div>
  </Panel>
);

const SharePanel: React.FC<{ lf: number }> = ({ lf }) => {
  const url = "lumeo.technology/studio#s=eyJ2IjoxLCJjIjpbIiMwRTFC…";
  const typed = url.slice(0, Math.floor(Math.max(0, lf - 4) * 2.4));
  return (
    <Panel>
      <div style={{ display: "flex", flexDirection: "column", gap: 22, width: 760 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, padding: "22px 28px", borderRadius: 20, background: "rgba(20,18,17,.95)", boxShadow: "0 0 0 1px rgba(255,107,53,.4), 0 30px 80px -30px rgba(0,0,0,.9)" }}>
          <Icon name="link" size={34} color="#FF8A5C" />
          <span style={{ fontFamily: MONO, fontSize: 26, color: C.cream, whiteSpace: "nowrap", overflow: "hidden" }}>{typed}</span>
        </div>
        {[["link", "A link reopens the design: colors, typefaces and words"], ["lock", "Your logo is never part of a link"], ["lock", "Kits are saved in your browser, not on a server"]].map(([ic, t], i) => {
          const s = interpolate(lf, [24 + i * 7, 38 + i * 7], [0, 1], { ...clamp, easing: ease });
          return (
            <div key={t} style={{ display: "flex", alignItems: "center", gap: 16, opacity: s, transform: `translateY(${(1 - s) * 14}px)` }}>
              <span style={{ display: "grid", placeItems: "center", width: 52, height: 52, borderRadius: 14, background: "rgba(61,220,151,.12)", boxShadow: "inset 0 0 0 1px rgba(61,220,151,.35)" }}><Icon name={ic as "link" | "lock"} size={26} color={C.green} /></span>
              <span style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 28, color: C.cream }}>{t}</span>
            </div>
          );
        })}
      </div>
    </Panel>
  );
};

const FEATURES: { title: string; body: string; panel: React.FC<{ lf: number }> }[] = [
  { title: "Brand kits", body: "Logo, colors and typefaces, saved per brand. Export a kit and open it anywhere.", panel: KitPanel },
  { title: "Colors from your logo", body: "Drop in a logo. Lumeo reads its colors on your device and checks the contrast.", panel: LogoPanel },
  { title: "Eight formats", body: "Banner, post, square, story, link preview, LinkedIn, header and logo mark.", panel: FormatsPanel },
  { title: "Batch", body: "One line per post. A week of visuals in one go.", panel: () => <ShotPanel src="batch.png" h={540} /> },
  { title: "Layer editor", body: "Move, resize, align and retype. Shapes, guides, undo and shortcuts.", panel: () => <ShotPanel src="editor.png" h={495} /> },
  { title: "Six brand checks", body: "Every layout is checked before it can be downloaded.", panel: ChecksPanel },
  { title: "Export", body: "PNG or JPG, 1× or 2×, one ZIP or straight to the clipboard.", panel: ExportPanel },
  { title: "Share links", body: "Send a design as a link. Private by design.", panel: SharePanel },
];

const Wheel: React.FC = () => {
  const frame = useCurrentFrame();
  const t = Math.max(0, frame - 10) / STEP;
  const step = Math.min(FEATURES.length - 1, Math.floor(t));
  const move = interpolate(t - step, [0.78, 1], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const pos = Math.min(FEATURES.length - 1, step + (step < FEATURES.length - 1 ? move : 0));
  const enter = io(frame, 0, 20);
  const R = 300, A = 24;
  return (
    <Scene len={S.wheel[1]}>
      {/* progress rail */}
      <div style={{ position: "absolute", left: 130, top: 120, display: "flex", alignItems: "center", gap: 16, opacity: enter, fontFamily: MONO, fontSize: 22, letterSpacing: "0.16em", color: "#FF8A5C" }}>
        <span style={{ width: 10, height: 10, borderRadius: 99, background: C.green, boxShadow: "0 0 12px #3ddc97" }} />AVAILABLE NOW
        <span style={{ color: "#6f6a63", letterSpacing: "0.08em" }}>{String(Math.round(pos) + 1).padStart(2, "0")} / {String(FEATURES.length).padStart(2, "0")}</span>
      </div>
      <div style={{ position: "absolute", left: 130, top: 168, width: 560, height: 3, borderRadius: 3, background: "rgba(255,255,255,.08)", opacity: enter }}>
        <div style={{ width: `${((pos + 1) / FEATURES.length) * 100}%`, height: "100%", borderRadius: 3, background: "linear-gradient(90deg,#ffb627,#ff6b35,#e0348c)" }} />
      </div>
      {/* the wheel */}
      <AbsoluteFill style={{ perspective: 1100, perspectiveOrigin: "30% 50%" }}>
        <div style={{ position: "absolute", left: 130, top: "50%", width: 760, height: 0, transformStyle: "preserve-3d", transform: `translateZ(${-R}px)` }}>
          {FEATURES.map((f, i) => {
            const d = i - pos;
            const op = Math.max(0, 1 - Math.abs(d) * 0.62) * enter;
            const active = Math.max(0, 1 - Math.abs(d) * 2);
            return (
              <div key={f.title} style={{ position: "absolute", left: 0, top: -48, height: 96, display: "flex", alignItems: "center", gap: 22, backfaceVisibility: "hidden", transformOrigin: "0 50%", transform: `rotateX(${-d * A}deg) translateZ(${R}px)`, opacity: op }}>
                <span style={{ fontFamily: MONO, fontSize: 26, color: active > 0.5 ? "#FF8A5C" : "#6f6a63", width: 46 }}>{String(i + 1).padStart(2, "0")}</span>
                <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 66, letterSpacing: "-0.04em", whiteSpace: "nowrap", color: C.cream, ...(active > 0.5 ? sunsetText(frame) : {}) }}>{f.title}</span>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
      {/* description */}
      {FEATURES.map((f, i) => {
        const op = Math.max(0, 1 - Math.abs(i - pos) * 3) * enter;
        return op > 0 ? (
          <div key={f.title} style={{ position: "absolute", left: 198, top: 730, width: 600, fontFamily: TEXT, fontWeight: 500, fontSize: 30, lineHeight: 1.4, color: "#A29D95", opacity: op, transform: `translateY(${(i - pos) * 30}px)` }}>{f.body}</div>
        ) : null;
      })}
      {/* the panel */}
      <AbsoluteFill style={{ perspective: 1600, perspectiveOrigin: "70% 50%" }}>
        {FEATURES.map((f, i) => {
          const d = pos - i;
          if (Math.abs(d) >= 1) return null;
          const P = f.panel;
          const lf = frame - 10 - i * STEP;
          return (
            <div key={f.title} style={{ position: "absolute", left: 960, top: 260, transformStyle: "preserve-3d", transformOrigin: "50% 50%", opacity: (1 - Math.abs(d) * 1.6) * enter, transform: `rotateY(${-8 + d * -60}deg) translateZ(${-Math.abs(d) * 300}px) translateX(${d * -120}px)` }}>
              <P lf={lf} />
            </div>
          );
        })}
      </AbsoluteFill>
    </Scene>
  );
};

/* ---------- 4. coming next ---------- */

const NEXT: { icon: keyof typeof ICONS; title: string; body: string }[] = [
  { icon: "spark", title: "AI art director", body: "Describe the news. Get three on-brand directions." },
  { icon: "chat", title: "Edit by asking", body: "Tell the canvas what to change, in plain words." },
  { icon: "cpu", title: "Rendered backgrounds", body: "Scenes drawn on GPUs, in your palette only." },
  { icon: "film", title: "Short video", body: "Your kit, applied to clips of a few seconds." },
  { icon: "code", title: "API", body: "Lumeo inside your own tools and bots." },
];

const Next: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sway = interpolate(frame, [0, S.next[1]], [6, -6], clamp);
  return (
    <Scene len={S.next[1]}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 110, perspective: 800 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontFamily: MONO, fontSize: 22, letterSpacing: "0.16em", color: "#FF8A5C", opacity: io(frame, 4, 18) }}>
          <span style={{ width: 10, height: 10, borderRadius: 99, background: C.amber, boxShadow: "0 0 12px #ffb627" }} />COMING NEXT
        </div>
        <div style={{ marginTop: 22 }}><Words text="What we are building now." at={10} size={92} align="center" accent={["building"]} /></div>
      </AbsoluteFill>
      <Stage perspective={1500} origin="50% 40%">
        <div style={{ position: "absolute", transformStyle: "preserve-3d", transform: `translate3d(0, 120px, -120px) rotateY(${sway}deg)` }}>
          {NEXT.map((n, i) => {
            const k = i - (NEXT.length - 1) / 2;
            const t = spring({ frame: frame - 26 - i * 8, fps, config: { damping: 15, stiffness: 80 } });
            const lift = Math.sin((frame + i * 18) / 22) * 8;
            const hot = Math.floor(Math.max(0, frame - 90) / 30) % NEXT.length === i && frame > 90;
            return (
              <Card key={n.title} x={k * 368} y={Math.abs(k) * 34 + lift + (1 - t) * 200} z={-Math.abs(k) * 120 + (hot ? 60 : 0)} ry={-k * 9} w={320} opacity={Math.min(1, t * 1.4)} glow={hot}>
                <div style={{ height: 330, padding: 30, display: "flex", flexDirection: "column", gap: 18, background: hot ? "linear-gradient(180deg,#231b18,#151211)" : "linear-gradient(180deg,#1b1817,#121010)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ display: "grid", placeItems: "center", width: 64, height: 64, borderRadius: 18, background: "rgba(255,107,53,.12)", boxShadow: "inset 0 0 0 1px rgba(255,107,53,.35)" }}><Icon name={n.icon} size={32} color="#FF8A5C" /></span>
                    <span style={{ fontFamily: MONO, fontSize: 15, letterSpacing: "0.14em", color: "#FFB627", padding: "6px 12px", borderRadius: 99, background: "rgba(255,182,39,.1)" }}>SOON</span>
                  </div>
                  <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, lineHeight: 1.02, letterSpacing: "-0.03em", color: C.cream, marginTop: 8 }}>{n.title}</span>
                  <span style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 23, lineHeight: 1.4, color: "#A29D95" }}>{n.body}</span>
                </div>
              </Card>
            );
          })}
        </div>
      </Stage>
    </Scene>
  );
};

/* ---------- 5. end ---------- */

const End: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 4, fps, config: { damping: 200 } });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: io(frame, 0, 14) }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 34, transform: `scale(${0.94 + 0.06 * s})`, opacity: s }}>
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <Burst size={110} grow={io(frame, 2, 26)} />
          <Wordmark size={104} />
        </div>
        <div style={{ textAlign: "center", perspective: 800 }}>
          <Words text="Try the preview today." at={10} size={84} align="center" accent={["today"]} />
        </div>
        <Chip t={io(frame, 26, 40)} tone="hot" style={{ fontSize: 28, padding: "16px 34px" }}>lumeo.technology/studio</Chip>
        <div style={{ fontFamily: MONO, fontSize: 22, letterSpacing: "0.08em", color: "#A29D95", opacity: io(frame, 40, 54) }}>Follow @lumeotechnology for what ships next</div>
      </div>
    </AbsoluteFill>
  );
};

export const Rundown: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Backdrop />
    <Floor />
    <Sequence from={S.hook[0]} durationInFrames={S.hook[1]}><Hook /></Sequence>
    <Sequence from={S.title[0]} durationInFrames={S.title[1]}><Title /></Sequence>
    <Sequence from={S.wheel[0]} durationInFrames={S.wheel[1]}><Wheel /></Sequence>
    <Sequence from={S.next[0]} durationInFrames={S.next[1]}><Next /></Sequence>
    <Sequence from={S.end[0]}><End /></Sequence>
  </AbsoluteFill>
);
