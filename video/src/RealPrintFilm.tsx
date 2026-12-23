import React from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY, MONO, TEXT, io } from "./Ad";
import { CoinShadow, Ground, Layer, lift, pop, Push, Sheen, TopLight } from "./Finish";
import { Coin, Lines, lin } from "./RealShared";
import takes from "./real-snap-print-link-takes.json";

/**
 * Print your logo (/print), from real takes of the live site (scripts/record-real-snap-print-link.mjs): a made-up kit's logo (Halden, an H
 * whose crossbar is a hairline) becomes a keychain, the thin crossbar is flagged on the model and thickened, the four
 * objects show their sizes, and the 3MF and STL download. 25 s at 30 frames a second, 120 beats a minute.
 * Its look is "the print bed": a graphite textured sheet with a bronze speckle, a 10 mm grid and a millimetre ruler, lit
 * from above with a falloff, grain and a vignette; the recording sits in a glossy graphite window at about 70% of the
 * frame with measured callouts beside it; a slow push with parallax; springs with a little overshoot; and every cut is
 * a nozzle laying a hot layer line up the frame. The model is the app's own render; the glossy coin is the only 3D of ours.
 * The sizes, file names and triangle count are the ones the live site gave for this kit. No CA, prices or charts.
 */
const T = takes.print;
export const PRINT_FRAMES = 750;
export const PRINT_CUTS = [0, 105, 405, 575, 665];
const LINE = 16;
// where each take starts and how fast it plays
export const THIN_IN = T.thin.drag - 26, OBJ_RATE = 1.5, FILE_RATE = 1.3;
// a mark is logged as the pointer sets off; the click lands this many frames of the take later
export const CLICK = 22;
const CREAM = "#F3EEE6", MUTED = "rgba(243,238,230,.6)", BRONZE = "#D9A86A", AMBER = "#F4B740", CYAN = "#5FD9E8", GREEN = "#47D69A", TINT = "rgba(0,0,0,.55)";
const after = (f: number, at: number, k = 170, d = 13) => (f < at ? 0 : pop(f, at, 30, k, d));

/* ---------------- the bed ---------------- */
const SPECKLE = (() => {
  let s = 17; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const dots = Array.from({ length: 260 }, () => { const a = 0.08 + r() * 0.3, light = r() > 0.35; return `<circle cx="${(r() * 160).toFixed(1)}" cy="${(r() * 160).toFixed(1)}" r="${(0.35 + r() * 0.9).toFixed(2)}" fill="${light ? `rgba(226,186,130,${a.toFixed(2)})` : `rgba(0,0,0,${(a * 1.6).toFixed(2)})`}"/>`; }).join("");
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160">${dots}</svg>`)}")`;
})();
const GRID = "linear-gradient(rgba(226,186,130,.075) 1px, transparent 1px), linear-gradient(90deg, rgba(226,186,130,.075) 1px, transparent 1px)";
/** The millimetre ruler along the front edge of the bed: 8 px a millimetre, a number every 10. */
const Ruler: React.FC<{ shift?: number }> = ({ shift = 0 }) => (
  <svg width={1920} height={56} style={{ position: "absolute", left: 0, top: 1024, opacity: 0.5 }}>
    {Array.from({ length: 250 }, (_, i) => { const x = 40 + i * 8 - (shift % 80), big = i % 10 === 0, mid = i % 5 === 0; return (
      <g key={i}>
        <line x1={x} x2={x} y1={56} y2={56 - (big ? 22 : mid ? 14 : 8)} stroke={BRONZE} strokeWidth={big ? 1.6 : 1} />
        {big && <text x={x + 4} y={30} fill={BRONZE} fontFamily={MONO} fontSize={13}>{i * 1}</text>}
      </g>
    ); })}
  </svg>
);
const Bed: React.FC<{ at?: string; ruler?: number; children?: React.ReactNode }> = ({ at = "56% 30%", ruler = 0, children }) => (
  <Ground base="#141519" light="#3C372F" edge="#050506" at={at} pattern={`${SPECKLE}, ${GRID}`} patternSize="160px 160px, 80px 80px, 80px 80px" grain={0.08} vignette={0.5}>
    {/* the gantry's light bar above: a crisp warm strip falling off down the bed */}
    <div style={{ position: "absolute", left: "12%", right: "12%", top: 0, height: 260, background: "linear-gradient(180deg, rgba(255,226,186,.1), transparent)", WebkitMaskImage: "linear-gradient(90deg, transparent, #000 22%, #000 78%, transparent)", maskImage: "linear-gradient(90deg, transparent, #000 22%, #000 78%, transparent)" }} />
    <div style={{ position: "absolute", left: "22%", right: "22%", top: 0, height: 3, background: "linear-gradient(90deg, transparent, rgba(255,230,196,.6), transparent)" }} />
    <Ruler shift={ruler} />
    {children}
  </Ground>
);

/* ---------------- type ---------------- */
const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string }> = ({ children, size = 20, color = MUTED }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.08em", textTransform: "uppercase", color }}>{children}</span>
);
/** Kicker and a two-line headline, top left; the old one leaves upward as the next one rises. */
const Head: React.FC<{ f: number; kicker: string; lines: [string, string]; from: number; out?: number; size?: number }> = ({ f, kicker, lines, from, out, size = 60 }) => (
  <div style={{ position: "absolute", left: 96, top: 50 }}>
    <div style={{ opacity: io(f, from, from + 10) * (out === undefined ? 1 : 1 - io(f, out, out + 6)) }}><Mono size={20} color={BRONZE}>{kicker}</Mono></div>
    <div style={{ marginTop: 10 }}><Lines f={f} lines={lines} size={size} from={from + 3} out={out} color={CREAM} /></div>
  </div>
);

/* ---------------- the window ---------------- */
const SW = 1300, SH = (SW * 9) / 16, PAD = 12, BAR = 50;
export const WIN = { w: SW + PAD * 2, h: SH + PAD + BAR };
/** A glossy graphite window with a bronze edge light, an address pill, and the take on its screen. */
const Window: React.FC<{ children: React.ReactNode; sheen?: number }> = ({ children, sheen = -1 }) => (
  <div style={{ position: "relative", width: WIN.w, height: WIN.h, borderRadius: 26, background: "linear-gradient(172deg, #34343A 0%, #1C1C21 38%, #0E0E11 100%)", boxShadow: `inset 0 1.5px 0 rgba(255,236,210,.32), inset 0 0 0 1px rgba(255,236,210,.1), inset 0 -2px 0 rgba(0,0,0,.6), 0 0 0 1px rgba(0,0,0,.55), ${lift(TINT, 1.1)}` }}>
    <TopLight strength={0.08} />
    <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: BAR, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "absolute", left: 22, display: "flex", gap: 9 }}>{[0, 1, 2].map((i) => <div key={i} style={{ width: 12, height: 12, borderRadius: 99, background: "linear-gradient(180deg, #4A4A52, #26262B)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.2)" }} />)}</div>
      <div style={{ padding: "6px 22px", borderRadius: 99, background: "rgba(0,0,0,.35)", boxShadow: "inset 0 1px 2px rgba(0,0,0,.5), inset 0 0 0 1px rgba(255,255,255,.06)", fontFamily: MONO, fontSize: 17, color: "rgba(243,238,230,.75)", letterSpacing: "0.02em" }}>lumeo.technology/print</div>
    </div>
    <div style={{ position: "absolute", left: PAD, top: BAR, width: SW, height: SH, borderRadius: 12, overflow: "hidden", background: "#0b0b0d", boxShadow: "0 0 0 1px rgba(0,0,0,.8)" }}>
      {children}
      {sheen >= 0 && sheen <= 1 && <Sheen p={sheen} strength={0.1} width={18} />}
      <div style={{ position: "absolute", inset: 0, borderRadius: 12, boxShadow: "inset 0 1px 0 rgba(255,255,255,.12)", pointerEvents: "none" }} />
    </div>
  </div>
);
const Take: React.FC<{ name: string; from?: number; rate?: number }> = ({ name, from = 0, rate = 1 }) => (
  <OffthreadVideo src={staticFile(`rec/real/${name}.mp4`)} trimBefore={from} playbackRate={rate} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
);
/** Where a point of the take (0 to 1 across its screen) lands in the frame, for a window at (x, y). */
const onScreen = (x: number, y: number, u: number, v: number) => ({ x: x + PAD + u * SW, y: y + BAR + v * SH });

/* ---------------- callouts ---------------- */
const card = (rim = "rgba(217,168,106,.35)"): React.CSSProperties => ({
  borderRadius: 22, background: "linear-gradient(170deg, #2C2B2F 0%, #18181B 45%, #0E0E10 100%)",
  boxShadow: `inset 0 1.5px 0 rgba(255,236,210,.28), inset 0 0 0 1px ${rim}, ${lift(TINT, 0.7)}`, overflow: "hidden",
});
/** A dimension line, like a drawing's: arrows at both ends and the measure above it. */
const Dim: React.FC<{ w: number; label: string; on: number; color?: string }> = ({ w, label, on, color = BRONZE }) => (
  <div style={{ position: "relative", width: w, height: 56 }}>
    <div style={{ position: "absolute", left: 0, right: 0, top: 0, textAlign: "center", fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, letterSpacing: "-0.03em", color: CREAM, opacity: on }}>{label}</div>
    <svg width={w} height={20} style={{ position: "absolute", left: 0, top: 44 }}>
      <line x1={0} x2={0} y1={0} y2={20} stroke={color} strokeWidth={2} />
      <line x1={w} x2={w} y1={0} y2={20} stroke={color} strokeWidth={2} />
      <line x1={w / 2 - (w / 2 - 6) * on} x2={w / 2 + (w / 2 - 6) * on} y1={10} y2={10} stroke={color} strokeWidth={2} />
      {on > 0.9 && <><path d={`M6 10 l10 -5 v10z`} fill={color} /><path d={`M${w - 6} 10 l-10 -5 v10z`} fill={color} /></>}
    </svg>
  </div>
);
const Leader: React.FC<{ from: { x: number; y: number }; to: { x: number; y: number }; on: number; color: string; f: number }> = ({ from, to, on, color, f }) => {
  const x = from.x + (to.x - from.x) * on, y = from.y + (to.y - from.y) * on, ring = 18 + 10 * Math.sin(f / 5);
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none" }}>
      <line x1={from.x} y1={from.y} x2={x} y2={y} stroke={color} strokeWidth={2} strokeDasharray="7 6" />
      <circle cx={from.x} cy={from.y} r={5} fill={color} />
      {on > 0.95 && <><circle cx={to.x} cy={to.y} r={ring} fill="none" stroke={color} strokeWidth={2.5} opacity={0.9} /><circle cx={to.x} cy={to.y} r={5} fill={color} /></>}
    </svg>
  );
};
const Tick: React.FC<{ ok: boolean }> = ({ ok }) => ok
  ? <svg width={30} height={30} viewBox="0 0 24 24"><circle cx={12} cy={12} r={11} fill={GREEN} /><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#08130E" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" /></svg>
  : <svg width={30} height={30} viewBox="0 0 24 24"><path d="M12 2.5L23 21.5H1z" fill={AMBER} /><path d="M12 9.5v5.5M12 18v.4" stroke="#1A1206" strokeWidth={2.6} strokeLinecap="round" /></svg>;

/* ---------------- 1. the problem ---------------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 120);
  return (
    <Bed at="74% 30%" ruler={f * 1.2}>
      <Push p={p} to={1.06} at="74% 34%">
        <CoinShadow x={1480} y={330} size={260} color="rgba(0,0,0,.65)" />
        <Coin x={1480} y={330} size={260} turn={[0.24 + Math.sin(f / 26) * 0.05, -0.8 + f * 0.012]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 560, opacity: io(f, 2, 12) }}><Mono size={24} color={BRONZE}>Lumeo · print your logo</Mono></div>
      <div style={{ position: "absolute", left: 96, top: 606 }}><Lines f={f} lines={["Your logo lives on screens.", "Nobody can hold it."]} size={104} from={4} color={CREAM} /></div>
    </Bed>
  );
};

/* ---------------- 2. the keychain: turned by hand, a thin line flagged, thickened ---------------- */
const TX = 540, TY = 258;
export const THIN = { drag: T.thin.drag - THIN_IN, warn: T.thin.warn - THIN_IN, thicken: T.thin.thicken + CLICK - THIN_IN, passes: T.thin.passes - THIN_IN };
const Thin: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 300), win = after(f, 0, 120, 16);
  const warnOn = after(f, THIN.warn - 4, 190, 13), fixOn = after(f, THIN.thicken + 12, 190, 13), sizeOn = after(f, 22, 170, 14);
  // the model's centre on the take, and the panel's warning line
  const model = onScreen(TX, TY, 0.34, 0.5), from = { x: 502, y: 560 };
  const fixed = f >= THIN.thicken + 12;
  return (
    <Bed at="52% 46%" ruler={f * 0.6}>
      <Push p={io(f, THIN.warn - 20, THIN.thicken + 40)} to={1.045} at="38% 60%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: TX, top: TY + (1 - win) * 120, opacity: Math.min(1, win * 1.6), transform: `perspective(2400px) rotateX(${(1 - win) * 8}deg)`, transformOrigin: "50% 100%" }}>
            <Window sheen={lin(f, 12, 46)}><Take name="thin" from={THIN_IN} /></Window>
          </div>
        </Layer>
        <Layer p={p} depth={1.35}>
          {/* the size, as a drawing would give it */}
          <div style={{ position: "absolute", left: 132, top: 300, width: 370, padding: "22px 26px 24px", ...card(), opacity: Math.min(1, sizeOn * 2) * (1 - io(f, THIN.warn - 10, THIN.warn)), transform: `translateX(${(1 - sizeOn) * -70}px)` }}>
            <TopLight strength={0.08} />
            <Mono size={16}>Keychain · width</Mono>
            <div style={{ marginTop: 14 }}><Dim w={328} label="40 mm" on={io(f, 30, 52)} /></div>
            <div style={{ marginTop: 14, fontFamily: MONO, fontSize: 19, color: MUTED }}>40 × 45.2 × 4.4 mm</div>
            <div style={{ marginTop: 6, fontFamily: TEXT, fontSize: 19, color: MUTED }}>4.6 mm hole for a split ring</div>
          </div>
          {/* the warning, then the fix */}
          <div style={{ position: "absolute", left: 132, top: 470, width: 370, padding: "24px 26px", ...card(fixed ? "rgba(71,214,154,.55)" : "rgba(244,183,64,.6)"), opacity: Math.min(1, warnOn * 2), transform: `translateX(${(1 - warnOn) * -70}px) scale(${fixed ? 0.98 + 0.02 * fixOn : 1})` }}>
            <TopLight strength={0.08} />
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}><Tick ok={fixed} /><Mono size={16} color={fixed ? GREEN : AMBER}>{fixed ? "Passes" : "Needs a look"}</Mono></div>
            <div style={{ marginTop: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 32, lineHeight: 1.06, letterSpacing: "-0.03em", color: CREAM }}>{fixed ? "Grown to 0.8 mm" : "Thinner than 0.8 mm"}</div>
            <div style={{ marginTop: 10, fontFamily: TEXT, fontSize: 19, lineHeight: 1.35, color: MUTED }}>{fixed ? "Only the thin parts. The rest of the logo is as drawn." : <>The crossbar, drawn in <span style={{ color: CYAN }}>cyan</span> on the model.</>}</div>
          </div>
        </Layer>
        {f >= THIN.warn && f < THIN.thicken + 12 && <Leader from={from} to={model} on={io(f, THIN.warn + 4, THIN.warn + 22)} color={AMBER} f={f} />}
      </Push>
      <Head f={f} kicker="Kit Halden · keychain" lines={["Pick your kit.", "It's a keychain already."]} from={4} out={THIN.warn - 10} />
      {f >= THIN.warn - 6 && <Head f={f} kicker="Before you print" lines={["Too thin to print?", "Flagged on the model."]} from={THIN.warn - 4} out={THIN.thicken - 4} />}
      {f >= THIN.thicken - 4 && <Head f={f} kicker="Thicken the thin lines" lines={["One click", "thickens it."]} from={THIN.thicken - 2} />}
    </Bed>
  );
};

/* ---------------- 3. four objects ---------------- */
const OX = 56, OY = 258;
const OBJECTS = [
  { take: "Keychain", name: "Keychain", size: "40 × 45.2 × 4.4" },
  { take: "Coaster", name: "Coaster", size: "95 × 95 × 5" },
  { take: "Desk sign", name: "Desk sign", size: "140 × 75 × 14" },
  { take: "Fridge magnet", name: "Fridge magnet", size: "50 × 50 × 5.9" },
] as const;
export const OBJ_AT = OBJECTS.map((o) => (o.take === "Keychain" ? 0 : Math.round(((T.objects as Record<string, number>)[o.take] + CLICK) / OBJ_RATE)));
const Objects: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 190);
  // which object is on: the last one clicked (the take ends back on the keychain)
  const back = Math.round((T.objects.Keychain + CLICK) / OBJ_RATE);
  const now = f >= back ? 0 : OBJ_AT.reduce((k, at, i) => (i && f >= at + 2 ? i : k), 0);
  return (
    <Bed at="40% 46%" ruler={f * 0.6 + 300}>
      <Push p={p} to={1.04} at="40% 60%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: OX, top: OY }}><Window sheen={lin(f, 8, 40)}><Take name="objects" rate={OBJ_RATE} /></Window></div>
        </Layer>
        <Layer p={p} depth={1.3} dx={-60}>
          <div style={{ position: "absolute", left: OX + WIN.w + 40, top: OY + 40, width: 1920 - (OX + WIN.w + 40) - 56 }}>
            {OBJECTS.map((o, i) => {
              const on = after(f, 4 + i * 5, 190, 14), act = i === now, lit = act ? after(f, i ? OBJ_AT[i] + 2 : 0, 260, 14) : 0;
              return (
                <div key={o.name} style={{ position: "relative", marginBottom: 18, padding: "18px 22px", ...card(act ? "rgba(244,183,64,.75)" : "rgba(217,168,106,.22)"), opacity: Math.min(1, on * 2), transform: `translateX(${(1 - on) * 80 - lit * 10}px) scale(${act ? 1 + 0.03 * lit : 0.97})`, transformOrigin: "left center", filter: act ? "none" : "brightness(.72)" }}>
                  <TopLight strength={act ? 0.12 : 0.05} />
                  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 32, letterSpacing: "-0.03em", color: CREAM }}>{o.name}</div>
                  <div style={{ marginTop: 4, fontFamily: MONO, fontSize: 18, color: act ? AMBER : MUTED }}>{o.size} mm</div>
                </div>
              );
            })}
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Four objects · sizes in mm" lines={["Keychain, coaster,", "desk sign, magnet."]} from={6} />
    </Bed>
  );
};

/* ---------------- 4. the files ---------------- */
const FX = 540, FY = 258;
export const FILE_AT = { mf: Math.round((T.files["3mf"] + CLICK) / FILE_RATE), stl: Math.round((T.files.stl + CLICK) / FILE_RATE) };
const FileCard: React.FC<{ f: number; at: number; y: number; name: string; lines: string[]; swatches?: string[] }> = ({ f, at, y, name, lines, swatches }) => {
  const on = after(f, at + 3, 200, 13);
  return (
    <div style={{ position: "absolute", left: 120, top: y, width: 380, padding: "22px 26px", ...card(), opacity: Math.min(1, on * 2), transform: `translate(${(1 - on) * 260}px, ${(1 - on) * 60}px) scale(${0.85 + 0.15 * on}) rotate(${(1 - on) * 4}deg)` }}>
      <TopLight strength={0.08} />
      <Sheen p={lin(f, at + 14, at + 40)} strength={0.12} width={22} />
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <svg width={34} height={40} viewBox="0 0 34 40"><path d="M3 2h19l9 9v27H3z" fill="#26252A" stroke={BRONZE} strokeWidth={2} /><path d="M22 2v9h9" fill="none" stroke={BRONZE} strokeWidth={2} /></svg>
        <div style={{ fontFamily: MONO, fontSize: 21, color: CREAM }}>{name}</div>
      </div>
      {swatches && <div style={{ marginTop: 14, display: "flex", gap: 10 }}>{swatches.map((s) => <div key={s} style={{ width: 34, height: 34, borderRadius: 99, background: s, boxShadow: "inset 0 1.5px 0 rgba(255,255,255,.35), inset 0 0 0 1px rgba(255,255,255,.18), 0 4px 10px rgba(0,0,0,.5)" }} />)}</div>}
      {lines.map((l) => <div key={l} style={{ marginTop: 10, fontFamily: TEXT, fontSize: 19, color: MUTED }}>{l}</div>)}
    </div>
  );
};
const Files: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 110);
  return (
    <Bed at="56% 46%" ruler={f * 0.6 + 600}>
      <Push p={p} to={1.035} at="60% 70%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: FX, top: FY }}><Window sheen={lin(f, 6, 36)}><Take name="files" rate={FILE_RATE} /></Window></div>
        </Layer>
        <Layer p={p} depth={1.35}>
          <FileCard f={f} at={FILE_AT.mf} y={300} name="halden-keychain.3mf" swatches={["#1B1430", "#F2B84B"]} lines={["Base and logo, two objects", "in two colors"]} />
          <FileCard f={f} at={FILE_AT.stl} y={612} name="halden-keychain.stl" lines={["1,192 triangles, closed", "in millimetres, one color"]} />
        </Layer>
      </Push>
      <Head f={f} kicker="Made in your browser" lines={["A two-color 3MF.", "Or an STL."]} from={6} />
    </Bed>
  );
};

/* ---------------- 5. the end card ---------------- */
// stills of the app's own preview, cut from the takes (the keychain with its lines thickened). The desk sign is left
// out: at its logo size the hairline crossbar drops out of the model (reported, 2026-12-23).
const RENDERS = [["obj-keychain", "Keychain"], ["obj-coaster", "Coaster"], ["obj-magnet", "Fridge magnet"]] as const;
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 85), pill = after(f, 22);
  return (
    <Bed at="72% 34%" ruler={f * 1.2 + 900}>
      <Push p={p} to={1.04} at="74% 36%">
        <CoinShadow x={1500} y={380} size={250} color="rgba(0,0,0,.65)" />
        <Coin x={1500} y={380} size={250} turn={[0.2 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.01]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 170, opacity: io(f, 4, 14) }}><Mono size={24} color={BRONZE}>Keychain · coaster · desk sign · fridge magnet</Mono></div>
      <div style={{ position: "absolute", left: 96, top: 222 }}><Lines f={f} lines={["Your logo,", "in your hand."]} size={128} from={6} color={CREAM} /></div>
      {/* the four objects as the app rendered them for this kit, on the bed */}
      <div style={{ position: "absolute", left: 96, top: 712, display: "flex", gap: 30 }}>
        {RENDERS.map(([file, name], i) => {
          const on = after(f, 10 + i * 4, 170, 14);
          return (
            <div key={file} style={{ position: "relative", width: 552, height: 282, borderRadius: 22, overflow: "hidden", opacity: Math.min(1, on * 2), transform: `translateY(${(1 - on) * 90 - f * 0.12 * (i % 2 ? 1 : 0.6)}px)`, boxShadow: `0 0 0 1px rgba(255,236,210,.14), inset 0 1px 0 rgba(255,255,255,.2), ${lift(TINT, 0.6)}` }}>
              <Img src={staticFile(`rec/real/${file}.jpg`)} style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 52%" }} />
              <TopLight strength={0.1} />
              <Sheen p={lin(f, 20 + i * 5, 50 + i * 5)} strength={0.1} width={20} />
              <div style={{ position: "absolute", left: 16, bottom: 14 }}><Mono size={16} color="rgba(243,238,230,.85)">{name}</Mono></div>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: 104, top: 568, opacity: Math.min(1, pill * 2), transform: `translateY(${(1 - pill) * 24}px) scale(${0.96 + 0.04 * pill})`, transformOrigin: "left center", background: "linear-gradient(180deg, #FFFFFF, #ECE6DA)", boxShadow: `inset 0 1.5px 0 #fff, ${lift(TINT, 0.6)}`, color: "#0B0A0A", fontFamily: DISPLAY, fontWeight: 800, fontSize: 56, letterSpacing: "-0.02em", padding: "22px 48px 26px", borderRadius: 999 }}>lumeo.technology/print</div>
    </Bed>
  );
};

/** The cut: a nozzle lays a hot layer line that climbs the frame; the next shot is printed in below it. */
const LayerCut: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame(), t = lin(f, 0, LINE), k = first ? 1 : t * t * (3 - 2 * t), y = 1100 - k * 1140, nx = -100 + t * 2120;
  return (
    <AbsoluteFill style={{ clipPath: k >= 1 ? undefined : `inset(${Math.max(0, y)}px 0 0 0)` }}>
      {children}
      {k < 1 && (
        <>
          {/* fresh layers just under the line */}
          <div style={{ position: "absolute", left: 0, right: 0, top: y, height: 90, background: "repeating-linear-gradient(180deg, rgba(255,190,120,.22) 0 2px, rgba(0,0,0,.25) 2px 5px)", WebkitMaskImage: "linear-gradient(180deg, #000, transparent)", maskImage: "linear-gradient(180deg, #000, transparent)" }} />
          <div style={{ position: "absolute", left: 0, right: 0, top: y - 3, height: 6, background: "linear-gradient(90deg, rgba(255,140,60,.5), #FFE7C4 50%, rgba(255,140,60,.5))", boxShadow: "0 0 26px 8px rgba(255,150,70,.6), 0 0 90px 24px rgba(255,110,40,.25)" }} />
          <div style={{ position: "absolute", left: nx - 40, top: y - 40, width: 80, height: 80, borderRadius: 99, background: "radial-gradient(circle, #FFFFFF 0%, #FFD9A8 22%, rgba(255,140,60,.6) 45%, transparent 70%)" }} />
        </>
      )}
    </AbsoluteFill>
  );
};

const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Thin key="t" />, <Objects key="b" />, <Files key="f" />, <End key="e" />];
export const RealPrintFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#050506", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => {
      const len = (PRINT_CUTS[i + 1] ?? PRINT_FRAMES) - PRINT_CUTS[i] + (i < SHOTS.length - 1 ? LINE : 0);
      return <Sequence key={i} from={PRINT_CUTS[i]} durationInFrames={len}><LayerCut first={i === 0}>{shot}</LayerCut></Sequence>;
    })}
    <Audio src={staticFile("audio/lumeo-real-print.wav")} />
  </AbsoluteFill>
);
