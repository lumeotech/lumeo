import React, { useId, useMemo } from "react";
import { AbsoluteFill, Img, Sequence, interpolateColors, staticFile, useCurrentFrame } from "remotion";
import { FORMATS } from "../../src/lib/formats.ts";
import type { Kit } from "../../src/lib/kit.ts";
import { planLayouts, type Layout } from "../../src/lib/layout.ts";
import { parseAnnouncement } from "../../src/lib/parse.ts";
import { proofLine } from "../../src/lib/proof.ts";
import { STARTER_KITS } from "../../src/lib/starter-kits.ts";
import LayoutSvg from "../../src/components/LayoutSvg";
import { Burst, C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { CA } from "./Demo";

/**
 * "Lumeo, so far" as full motion graphics: the recap of 26 Nov to 11 Dec without screen recordings, 16:9, about 54 s,
 * silent. Slow, one idea per scene, little text, in the light ad look (warm paper, two-line headline with the sunset
 * second line, hairline rules). Every post on screen is drawn by the site's own layout engine (src/lib/layout.ts and
 * src/components/LayoutSvg), so it is real Lumeo output, not a picture of one. The hero splits a real post into the
 * engine's own layers in 3D and puts it back while the six checks light up. Proof is the WETH mint behind the explainer
 * and the first recap (its QR opens that proof page), never a burn. The CA shows only on the end card.
 * Render with the site config: npx remotion render src/index-recap-motion.tsx RecapMotion ../brand/video/lumeo-recap-motion.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
 */

export const MOTION_FPS = 30;

const INK = "#141211";
const SOFT = "#6F6A63";
const PAPER = "#F5F2EC";
const RULE = "rgba(20,18,17,.14)";
const SHADOW = "0 60px 140px -50px rgba(40,25,15,.38), 0 0 0 1px rgba(20,18,17,.06)";
const SHADOW_SM = "0 18px 40px -18px rgba(40,25,15,.22), 0 0 0 1px rgba(20,18,17,.06)";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const sunset: React.CSSProperties = { backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" };
const FONT_VARS = { "--font-display": DISPLAY, "--font-text": TEXT, "--font-jetbrains": MONO } as React.CSSProperties;
const SCRIPTS = `${DISPLAY}, "Yu Gothic UI", "Malgun Gothic", "Microsoft YaHei UI", "Nirmala UI", "Leelawadee UI", "Segoe UI", sans-serif`;

/* ---------- real Lumeo output from the engine ---------- */

const ROLES = ["ground", "accent", "text", "extra"] as const;
const kitOf = (name: string, logo: string, colors: string[], display: Kit["type"]["display"] = "display", text: Kit["type"]["text"] = "text"): Kit => ({
  version: 1, name, ticker: "", logo: { src: staticFile(logo), aspect: 1 },
  colors: colors.map((value, i) => ({ role: ROLES[i], value })), type: { display, text }, rules: { logoClearSpace: 0.5, minTextContrast: 4.5 },
});
export const starter = (id: string) => {
  const s = STARTER_KITS.find((k) => k.id === id)!;
  return kitOf(s.name, `kits/${id}.svg`, s.colors, s.display, s.body);
};
const LUMEO = kitOf("Lumeo", "teaser/lumeo-icon.svg", ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"]);
const FIVE = ["midnight", "paper", "neon", "forest", "signal"].map(starter);

const TX = "0x6d1bc1b692e01ec2edc5740f4ea09de233f9eb8e46b31a59a9a032c3982532de"; // the WETH mint of the explainer
const NEWS = "v2 is live: three new formats and a faster export";
const MINT = "0.23 WETH minted: new supply, on-chain on Robinhood Chain";
const POST = FORMATS.find((x) => x.id === "post-16x9")!;

const plan = (kit: Kit, line: string, variant: string, proof = false): Layout => {
  const ls = planLayouts(kit, POST, parseAnnouncement(line), 3, proof ? { proof: proofLine(TX), qr: `https://lumeo.technology/p/${TX}` } : {});
  return ls.find((l) => l.variant === variant && l.pass) ?? ls.find((l) => l.pass)!;
};
const bgOf = (kit: Kit) => ({ imageUrl: null, palette: kit.colors.map((c) => c.value), seed: 3, style: "glow" as const });

/**
 * One engine post. `css(cls)` adds rules for this instance only: the background is `svg > g:not([data-li])`, each plan
 * layer is `svg > g[data-li="i"]`, so a scene can reveal layers one by one or show a single one.
 */
export const Post: React.FC<{ kit: Kit; layout: Layout; width: number; css?: (cls: string) => string; radius?: number; shadow?: string }> = ({ kit, layout, width, css, radius = 20, shadow }) => {
  const cls = "p" + useId().replace(/:/g, "");
  return (
    <div className={cls} style={{ width, borderRadius: radius, overflow: "hidden", boxShadow: shadow, ...FONT_VARS }}>
      {css ? <style>{css(cls)}</style> : null}
      <LayoutSvg layout={layout} logoSrc={kit.logo.src} bg={bgOf(kit)} label={`${kit.name} post`} />
    </div>
  );
};

/* ---------- pieces ---------- */

const Rise: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties; dur?: number }> = ({ at, children, style, dur = 26 }) => {
  const f = useCurrentFrame();
  const t = io(f, at, at + dur);
  return <div style={{ opacity: t, transform: `translateY(${(1 - t) * 34}px)`, filter: `blur(${(1 - t) * 8}px)`, ...style }}>{children}</div>;
};

/** Two lines: ink, then the sunset. */
const Headline: React.FC<{ a: string; b: string; size?: number; at?: number; style?: React.CSSProperties }> = ({ a, b, size = 96, at = 6, style }) => (
  <div style={{ position: "absolute", left: 116, top: 104, fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.0, letterSpacing: "-0.05em", whiteSpace: "nowrap", ...style }}>
    <Rise at={at}><div style={{ color: INK }}>{a}</div></Rise>
    <Rise at={at + 8}><div style={{ ...sunset, paddingBottom: size * 0.14 }}>{b}</div></Rise>
  </div>
);

const Check: React.FC<{ ok: number; size?: number }> = ({ ok, size = 26 }) => (
  <span style={{ width: size, height: size, flexShrink: 0, borderRadius: 99, background: ok > 0.5 ? C.green : "rgba(20,18,17,.10)", display: "inline-flex", alignItems: "center", justifyContent: "center", boxShadow: ok > 0.5 ? `0 0 ${18 * ok}px rgba(61,220,151,.55)` : "none" }}>
    <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" style={{ opacity: ok }}><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </span>
);

const Pill: React.FC<{ text: string; at: number; size?: number; ok?: boolean }> = ({ text, at, size = 30, ok = true }) => {
  const f = useCurrentFrame();
  const t = io(f, at, at + 16);
  return (
    <span style={{ opacity: t, transform: `translateX(${(1 - t) * -30}px)`, display: "inline-flex", alignItems: "center", gap: 12, padding: `${size * 0.42}px ${size * 0.8}px ${size * 0.42}px ${size * 0.46}px`, borderRadius: 999, background: "#FFFFFF", boxShadow: SHADOW_SM, fontFamily: TEXT, fontWeight: 600, fontSize: size, color: INK, whiteSpace: "nowrap" }}>
      {ok ? <Check ok={io(f, at + 10, at + 18)} size={size * 0.85} /> : null}
      {text}
    </span>
  );
};

const Mono: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 22, letterSpacing: "0.14em", color: SOFT, textTransform: "uppercase", ...style }}>{children}</span>
);

/** A scene that fades and focuses in, and drifts out of focus at its end, over the shared paper. */
const FADE = 18;
const Scene: React.FC<{ len: number; children: React.ReactNode }> = ({ len, children }) => {
  const f = useCurrentFrame();
  const a = io(f, 0, FADE + 6), b = io(f, len - FADE, len);
  return <AbsoluteFill style={{ opacity: a * (1 - b), filter: `blur(${(1 - a) * 10 + b * 10}px)`, transform: `scale(${1.025 - 0.025 * a + 0.02 * b})` }}>{children}</AbsoluteFill>;
};

/* ---------- 1. title ---------- */

const Title: React.FC = () => {
  const f = useCurrentFrame();
  const rule = io(f, 10, 60);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `scale(${1 + f * 0.0004})` }}>
      <div style={{ position: "absolute", top: 300, left: 960 - 760 * rule, width: 1520 * rule, height: 1.5, background: RULE }} />
      <div style={{ position: "absolute", top: 780, left: 960 - 760 * rule, width: 1520 * rule, height: 1.5, background: RULE }} />
      <Rise at={4} style={{ position: "absolute", top: 330, display: "flex", alignItems: "center", gap: 14 }}><Burst size={30} /><Mono style={{ color: INK }}>Lumeo · 26 Nov to 11 Dec</Mono></Rise>
      <div style={{ textAlign: "center", fontFamily: DISPLAY, fontWeight: 800, fontSize: 190, lineHeight: 0.98, letterSpacing: "-0.055em", marginTop: 20 }}>
        <Rise at={12} dur={34}><div style={{ color: INK }}>Lumeo,</div></Rise>
        <Rise at={24} dur={34}><div style={{ ...sunset, paddingBottom: 26 }}>so far.</div></Rise>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 2. one sentence, the post draws itself ---------- */

const SentenceScene: React.FC = () => {
  const f = useCurrentFrame();
  const l = useMemo(() => plan(LUMEO, NEWS, "stack"), []);
  const typed = NEWS.slice(0, Math.round(NEWS.length * io(f, 24, 96, 0, 1)));
  const draw = 100;
  const css = (c: string) => {
    const bg = io(f, draw, draw + 24);
    const rules = [`.${c} svg > g:not([data-li]){opacity:${bg}}`];
    l.layers.forEach((x, i) => {
      const at = draw + 10 + i * 7, t = io(f, at, at + 20);
      const wipe = x.type === "text" ? `clip-path:inset(-20% ${(1 - t) * 100}% -20% 0);` : "";
      rules.push(`.${c} svg > g[data-li="${i}"]{transform-box:fill-box;transform-origin:center;opacity:${t};transform:translateY(${(1 - t) * 24}px) scale(${0.96 + 0.04 * t});${wipe}}`);
    });
    return rules.join("");
  };
  return (
    <>
      <Headline a="One sentence." b="One post, drawn." />
      <Rise at={14} style={{ position: "absolute", left: 120, top: 430, width: 720, padding: "26px 30px", borderRadius: 22, background: "#FFFFFF", boxShadow: SHADOW_SM }}>
        <Mono style={{ fontSize: 18 }}>What happened?</Mono>
        <div style={{ marginTop: 12, fontFamily: TEXT, fontWeight: 600, fontSize: 36, lineHeight: 1.25, color: INK, minHeight: 90 }}>
          {typed}<span style={{ display: "inline-block", width: 3, height: 38, marginLeft: 3, verticalAlign: "-6px", background: C.ember, opacity: Math.floor(f / 12) % 2 ? 1 : 0.15 }} />
        </div>
      </Rise>
      <Rise at={draw - 6} style={{ position: "absolute", left: 960, top: 300 }}>
        <div style={{ transform: `perspective(2600px) rotateY(${-10 + 6 * io(f, draw, 170)}deg) rotateX(4deg)` }}>
          <Post kit={LUMEO} layout={l} width={860} css={css} shadow={SHADOW} />
        </div>
      </Rise>
    </>
  );
};

/* ---------- 3. hero: the post splits into its layers and comes back checked ---------- */

const CHECKS = ["Logo", "Clear space", "Color", "Contrast", "Safe area", "Text limits"];
const HERO_KIT = starter("midnight");

/** The engine's layers in five groups, bottom to top; -1 is the generated background. */
export const groupsOf = (l: Layout) => {
  const idx = (pred: (x: Layout["layers"][number], i: number) => boolean) => l.layers.map((x, i) => (pred(x, i) ? i : -2)).filter((i) => i > -2);
  const big = (x: Layout["layers"][number]) => x.type === "fill" && x.rect.w * x.rect.h > l.width * l.height * 0.2;
  const texts = idx((x) => x.type === "text");
  return [
    { name: "Background", li: [-1, ...idx((x) => x.type === "gradient")] },
    { name: "Panel", li: idx((x) => big(x)) },
    { name: "Logo and accent", li: idx((x) => x.type === "logo" || (x.type === "fill" && !big(x))) },
    { name: "Figure and words", li: texts },
    { name: "Proof QR", li: idx((x) => x.type === "qr") },
  ].filter((g) => g.li.length);
};

/** CSS that shows only the given layers of one engine post (-1 = its background). */
export const only = (li: number[]) => (c: string) =>
  `.${c} svg > g{display:none}` + li.map((i) => (i < 0 ? `.${c} svg > g:not([data-li]){display:inline}` : `.${c} svg > g[data-li="${i}"]{display:inline}`)).join("");

const Hero: React.FC = () => {
  const f = useCurrentFrame();
  const l = useMemo(() => plan(HERO_KIT, MINT, "panel", true), []);
  const groups = useMemo(() => groupsOf(l), [l]);
  // the whole stack tilts as one; the top layer lifts first and lands last, so no layer ever passes through another
  const out = io(f, 30, 110) * (1 - io(f, 180, 236));
  const lift = (k: number) => io(f, 40 + (4 - k) * 8, 112 + (4 - k) * 8) * (1 - io(f, 172 + k * 5, 222 + k * 5));
  const W = 740, H = (W * l.height) / l.width, GAP = 124, TILT = 50 * out, TURN = (-24 + Math.sin(f / 46) * 2) * out;
  const lit = (i: number) => io(f, 214 + i * 11, 224 + i * 11);
  const all = io(f, 214 + 6 * 11, 226 + 6 * 11);
  return (
    <>
      <Headline a="Every layer," b="checked." />
      <Rise at={0} style={{ position: "absolute", left: 600, top: 470, width: W, height: H, perspective: 3400 }}>
        <div style={{ position: "relative", width: W, height: H, transformStyle: "preserve-3d", transform: `translateY(${150 * out}px) rotateX(${TILT}deg) rotateZ(${TURN}deg)` }}>
          {groups.map((g, k) => {
            const z = k * GAP * lift(k), glass = k ? lift(k) : 0;
                        return (
              <div key={g.name} style={{ position: "absolute", left: 0, top: 0, width: W, height: H, transform: `translateZ(${z}px)` }}>
                {/* a tinted glass pane, so the light text of an upper layer still reads over the paper while it floats */}
                <div style={{ position: "absolute", inset: 0, borderRadius: 22, background: `rgba(14,26,40,${0.5 * glass})`, boxShadow: `inset 0 0 0 1.5px rgba(255,255,255,${0.4 * glass}), 0 30px 60px -30px rgba(10,20,30,${0.5 * glass})` }} />
                <div style={{ position: "absolute", inset: 0 }}>
                  <Post kit={HERO_KIT} layout={l} width={W} css={only(g.li)} radius={22} shadow={k === 0 ? SHADOW : undefined} />
                </div>
              </div>
            );
          })}
        </div>
      </Rise>
      {groups.map((g, k) => {
        // where the lower right of layer k (the QR corner) lands on screen: rotateZ, then rotateX, then the drop, then perspective
        const t = (TURN * Math.PI) / 180, b = (TILT * Math.PI) / 180, z = k * GAP * lift(k), D = 3400;
        const x1 = (W / 2) * Math.cos(t) - (H / 4) * Math.sin(t), y1 = (W / 2) * Math.sin(t) + (H / 4) * Math.cos(t);
        const y2 = y1 * Math.cos(b) - z * Math.sin(b), z2 = y1 * Math.sin(b) + z * Math.cos(b);
        const sc = D / (D - z2);
        const label = io(f, 70 + k * 8, 96 + k * 8) * (1 - io(f, 168, 182));
        return (
          <div key={g.name} style={{ position: "absolute", left: 600 + W / 2 + x1 * sc + 14, top: 470 + H / 2 + (y2 + 150 * out) * sc, opacity: label, transform: `translate(${(1 - label) * 20}px, -50%)`, display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ width: 64, height: 1.5, background: INK, opacity: 0.4 }} />
            <Mono style={{ color: INK, fontSize: 21, whiteSpace: "nowrap" }}>{g.name}</Mono>
          </div>
        );
      })}
      <div style={{ position: "absolute", left: 1420, top: 360, display: "flex", flexDirection: "column", gap: 16 }}>
        {CHECKS.map((c, i) => (
          <div key={c} style={{ opacity: io(f, 192 + i * 4, 210 + i * 4) * (0.35 + 0.65 * lit(i)), transform: `translateX(${(1 - io(f, 192 + i * 4, 210 + i * 4)) * 30}px)`, display: "flex", alignItems: "center", gap: 14, fontFamily: TEXT, fontWeight: 600, fontSize: 34, color: INK }}>
            <Check ok={lit(i)} size={34} />{c}
          </div>
        ))}
        <div style={{ marginTop: 14, opacity: all, transform: `scale(${0.85 + 0.15 * all})`, transformOrigin: "left center", fontFamily: DISPLAY, fontWeight: 800, fontSize: 72, letterSpacing: "-0.04em", ...sunset }}>6/6</div>
      </div>
    </>
  );
};

/* ---------- 4. the same post in five kits, on a slow ring ---------- */

const KitsScene: React.FC = () => {
  const f = useCurrentFrame();
  const ls = useMemo(() => FIVE.map((k) => plan(k, NEWS, "stack")), []);
  // four slow turns with a pause on each kit
  const step = [0, 1, 2, 3, 4].reduce((s, i) => s + (i ? io(f, 20 + i * 30, 44 + i * 30) : 0), 0);
  const R = 820, W = 760;
  const front = Math.round(step) % 5;
  return (
    <>
      <Headline a="One post," b="five kits." />
      <div style={{ position: "absolute", left: 960 - W / 2 + 200, top: 380, width: W, height: (W * 9) / 16, perspective: 2600 }}>
        <div style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d", transform: `translateZ(${-R}px) rotateY(${-step * 72}deg)` }}>
          {FIVE.map((k, i) => {
            const rel = (((i - step) % 5) + 5) % 5, ang = (rel > 2.5 ? rel - 5 : rel) * 72;
            const vis = Math.max(0, Math.cos((ang * Math.PI) / 180));
            return (
              <div key={k.name} style={{ position: "absolute", left: 0, top: 0, transform: `rotateY(${i * 72}deg) translateZ(${R}px)`, opacity: 0.15 + 0.85 * vis, backfaceVisibility: "hidden" }}>
                <Post kit={k} layout={ls[i]} width={W} shadow={SHADOW} />
              </div>
            );
          })}
        </div>
      </div>
      <div style={{ position: "absolute", left: 120, top: 470, display: "flex", flexDirection: "column", gap: 14 }}>
        {FIVE.map((k, i) => (
          <div key={k.name} style={{ display: "flex", alignItems: "center", gap: 16, opacity: i === front ? 1 : 0.35, transition: "none" }}>
            <span style={{ display: "flex", gap: 4 }}>{k.colors.map((c) => <span key={c.value} style={{ width: 18, height: 18, borderRadius: 6, background: c.value, boxShadow: "0 0 0 1px rgba(20,18,17,.12)" }} />)}</span>
            <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 32, color: INK }}>{k.name}</span>
          </div>
        ))}
      </div>
    </>
  );
};

/* ---------- 5. proof: the QR is read and the figure matches the chain ---------- */

const ProofScene: React.FC = () => {
  const f = useCurrentFrame();
  const l = useMemo(() => plan(HERO_KIT, MINT, "stack", true), []);
  const W = 1000, k = W / l.width;
  const q = l.layers.find((x) => x.type === "qr")!.rect;
  const scan = io(f, 46, 96), ring = io(f, 92, 108);
  return (
    <>
      <Headline a="Numbers that" b="prove themselves." />
      <Rise at={4} style={{ position: "absolute", left: 800, top: 330 }}>
        <div style={{ position: "relative", transform: "perspective(2600px) rotateY(-8deg) rotateX(5deg)" }}>
          <Post kit={HERO_KIT} layout={l} width={W} shadow={SHADOW} />
          <div style={{ position: "absolute", left: q.x * k - 10, top: q.y * k - 10, width: q.w * k + 20, height: q.h * k + 20, borderRadius: 14, boxShadow: `0 0 0 ${3 + ring * 5}px rgba(61,220,151,${Math.min(1, ring * 1.4)})`, overflow: "hidden" }}>
            {scan > 0 && scan < 1 ? <div style={{ position: "absolute", left: 0, right: 0, top: `${scan * 100}%`, height: 6, background: C.green, boxShadow: `0 0 24px 8px rgba(61,220,151,.6)` }} /> : null}
          </div>
        </div>
      </Rise>
      <div style={{ position: "absolute", left: 120, top: 440, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 18 }}>
        <Pill text="Proof QR scanned" at={60} ok={false} />
        <Pill text="Read again from Robinhood Chain" at={84} ok={false} />
        <Pill text="0.23 WETH · matches the chain" at={110} />
      </div>
    </>
  );
};

/* ---------- 6. fourteen languages flipping, the figure fixed ---------- */

const LANGS: [string, string][] = [
  ["EN", "is live"], ["ID", "sudah rilis"], ["ES", "ya está aquí"], ["PT", "já chegou"], ["FR", "est en ligne"], ["DE", "ist live"], ["TR", "yayında"],
  ["VI", "đã ra mắt"], ["JA", "公開"], ["KO", "출시"], ["ZH", "已上线"], ["HI", "आ गया"], ["TH", "มาแล้ว"], ["AR", "متاح الآن"],
];

const LanguagesScene: React.FC = () => {
  const f = useCurrentFrame();
  const STEP = 8, START = 24;
  const n = Math.min(LANGS.length - 1, Math.max(0, Math.floor((f - START) / STEP)));
  const phase = f < START ? 1 : Math.min(1, ((f - START) % STEP) / 4);
  const [code, words] = LANGS[n];
  const rtl = code === "AR";
  const W = 940, H = (W * 9) / 16;
  return (
    <>
      <Headline a="14 languages," b="figures exact." />
      <Rise at={6} style={{ position: "absolute", left: 860, top: 300 }}>
        <div style={{ width: W, height: H, borderRadius: 22, overflow: "hidden", position: "relative", background: "#0B0A0A", boxShadow: SHADOW, transform: "perspective(2600px) rotateY(-8deg)" }}>
          <div style={{ position: "absolute", inset: 0, background: "radial-gradient(55% 75% at 92% 18%, rgba(255,107,53,.55), transparent 70%), radial-gradient(45% 60% at 70% 110%, rgba(123,63,228,.35), transparent 70%)" }} />
          <Img src={staticFile("teaser/lumeo-icon.svg")} style={{ position: "absolute", left: rtl ? W - 64 - 70 : 64, top: 56, width: 70, height: 70 }} />
          <div style={{ position: "absolute", left: rtl ? W - 64 - 60 : 64, top: 250, width: 60, height: 6, borderRadius: 3, background: C.ember }} />
          <div dir={rtl ? "rtl" : "ltr"} style={{ position: "absolute", left: 64, right: 64, top: 280, textAlign: rtl ? "right" : "left", fontFamily: SCRIPTS, fontWeight: 800, fontSize: 104, lineHeight: 1.15, letterSpacing: "-0.03em", color: "#F4F1EA", whiteSpace: "nowrap", transform: `perspective(900px) rotateX(${(1 - phase) * 70}deg)`, transformOrigin: "50% 0%", opacity: 0.3 + 0.7 * phase }}>
            <span style={{ color: C.ember }}>v2</span> {words}
          </div>
        </div>
      </Rise>
      <div style={{ position: "absolute", left: 120, top: 470, display: "flex", alignItems: "baseline", gap: 18 }}>
        <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 150, letterSpacing: "-0.05em", color: INK }}>{code}</span>
        <Mono style={{ fontSize: 26 }}>{String(n + 1).padStart(2, "0")} / 14</Mono>
      </div>
      <Rise at={30} style={{ position: "absolute", left: 120, top: 680, width: 640, fontFamily: TEXT, fontWeight: 600, fontSize: 32, lineHeight: 1.35, color: SOFT }}>Names and figures stay exact. Arabic reads right to left.</Rise>
    </>
  );
};

/* ---------- 7. card types fan out ---------- */

const CARDS = ["cards33/countdown-story-story-paper.png", "cards33/leaderboard-square-card-paper.png", "cards33/pnl-post-16x9-card-paper.png", "cards33/stats-post-16x9-card-midnight.png", "cards33/partnership-post-16x9-card-paper.png", "cards33/pnl-story-story-midnight.png"];
const TYPES = ["Announcement", "PnL", "Milestone", "Stats", "Recap", "Leaderboard", "Countdown", "Partnership"];

const CardsScene: React.FC = () => {
  const f = useCurrentFrame();
  const fan = io(f, 18, 80);
  return (
    <>
      <Headline a="Every card," b="on brand." />
      <div style={{ position: "absolute", left: 1180, top: 1500, perspective: 2600 }}>
        {CARDS.map((src, i) => {
          const a = (i - (CARDS.length - 1) / 2) * 13 * fan;
          return (
            <div key={src} style={{ position: "absolute", left: 0, top: 0, transformOrigin: "50% 100%", transform: `translate(-50%, -100%) rotate(${a}deg) translateY(${-560 - 40 * fan}px) rotateX(${8 * fan}deg)` }}>
              <Img src={staticFile(src)} style={{ display: "block", height: 380, width: "auto", borderRadius: 18, boxShadow: SHADOW }} />
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: 120, top: 440, display: "flex", flexWrap: "wrap", gap: 14, width: 640 }}>
        {TYPES.map((t, i) => <Pill key={t} text={t} at={40 + i * 6} size={28} />)}
      </div>
    </>
  );
};

/* ---------- 8. a community layout taken into your kit ---------- */

const ORBIT = { ground: "#1E1538", accent: "#3DDC97", text: "#F2F5FA" };
const MINE = { ground: "#0B0A0A", accent: "#FF6B35", text: "#F4F1EA" };

/** The Front page layout as the gallery shows it: masthead over a rule, a big headline, a solid accent block (the photo slot). */
const FrontPage: React.FC<{ W: number; ground: string; accent: string; text: string; logo: React.ReactNode; headline: string }> = ({ W, ground, accent, text, logo, headline }) => {
  const s = W / 1600;
  return (
    <div style={{ width: W, height: W * 0.5625, position: "relative", background: ground, borderRadius: 22 * s * 1.6, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 90 * s, top: 64 * s, display: "flex", alignItems: "center", gap: 18 * s }}>{logo}</div>
      <div style={{ position: "absolute", left: 90 * s, right: 90 * s, top: 150 * s, height: 2 * s, background: text, opacity: 0.35 }} />
      <div style={{ position: "absolute", left: 90 * s, top: 210 * s, width: 820 * s, fontFamily: DISPLAY, fontWeight: 800, fontSize: 132 * s, lineHeight: 1.0, letterSpacing: "-0.05em", color: text }}>{headline}</div>
      <div style={{ position: "absolute", left: 90 * s, top: 520 * s, fontFamily: TEXT, fontWeight: 500, fontSize: 36 * s, color: text, opacity: 0.8 }}>One line that says what changed.</div>
      <div style={{ position: "absolute", right: 90 * s, top: 210 * s, width: 470 * s, height: 420 * s, background: accent }} />
      <div style={{ position: "absolute", left: 90 * s, right: 90 * s, bottom: 120 * s, height: 2 * s, background: text, opacity: 0.35 }} />
      <div style={{ position: "absolute", right: 90 * s, bottom: 60 * s, fontFamily: MONO, fontSize: 28 * s, color: accent }}>— your.link</div>
    </div>
  );
};

const CommunityScene: React.FC = () => {
  const f = useCurrentFrame();
  const lift = io(f, 30, 80), mix = io(f, 84, 124), words = io(f, 120, 140), ok = io(f, 140, 152);
  const col = (k: keyof typeof ORBIT) => interpolateColors(mix, [0, 1], [ORBIT[k], MINE[k]]);
  const ghosts = [0, 1, 2, 3, 4, 5];
  return (
    <>
      <Headline a="Other teams' layouts," b="your kit." size={88} />
      {/* the gallery behind, fading as one design is taken */}
      <div style={{ position: "absolute", left: 860, top: 330, display: "grid", gridTemplateColumns: "repeat(3, 300px)", gap: 24, opacity: 0.55 * (1 - lift * 0.8) }}>
        {ghosts.map((i) => (
          <div key={i} style={{ height: 169, borderRadius: 14, background: ORBIT.ground, position: "relative", overflow: "hidden", boxShadow: SHADOW_SM }}>
            <div style={{ position: "absolute", left: 18, top: 50, width: i % 2 ? 90 : 150, height: i % 3 ? 22 : 40, borderRadius: 4, background: ORBIT.text, opacity: 0.85 }} />
            <div style={{ position: "absolute", right: i % 2 ? 0 : 18, top: i % 2 ? 0 : 40, width: i % 2 ? 130 : 80, height: i % 2 ? 169 : 90, background: ORBIT.accent }} />
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", left: 860 + 0 * (1 - lift), top: 330, transform: `translate(${lift * 40}px, ${lift * 40}px) scale(${0.32 + 0.68 * lift})`, transformOrigin: "0 0", filter: `drop-shadow(0 ${40 * lift}px ${60 * lift}px rgba(40,25,15,.35))` }}>
        <FrontPage W={940} ground={col("ground")} accent={col("accent")} text={col("text")} headline={words > 0.5 ? "v2 is live" : "Your headline"}
          logo={<>
            <span style={{ position: "relative", width: 40, height: 40 }}>
              <Img src={staticFile("teaser/orbit-logo.svg")} style={{ position: "absolute", inset: 0, width: 40, height: 40, opacity: 1 - mix }} />
              <Img src={staticFile("teaser/lumeo-icon.svg")} style={{ position: "absolute", inset: 0, width: 40, height: 40, opacity: mix }} />
            </span>
            <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 22, color: col("text") }}>{mix > 0.5 ? "Lumeo" : "Orbit"}</span>
          </>} />
      </div>
      <div style={{ position: "absolute", left: 120, top: 440, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 18 }}>
        <Pill text="Take the layout, never the brand" at={36} ok={false} />
        <Pill text="Drawn in your logo, colors and type" at={90} ok={false} />
        <Pill text="Six checks pass" at={140} />
      </div>
      <span style={{ position: "absolute", left: 1640, top: 310, opacity: ok, transform: `scale(${0.8 + 0.2 * ok})`, display: "inline-flex", alignItems: "center", gap: 12, padding: "10px 22px 10px 12px", borderRadius: 999, background: "#FFFFFF", boxShadow: SHADOW_SM, fontFamily: MONO, fontWeight: 500, fontSize: 30, color: INK }}><Check ok={ok} size={32} />6/6</span>
    </>
  );
};

/* ---------- 9. a kit from your link ---------- */

const SWATCHES = [
  { name: "Background", hex: "#0B0A0A", from: "Exact, from theme-color" },
  { name: "Text", hex: "#FFFFFF", from: "Exact, from CSS" },
  { name: "Primary", hex: "#FE7236", from: "Sampled from the logo" },
  { name: "Accent", hex: "#D83791", from: "Sampled from the logo" },
];

const LinkScene: React.FC = () => {
  const f = useCurrentFrame();
  const url = "lumeo.technology";
  const typed = url.slice(0, Math.round(url.length * io(f, 20, 60)));
  const press = io(f, 66, 72) * (1 - io(f, 72, 80));
  return (
    <>
      <Headline a="Paste a link," b="get your kit." />
      <Rise at={10} style={{ position: "absolute", left: 120, top: 440, display: "flex", alignItems: "center", gap: 14, padding: "14px 14px 14px 28px", width: 680, borderRadius: 999, background: "#FFFFFF", boxShadow: SHADOW_SM }}>
        <span style={{ flex: 1, fontFamily: MONO, fontSize: 32, color: INK }}>{typed}<span style={{ display: "inline-block", width: 3, height: 32, marginLeft: 2, verticalAlign: "-5px", background: C.ember, opacity: f < 66 && Math.floor(f / 12) % 2 ? 1 : 0.1 }} /></span>
        <span style={{ padding: "14px 26px", borderRadius: 999, background: INK, color: "#F4F1EA", fontFamily: TEXT, fontWeight: 600, fontSize: 26, transform: `scale(${1 - press * 0.06})` }}>Build my kit</span>
      </Rise>
      <Rise at={88} style={{ position: "absolute", left: 120, top: 560, fontFamily: TEXT, fontWeight: 600, fontSize: 32, color: SOFT }}>Every color says where it came from.</Rise>
      {/* the kit assembling */}
      <div style={{ position: "absolute", left: 960, top: 300, width: 840, padding: 40, borderRadius: 30, background: "#FFFFFF", boxShadow: SHADOW, opacity: io(f, 74, 96), transform: `translateY(${(1 - io(f, 74, 100)) * 40}px)` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <div style={{ width: 96, height: 96, borderRadius: 22, background: "#0B0A0A", display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${io(f, 90, 106)})` }}>
            <Img src={staticFile("teaser/lumeo-icon.svg")} style={{ width: 62, height: 62 }} />
          </div>
          <div>
            <Mono style={{ fontSize: 18 }}>Kit from lumeo.technology</Mono>
            <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 52, letterSpacing: "-0.04em", color: INK }}>Lumeo</div>
          </div>
        </div>
        <div style={{ marginTop: 30, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
          {SWATCHES.map((s, i) => {
            const t = io(f, 104 + i * 9, 120 + i * 9);
            return (
              <div key={s.name} style={{ display: "flex", alignItems: "center", gap: 16, opacity: t, transform: `scale(${0.9 + 0.1 * t})` }}>
                <span style={{ width: 58, height: 58, borderRadius: 99, background: s.hex, boxShadow: "0 0 0 1.5px rgba(20,18,17,.14)" }} />
                <div>
                  <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 26, color: INK }}>{s.name} <span style={{ fontFamily: MONO, fontSize: 20, color: SOFT }}>{s.hex}</span></div>
                  <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 20, color: i < 2 ? "#1F9D6A" : SOFT }}>{s.from}</div>
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: 28, paddingTop: 22, borderTop: `1.5px solid ${RULE}`, display: "flex", gap: 30, opacity: io(f, 146, 164) }}>
          <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 30, color: INK }}>Bricolage Grotesque</span>
          <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 30, color: INK }}>Instrument Sans</span>
        </div>
      </div>
    </>
  );
};

/* ---------- 10. end card ---------- */

const EndScene: React.FC = () => {
  const f = useCurrentFrame();
  const l = useMemo(() => plan(LUMEO, NEWS, "stack"), []);
  const W = 800, H = (W * 9) / 16;
  return (
    <>
      <div style={{ position: "absolute", left: 112, top: 150, fontFamily: DISPLAY, fontWeight: 800, fontSize: 150, lineHeight: 1.0, letterSpacing: "-0.05em", whiteSpace: "nowrap" }}>
        <Rise at={4} dur={30}><div style={{ color: INK }}>One brand.</div></Rise>
        <Rise at={14} dur={30}><div style={{ ...sunset, paddingBottom: 24 }}>Every visual.</div></Rise>
      </div>
      <div style={{ position: "absolute", left: 120, bottom: 96, display: "flex", flexDirection: "column", gap: 18 }}>
        <Rise at={30}><span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 36, color: INK }}>A brand studio for teams posting daily.</span></Rise>
        <Rise at={38}><span style={{ display: "inline-block", fontFamily: MONO, fontWeight: 500, fontSize: 28, color: "#F4F1EA", background: INK, padding: "14px 26px", borderRadius: 14 }}>lumeo.technology</span></Rise>
        <Rise at={46}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 12, padding: "6px 18px 6px 6px", borderRadius: 999, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(20,18,17,.12)" }}>
            <span style={{ padding: "5px 12px", borderRadius: 999, background: SUNSET, fontFamily: MONO, fontWeight: 500, fontSize: 17, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
            <span style={{ fontFamily: MONO, fontSize: 19, color: INK }}>{CA}</span>
          </span>
        </Rise>
      </div>
      <Rise at={10} dur={36} style={{ position: "absolute", left: 1010, top: 430, width: W, height: H, perspective: 2600 }}>
        <div style={{ transform: `rotateY(${-14 + Math.sin(f / 50) * 2}deg) rotateX(6deg) translateY(${Math.sin(f / 40) * 6}px)` }}>
          <Post kit={LUMEO} layout={l} width={W} radius={20} shadow={SHADOW} />
        </div>
      </Rise>
    </>
  );
};

/* ---------- timeline ---------- */

const SCENES: [React.FC, number][] = [
  [Title, 120], [SentenceScene, 180], [Hero, 300], [KitsScene, 180], [ProofScene, 165],
  [LanguagesScene, 150], [CardsScene, 150], [CommunityScene, 165], [LinkScene, 180], [EndScene, 180],
];
const STARTS = SCENES.reduce<number[]>((a, [, len], i) => [...a, i === 0 ? 0 : a[i - 1] + SCENES[i - 1][1] - FADE], []);
export const MOTION_FRAMES = STARTS[STARTS.length - 1] + SCENES[SCENES.length - 1][1];
/** Frame where each scene starts, for stills. */
export const MOTION_STARTS = STARTS;

export const RecapMotion: React.FC = () => (
  <AbsoluteFill style={{ background: PAPER, overflow: "hidden" }}>
    <AbsoluteFill style={{ background: "radial-gradient(42% 55% at 72% 98%, rgba(255,107,53,.26), transparent 70%), radial-gradient(38% 50% at 96% 76%, rgba(224,52,140,.18), transparent 70%), radial-gradient(30% 40% at 30% 102%, rgba(255,182,39,.20), transparent 70%)" }} />
    {SCENES.map(([S, len], i) => (
      <Sequence key={i} from={STARTS[i]} durationInFrames={len}>
        {i === SCENES.length - 1 ? <EndWrap><S /></EndWrap> : <Scene len={len}><S /></Scene>}
      </Sequence>
    ))}
  </AbsoluteFill>
);

/** The end card fades in like the others but stays to the last frame. */
const EndWrap: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  const a = io(f, 0, FADE + 6);
  return <AbsoluteFill style={{ opacity: a, filter: `blur(${(1 - a) * 10}px)`, transform: `scale(${1.025 - 0.025 * a})` }}>{children}</AbsoluteFill>;
};
