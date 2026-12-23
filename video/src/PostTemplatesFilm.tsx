import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { formatById } from "../../src/lib/formats.ts";
import { SAMPLE_KIT, type ColorRole, type Kit } from "../../src/lib/kit.ts";
import { planLayouts, type BgStyle, type Layout } from "../../src/lib/layout.ts";
import { parseAnnouncement } from "../../src/lib/parse.ts";
import { layoutToSvg } from "../../src/lib/svg.ts";
import { POST_TEMPLATES } from "../../src/lib/templates.ts";
import { C, DISPLAY, MONO, TEXT, io } from "./Ad";
// the coin camera of AlarmPicture.tsx, kept here: that file pulls in site components through BrandAd
const CAMERA = { fov: (2 * Math.atan(540 / 2600) * 180) / Math.PI, position: [0, 0, 2600] as [number, number, number], near: 10, far: 14000 };
import { CoinShadow, Ground, lift, Layer, pop, Push, Sheen, TopLight } from "./Finish";
import { Coin3D, Env, R } from "./Logo3D";

/**
 * Post templates on the /design canvas: ten starting posts (src/lib/templates.ts), each a sentence, a layout and a
 * scene, laid out by the site's own engine (planLayouts as layoutsFor runs it, then layoutToSvg, as the canvas Rail draws its picks). 25 s at
 * 30 frames a second, 120 beats a minute. Its look is "darkroom prints": a warm charcoal studio lit from above, with
 * fine linen hairlines fading out with the light, grain and a vignette; every post a glossy print with an edge light, a
 * top light, layered shadows and its own reflection on the floor; a slow push with parallax; springs with a little
 * overshoot; and every cut a slanted blade of light that wipes the next shot in. The glossy 3D coin is the only 3D.
 * The brand kit (Orvane: pine, lime, an open ring for a mark) is made up. No CA, prices or charts.
 */
export const TEMPLATE_FRAMES = 750;
export const CUTS = [0, 105, 480, 660];
const BLADE = 14;
const CREAM = "#F4F1EA", MUTED = "rgba(244,241,234,.62)", LIME = "#D9F26A", TINT = "rgba(8,5,2,.55)";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const lin = (f: number, a: number, b: number) => Math.min(1, Math.max(0, (f - a) / (b - a)));
const after = (f: number, at: number, k = 170, d = 13) => (f < at ? 0 : pop(f, at, 30, k, d));

/* ---------------- the made-up brand kit, and its posts as the engine lays them out ---------------- */
// One idea for the mark: an O left open, like a vane. Lime on pine.
const LOGO = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><circle cx="100" cy="100" r="66" fill="none" stroke="${LIME}" stroke-width="38" stroke-dasharray="345 70" transform="rotate(-62 100 100)"/></svg>`)}`;
const KIT_COLORS = ["#0F2B25", LIME, "#F4F1E8", "#2F9A7C"];
const ROLES: ColorRole[] = ["ground", "accent", "text", "extra"];
const KIT: Kit = { ...SAMPLE_KIT, name: "Orvane", ticker: "ORV", logo: { src: LOGO, aspect: 1 }, colors: KIT_COLORS.map((value, i) => ({ role: ROLES[i], value })) };

// The soft-light scenes (radial glows) stay off film (owner: no soft colour clouds); those templates stand on a crisp scene of the
// engine instead: the kit's own mark as a pattern, the split or the halftone. Layout, sentence and kit are the template's own.
const CRISP: Partial<Record<BgStyle, BgStyle>> = { glow: "mark-giant", mesh: "mark-tile", spotlight: "mark-closeup", aurora: "mark-posneg", calm: "split", horizon: "halftone" };
type Post = { name: string; l: Layout; full: string; back: string; parts: string[] };
let uid = 0;
/** The engine's SVG, made safe to inline many times: its font import dropped (the film loads the same fonts) and its ids made unique. */
const inline = (s: string) => {
  const p = `t${++uid}`;
  return s.replace(/<style>[\s\S]*?<\/style>/, "").replace(/id="g/g, `id="${p}g`).replace(/url\(#g/g, `url(#${p}g`).replace(/^<svg([^>]*?) width="[\d.]+" height="[\d.]+">/, `<svg$1 width="100%" height="100%" style="display:block">`);
};
const post = (id: string, sentence?: string): Post => {
  const t = POST_TEMPLATES.find((x) => x.id === id)!, s = sentence ?? t.sentence;
  // layoutsFor (src/lib/design/write.ts) without its import chain: the passing layouts for the sentence, seed 7 as in the Rail
  const ls = planLayouts(KIT, formatById("post-16x9")!, parseAnnouncement(s), 7).filter((x) => x.pass), l = ls.find((x) => x.variant === t.variant) ?? ls[0];
  const svg = (x: Layout) => inline(layoutToSvg(x, { palette: KIT_COLORS, style: CRISP[t.style] ?? t.style, seed: 7, logoHref: LOGO }));
  return { name: t.name, l, full: svg(l), back: svg({ ...l, layers: [] }), parts: l.layers.map((y) => svg({ ...l, usesBackground: false, layers: [y] })) };
};
const TILES = POST_TEMPLATES.map((t) => post(t.id));
export const OWN = "New release: the Orvane app is now on mobile";
const MINE = post("release", OWN);
const RUN = [MINE, ...["event", "milestone", "recap", "hiring", "maintenance"].map((id) => post(id))];

/* ---------------- the studio ---------------- */
const Studio: React.FC<{ at?: string; children?: React.ReactNode }> = ({ at = "60% 42%", children }) => (
  <Ground base="#17120E" light="#4A3B2C" edge="#070504" at={at} pattern="repeating-linear-gradient(0deg, rgba(255,236,214,.055) 0 1px, transparent 1px 5px)" patternSize="auto" grain={0.09}>
    {/* the softbox above: a crisp strip of light on the back wall, falling off downwards */}
    <div style={{ position: "absolute", left: "18%", right: "18%", top: 0, height: 300, background: "linear-gradient(180deg, rgba(255,232,204,.12), transparent)", WebkitMaskImage: "linear-gradient(90deg, transparent, #000 20%, #000 80%, transparent)", maskImage: "linear-gradient(90deg, transparent, #000 20%, #000 80%, transparent)" }} />
    <div style={{ position: "absolute", left: "26%", right: "26%", top: 0, height: 3, background: "linear-gradient(90deg, transparent, rgba(255,236,210,.55), transparent)" }} />
    {children}
  </Ground>
);
const Sun: React.FC<{ children: React.ReactNode }> = ({ children }) => <span style={{ backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", filter: "drop-shadow(0 6px 18px rgba(0,0,0,.45))" }}>{children}</span>;
const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string }> = ({ children, size = 20, color = MUTED }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.08em", textTransform: "uppercase", color }}>{children}</span>
);
const glassCard = (fill = "rgba(255,244,230,.07)"): React.CSSProperties => ({
  background: `linear-gradient(170deg, rgba(255,250,240,.16) 0%, ${fill} 42%, rgba(255,250,240,.04) 100%)`,
  boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.32), inset 0 0 0 1px rgba(255,255,255,.12), ${lift(TINT, 0.8)}`,
  backdropFilter: "blur(14px)",
});
/** Kicker and a two-line headline, top left; the second line in the sunset. */
const Head: React.FC<{ f: number; kicker: string; lines: [string, string]; size?: number; from?: number; out?: number }> = ({ f, kicker, lines, size = 64, from = 6, out }) => {
  const w = (k: number) => io(f, from + k * 5, from + 16 + k * 5), gone = out === undefined ? 0 : io(f, out, out + 10);
  return (
    <div style={{ position: "absolute", left: 96, top: 62, opacity: 1 - gone, transform: `translateY(${-gone * 20}px)` }}>
      <div style={{ opacity: w(0) }}><Mono size={21} color={C.amber}>{kicker}</Mono></div>
      <div style={{ marginTop: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.04em", color: CREAM, textShadow: "0 6px 24px rgba(0,0,0,.45)" }}>
        {lines.map((l, k) => <div key={k} style={{ overflow: "hidden", paddingBottom: 6 }}><div style={{ transform: `translateY(${(1 - w(k + 1)) * 110}%)` }}>{k ? <Sun>{l}</Sun> : l}</div></div>)}
      </div>
    </div>
  );
};
const Svg: React.FC<{ s: string; style?: React.CSSProperties }> = ({ s, style }) => <div style={{ position: "absolute", inset: 0, ...style }} dangerouslySetInnerHTML={{ __html: s }} />;

/** A post as a glossy print: a thin bright bezel, the post, a top light, a sheen, layered shadows, and its reflection below. */
const Print: React.FC<{ w: number; children: React.ReactNode; sheen?: number; glow?: number; reflect?: boolean; mirror?: React.ReactNode; r?: number }> = ({ w, children, sheen = -1, glow = 0, reflect = true, mirror, r }) => {
  const h = (w * 9) / 16, rad = r ?? Math.max(8, w * 0.016);
  return (
    <div style={{ position: "relative", width: w, height: h }}>
      {reflect && (
        <div style={{ position: "absolute", left: 0, top: h + w * 0.012, width: w, height: h, transform: "scaleY(-1)", opacity: 0.16, borderRadius: rad, overflow: "hidden", WebkitMaskImage: "linear-gradient(0deg, #000 0%, transparent 32%)", maskImage: "linear-gradient(0deg, #000 0%, transparent 32%)" }}>{mirror ?? children}</div>
      )}
      <div style={{ position: "absolute", inset: 0, borderRadius: rad, overflow: "hidden", boxShadow: `0 0 0 ${Math.max(2, w * 0.005)}px rgba(255,248,236,.14), ${lift(TINT, w / 900)}${glow ? `, 0 0 ${60 * glow}px ${18 * glow}px rgba(217,242,106,${0.35 * glow})` : ""}` }}>
        {children}
        <TopLight strength={0.12} />
        {sheen >= 0 && sheen <= 1 && <Sheen p={sheen} strength={0.16} width={20} />}
        <div style={{ position: "absolute", inset: 0, borderRadius: rad, boxShadow: "inset 0 1.5px 0 rgba(255,255,255,.35), inset 0 0 0 1px rgba(255,255,255,.1), inset 0 -40px 80px rgba(0,0,0,.18)", pointerEvents: "none" }} />
      </div>
    </div>
  );
};

/* ---------------- the coin ---------------- */
const Coin: React.FC<{ x: number; y: number; size: number; turn: [number, number] }> = ({ x, y, size, turn }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
    <Env /><ambientLight intensity={0.55} /><directionalLight position={[-900, 1400, 1500]} intensity={1.9} color="#FFF2E0" /><directionalLight position={[1400, -500, 900]} intensity={0.6} color="#FFD7B0" />
    <group position={[x - 960, 540 - y, 0]} scale={size / R} rotation={[turn[0], turn[1], 0]}><Coin3D /></group>
  </ThreeCanvas>
);
const Big: React.FC<{ f: number; lines: [string, string]; size: number; from?: number }> = ({ f, lines, size, from = 0 }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.045em", color: CREAM, textShadow: "0 10px 34px rgba(0,0,0,.5)" }}>
    {lines.map((l, k) => <div key={k} style={{ overflow: "hidden", paddingBottom: 8 }}><div style={{ transform: `translateY(${(1 - io(f, from + k * 6, from + k * 6 + 18)) * 110}%)` }}>{k ? <Sun>{l}</Sun> : l}</div></div>)}
  </div>
);

/* ---------------- 1. the problem ---------------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 115);
  return (
    <Studio at="74% 34%">
      <Push p={p} to={1.06} at="74% 30%">
        <CoinShadow x={1500} y={300} size={250} color="rgba(0,0,0,.6)" />
        <Coin x={1500} y={300} size={250} turn={[0.22 + Math.sin(f / 26) * 0.05, -0.7 + f * 0.012]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 560, opacity: io(f, 2, 12) }}><Mono size={24} color={C.amber}>Lumeo design canvas · post templates</Mono></div>
      <div style={{ position: "absolute", left: 96, top: 606 }}><Big f={f} lines={["Your project ships every week.", "The graphic still takes an hour."]} size={104} from={4} /></div>
    </Studio>
  );
};

/* ---------------- 2. the picker, one pick, a sentence, and the post builds itself ---------------- */
const TW = 430, PIVOT = { x: 960, y: 1640 }, RAD = 1170, STEP = 7.4;
const HERO = { x: 650, y: 292, w: 1180 }, HC = { x: HERO.x + HERO.w / 2, y: HERO.y + (HERO.w * 9) / 32 };
export const PICK = { at: 88, fly: 94, field: 128, select: 160, type: [170, 250] as const, build: 256, checks: 304 };
const fanSpot = (i: number, on: number) => {
  const a = ((i - 4.5) * STEP * on * Math.PI) / 180, r = RAD * (0.82 + 0.18 * on);
  return { x: PIVOT.x + r * Math.sin(a), y: PIVOT.y - r * Math.cos(a) + (1 - on) * 260, deg: (a * 180) / Math.PI };
};
const Cursor: React.FC<{ x: number; y: number; down: boolean }> = ({ x, y, down }) => (
  <svg width={46} height={56} viewBox="0 0 23 28" style={{ position: "absolute", left: x, top: y, transform: `scale(${down ? 0.88 : 1})`, transformOrigin: "top left", filter: "drop-shadow(0 6px 10px rgba(0,0,0,.5))" }}>
    <path d="M2 2l17 14.5-7.6.9 4.4 8.6-3.6 1.8-4.3-8.7L2 24z" fill="#FFFFFF" stroke="#141110" strokeWidth={1.6} strokeLinejoin="round" />
  </svg>
);
const Pick: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 375);
  const fly = after(f, PICK.fly, 90, 15), lift0 = after(f, PICK.at - 6, 220, 14);
  // the cursor rises from the bottom right to the Release tile
  const target = fanSpot(0, 1), cu = io(f, 46, PICK.at - 4), cx = 1500 + (target.x - 60 - 1500) * cu, cy = 1120 + (target.y - 1120) * cu - 20 * lift0;
  const typed = Math.round(io(f, PICK.type[0], PICK.type[1]) * OWN.length), retyped = f >= PICK.type[0];
  const shown = retyped ? OWN.slice(0, typed) : POST_TEMPLATES[0].sentence, selected = f >= PICK.select && f < PICK.type[0];
  const caret = Math.floor(f / 8) % 2 === 0 && f > PICK.field + 10 && f < PICK.build + 10;
  const field = after(f, PICK.field, 150, 15), kitOn = after(f, PICK.field - 8, 150, 15);
  const built = f >= PICK.build, outOld = io(f, PICK.build, PICK.build + 6);
  const hero = built ? MINE : TILES[0];
  // the picked tile: from its place in the fan to the hero spot, turning upright and growing
  const t0 = fanSpot(0, 1), k = Math.min(1.04, fly), hx = t0.x + (HC.x - t0.x) * k, hy = t0.y - 40 * lift0 + (HC.y - t0.y + 40 * lift0) * k, pw = TW + (HERO.w - TW) * Math.min(1, fly), hd = t0.deg * (1 - Math.min(1, fly));
  const checks = MINE.l.checks;
  return (
    <Studio at="62% 44%">
      <Push p={p} to={1.05} at="38% 52%">
        {/* the fan of ten tiles */}
        <Layer p={p} depth={0.6}>
          {TILES.map((t, i) => {
            if (i === 0) return null;
            const on = after(f, 6 + i * 3, 150, 14), s = fanSpot(i, Math.min(1.06, on)), gone = after(f, PICK.fly + 2 + Math.abs(i - 4.5) * 2, 120, 18);
            return (
              <div key={t.name} style={{ position: "absolute", left: s.x, top: s.y + gone * 900, transform: `translate(-50%,-50%) rotate(${s.deg + gone * (i < 5 ? -8 : 8)}deg)`, opacity: Math.min(1, on * 2) * (1 - gone * 0.6) }}>
                <Print w={TW} reflect={false} r={14}><Svg s={t.full} /></Print>
                <div style={{ position: "absolute", left: 14, top: -46, padding: "7px 14px", borderRadius: 999, ...glassCard(), fontFamily: TEXT, fontWeight: 600, fontSize: 20, color: CREAM, whiteSpace: "nowrap" }}>{t.name}</div>
              </div>
            );
          })}
        </Layer>
        {/* the picked one */}
        <Layer p={p} depth={0.6 + 0.4 * Math.min(1, fly)}>
          <div style={{ position: "absolute", left: hx - pw / 2, top: hy - (pw * 9) / 32, transform: `rotate(${hd}deg)`, opacity: Math.min(1, after(f, 6, 150, 14) * 2) }}>
            <div>
              <div>
                <Print w={pw} r={14 + 6 * Math.min(1, fly)} glow={f > PICK.at - 10 && f < PICK.fly + 20 ? lift0 * (1 - io(f, PICK.fly, PICK.fly + 20)) : 0} sheen={lin(f, PICK.checks + 30, PICK.checks + 66)} reflect={fly > 0.6} mirror={<Svg s={hero.full} />}>
                  {!built && <Svg s={TILES[0].full} />}
                  {built && (
                    <>
                      <Svg s={MINE.back} />
                      <Svg s={TILES[0].parts.join("")} style={{ opacity: 1 - outOld }} />
                      {/* the old words leave, then each layer of the new post lands in turn */}
                      {f >= PICK.build + 4 && MINE.parts.map((s, j) => { const on = after(f, PICK.build + 4 + Math.max(0, j - 1) * 5, 220, 12); return <Svg key={j} s={s} style={{ opacity: Math.min(1, on * 1.6), transform: `translateY(${(1 - on) * 30}px) scale(${0.96 + 0.04 * on})` }} />; })}
                    </>
                  )}
                </Print>
              </div>
            </div>
            <div style={{ position: "absolute", left: 14, top: -46, padding: "7px 14px", borderRadius: 999, ...glassCard(), fontFamily: TEXT, fontWeight: 600, fontSize: 20, color: CREAM, whiteSpace: "nowrap", boxShadow: `inset 0 0 0 2px ${lift0 > 0.1 ? LIME : "rgba(255,255,255,.12)"}`, opacity: 1 - io(f, PICK.fly + 4, PICK.fly + 12) }}>Release</div>
          </div>
        </Layer>
        {/* the brand kit and the sentence, left */}
        <Layer p={p} depth={0.8} dx={40}>
          <div style={{ position: "absolute", left: 96, top: 262, width: 500, padding: "26px 30px", boxSizing: "border-box", borderRadius: 26, ...glassCard(), opacity: Math.min(1, kitOn * 2), transform: `translateX(${(1 - kitOn) * -80}px)`, fontFamily: TEXT, color: CREAM }}>
            <Mono size={17}>Brand kit</Mono>
            <div style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 16 }}>
              <div style={{ width: 64, height: 64, borderRadius: 16, background: KIT_COLORS[0], display: "grid", placeItems: "center", boxShadow: "inset 0 1px 0 rgba(255,255,255,.2)" }}><img src={LOGO} width={42} height={42} /></div>
              <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 44, letterSpacing: "-0.03em" }}>Orvane</div>
            </div>
            <div style={{ marginTop: 18, display: "flex", gap: 12 }}>
              {KIT_COLORS.map((c) => <div key={c} style={{ width: 52, height: 52, borderRadius: 999, background: c, boxShadow: "inset 0 1.5px 0 rgba(255,255,255,.35), inset 0 0 0 1px rgba(255,255,255,.15), 0 6px 14px rgba(0,0,0,.4)" }} />)}
            </div>
            <div style={{ marginTop: 16, fontSize: 20, color: MUTED }}>Bricolage Grotesque · Instrument Sans</div>
          </div>
          <div style={{ position: "absolute", left: 96, top: 560, width: 500, padding: "26px 30px", boxSizing: "border-box", borderRadius: 26, ...glassCard("rgba(255,244,230,.1)"), opacity: Math.min(1, field * 2), transform: `translateX(${(1 - field) * -80}px)`, fontFamily: TEXT, color: CREAM }}>
            <Mono size={17}>{retyped ? "Your sentence" : "Release · starting sentence"}</Mono>
            <div style={{ marginTop: 14, minHeight: 130, padding: "16px 20px", borderRadius: 16, background: "rgba(0,0,0,.32)", boxShadow: `inset 0 2px 6px rgba(0,0,0,.4), inset 0 0 0 2px ${f > PICK.select - 4 && f < PICK.build ? LIME : "rgba(255,255,255,.08)"}`, fontSize: 33, fontWeight: 600, lineHeight: 1.3 }}>
              <span style={{ background: selected ? "rgba(217,242,106,.35)" : "transparent", borderRadius: 4 }}>{shown}</span><span style={{ opacity: caret ? 1 : 0, color: LIME }}>|</span>
            </div>
            <div style={{ marginTop: 14, fontSize: 20, color: MUTED, opacity: io(f, PICK.build, PICK.build + 10) }}>Same kit, same checks. Laid out again.</div>
          </div>
        </Layer>
        {/* the checks, along the foot of the post */}
        <Layer p={p} depth={1.25}>
          <div style={{ position: "absolute", left: HERO.x + 40, top: HERO.y + (HERO.w * 9) / 16 - 22, display: "flex", gap: 10, flexWrap: "nowrap" }}>
            {checks.map((c, j) => { const on = after(f, PICK.checks + j * 5, 240, 12); return (
              <div key={c.name} style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 16px", borderRadius: 999, ...glassCard("rgba(20,16,12,.55)"), fontFamily: TEXT, fontWeight: 600, fontSize: 19, color: CREAM, whiteSpace: "nowrap", opacity: Math.min(1, on * 2), transform: `translateY(${(1 - on) * 26}px) scale(${0.9 + 0.1 * on})` }}>
                <svg width={22} height={22} viewBox="0 0 24 24"><circle cx={12} cy={12} r={11} fill={LIME} /><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#0F2B25" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" /></svg>{c.name}
              </div>
            ); })}
          </div>
        </Layer>
      </Push>
      {f < PICK.at + 12 && <Cursor x={cx} y={cy} down={f >= PICK.at && f < PICK.at + 5} />}
      <Head f={f} kicker="Ten post templates" lines={["Release, event, recap,", "hiring, heads-up and more."]} out={PICK.fly + 10} from={10} />
      {f >= PICK.fly + 14 && <Head f={f} kicker="Pick one · type your sentence" lines={["Type one sentence.", "It comes out in your kit."]} from={PICK.fly + 16} />}
    </Studio>
  );
};

/* ---------------- 3. the same kit, every kind of post ---------------- */
// each post lands a few frames before its name lights up, so the name answers the post
export const RUN_STEP = 30, LEAD = 5;
const RunThrough: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 180), now = Math.min(RUN.length - 1, Math.floor(f / RUN_STEP)), top = Math.min(RUN.length - 1, Math.floor((f + LEAD) / RUN_STEP));
  const W2 = 1200, X = 650, Y = 294;
  return (
    <Studio at="64% 46%">
      <Push p={p} to={1.05} at="34% 52%">
        <Layer p={p} depth={1}>
          {RUN.map((r, k) => {
            if (k > top) return null;
            const d = top - k, on = k === 0 ? 1 : after(f, k * RUN_STEP - LEAD, 200, 13), rot = (k % 2 ? 1 : -1) * 1.6;
            if (d > 3) return null;
            return (
              <div key={k} style={{ position: "absolute", left: X - d * 34 + (1 - on) * 60, top: Y - d * 30 - (1 - on) * 70, transform: `rotate(${rot * (d ? 1 : 1 - on)}deg) scale(${(1 - d * 0.035) * (1.08 - 0.08 * on)})`, transformOrigin: "60% 40%", opacity: Math.min(1, on * 2), filter: d ? `brightness(${1 - d * 0.18})` : "none", zIndex: k }}>
                <Print w={W2} reflect={d === 0} sheen={d === 0 ? lin(f, k * RUN_STEP - LEAD + 2, k * RUN_STEP - LEAD + 22) : -1}><Svg s={r.full} /></Print>
              </div>
            );
          })}
        </Layer>
        <Layer p={p} depth={0.7} dx={40}>
          <div style={{ position: "absolute", left: 96, top: 300, fontFamily: DISPLAY, fontWeight: 800, letterSpacing: "-0.035em" }}>
            {RUN.map((r, k) => {
              const act = k === now, seen = k <= now, on = after(f, k * RUN_STEP, 220, 13);
              return (
                <div key={k} style={{ display: "flex", alignItems: "center", gap: 16, height: 96, fontSize: act ? 64 : 50, color: seen ? CREAM : "rgba(244,241,234,.28)", opacity: seen ? (act ? 1 : 0.55) : 1, transform: `translateX(${act ? 14 * on : 0}px)`, transition: "none" }}>
                  <div style={{ width: 16, height: 16, borderRadius: 999, background: act ? LIME : "transparent", boxShadow: act ? `0 0 18px ${LIME}` : "inset 0 0 0 2px rgba(244,241,234,.3)", transform: `scale(${act ? on : 1})` }} />
                  {act ? <Sun>{r.name}</Sun> : r.name}
                </div>
              );
            })}
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Ten templates · one Orvane kit" lines={["Same kit,", "every kind of post."]} />
    </Studio>
  );
};

/* ---------------- 4. the end card ---------------- */
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 90), w = (k: number) => after(f, 12 + k * 6);
  return (
    <Studio at="72% 36%">
      <Push p={p} to={1.04} at="74% 36%">
        <CoinShadow x={1530} y={360} size={250} color="rgba(0,0,0,.6)" />
        <Coin x={1530} y={360} size={250} turn={[0.18 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.009]} />
      </Push>
      {/* the ten templates, drifting past along the floor */}
      <div style={{ position: "absolute", left: 60 - f * 3.2, top: 836, display: "flex", gap: 26, opacity: io(f, 4, 18) }}>
        {[...TILES, ...TILES.slice(0, 3)].map((t, i) => <Print key={i} w={300} r={10}><Svg s={t.full} /></Print>)}
      </div>
      <div style={{ position: "absolute", left: 104, top: 150, display: "flex", alignItems: "baseline", gap: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 54, color: CREAM, letterSpacing: "-0.03em", opacity: io(f, 4, 14) }}>lumeo<span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: MUTED }}>/ design</span></div>
      <div style={{ position: "absolute", left: 96, top: 236 }}><Big f={f} lines={["Ten templates.", "One brand kit."]} size={124} from={6} /></div>
      <div style={{ position: "absolute", left: 104, top: 568, opacity: Math.min(1, w(2)), transform: `translateY(${(1 - w(2)) * 24}px) scale(${0.96 + 0.04 * w(2)})`, transformOrigin: "left center", background: "linear-gradient(180deg, #FFFFFF, #ECE6DA)", boxShadow: `inset 0 1.5px 0 #fff, ${lift(TINT, 0.6)}`, color: "#0B0A0A", fontFamily: DISPLAY, fontWeight: 800, fontSize: 56, letterSpacing: "-0.02em", padding: "22px 48px 26px", borderRadius: 999 }}>lumeo.technology/design</div>
    </Studio>
  );
};

/** The cut: a slanted blade of light crosses the frame and the next shot is behind it. */
const Blade: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame(), t = lin(f, 0, BLADE), k = first ? 1 : t * t * (3 - 2 * t), x = -260 + k * 2440;
  return (
    <AbsoluteFill style={{ clipPath: k >= 1 ? undefined : `polygon(0 0, ${x + 170}px 0, ${x - 170}px 100%, 0 100%)` }}>
      {children}
      {k < 1 && <div style={{ position: "absolute", left: x - 6, top: -120, width: 12, height: 1320, transform: "rotate(17.5deg)", background: "#FFF6E8", boxShadow: "0 0 30px 10px rgba(255,214,160,.75), 0 0 120px 40px rgba(255,170,90,.35)" }} />}
    </AbsoluteFill>
  );
};

const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Pick key="p" />, <RunThrough key="r" />, <End key="e" />];
export const PostTemplatesFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#070504", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => {
      const len = (CUTS[i + 1] ?? TEMPLATE_FRAMES) - CUTS[i] + (i < SHOTS.length - 1 ? BLADE : 0);
      return <Sequence key={i} from={CUTS[i]} durationInFrames={len}><Blade first={i === 0}>{shot}</Blade></Sequence>;
    })}
    <Audio src={staticFile("audio/lumeo-post-templates.wav")} />
  </AbsoluteFill>
);
