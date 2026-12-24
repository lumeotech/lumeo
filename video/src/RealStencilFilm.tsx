import React from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY, MONO, TEXT, io } from "./Ad";
import { CoinShadow, Ground, Layer, pop, Push, Sheen } from "./Finish";
import { Coin, lin } from "./RealShared";
import takes from "./real-stencil-takes.json";

/**
 * Logo stencil (/stencil), from real takes of the page (scripts/record-real-stencil.mjs) with a made-up kit, Doba: a D
 * whose counter is a perfect circle, and the word DOBA under it, so every letter but the A's legs has a middle that
 * would fall out. The page adds the bridges, then the width and the size change, the three files save, and the 16 A4
 * pages of the print are the PDF's own pages, shot through Chrome's viewer. 25 s at 30 frames a second, 110 beats a minute.
 * Its look is "street workshop": a deep green self-healing cutting mat with its printed grid under hard raking light
 * through a window (crisp bands, long hard shadows); each recording on a stiff milky stencil sheet held by blue
 * painter's tape; the orange bridges pop where the page drew them; every cut is a blade slicing across the frame. The
 * glossy coin is the only 3D. No CA, prices or charts.
 */
type Ring = { x: number; y: number };
const T = takes as unknown as {
  make: Record<string, number> & { status: string; rings: Ring[] };
  bridges: Record<string, number> & { status: string };
  files: Record<string, number> & { saved: Record<"svg" | "pdf" | "png", { name: string; bytes: number }>; pages: number };
};
export const STENCIL_FRAMES = 750;
export const STENCIL_CUTS = [0, 110, 330, 500, 640];
const KNIFE = 14;
// a mark is logged as the pointer sets off; the click lands this many frames of the take later
export const CLICK = 22;
export const MAKE_FROM = T.make.word - 8, MAKE_RATE = 1.09, BR_FROM = T.bridges.thin - 8, BR_RATE = 1.4;
const MAT = "#1C3832", CREAM = "#F3EEE6", ORANGE = "#FF7A1A", MUTED = "rgba(243,238,230,.7)", TAPE = "#4F86D9";
const LINE2 = "linear-gradient(100deg, #FFC15E, #FF7A1A 48%, #FF5C7A)";
const after = (f: number, at: number, k = 170, d = 13) => (f < at ? 0 : pop(f, at, 30, k, d));
const counts = (s: string) => { const m = /(\d+) bridges? added to hold (\d+) pieces?/.exec(s); return { bridges: Number(m?.[1] ?? 0), pieces: Number(m?.[2] ?? 0) }; };
const MADE = counts(T.make.status), BIG = counts(T.bridges.status);

/* ---------------- the workshop: a cutting mat under window light ---------------- */
const CM = 36;
const grid = [
  `linear-gradient(90deg, rgba(214,236,224,.16) 1.5px, transparent 1.5px)`, `linear-gradient(0deg, rgba(214,236,224,.16) 1.5px, transparent 1.5px)`,
  `linear-gradient(90deg, rgba(214,236,224,.06) 1px, transparent 1px)`, `linear-gradient(0deg, rgba(214,236,224,.06) 1px, transparent 1px)`,
].join(", ");
/** The mat: its 1 cm and 5 cm grid, a 45 degree guide, a rule along the top, and two hard bands of window light raking across. */
const Mat: React.FC<{ f: number; children?: React.ReactNode }> = ({ f, children }) => {
  const drift = f * 0.35;
  return (
    <Ground base={MAT} light="#2A5249" edge="#0C1C19" at="34% 30%" grain={0.11} vignette={0.5}>
      <AbsoluteFill style={{ backgroundImage: grid, backgroundSize: `${CM * 5}px ${CM * 5}px, ${CM * 5}px ${CM * 5}px, ${CM}px ${CM}px, ${CM}px ${CM}px`, backgroundPosition: `${-drift}px ${-drift * 0.4}px` }} />
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {[0, 1].map((k) => <line key={k} x1={-200 + k * 760 - drift} y1={1080} x2={880 + k * 760 - drift} y2={0} stroke="rgba(214,236,224,.12)" strokeWidth={1.5} />)}
        {Array.from({ length: 12 }, (_, i) => <text key={i} x={CM * 5 * i + 8 - (drift % (CM * 5))} y={26} fill="rgba(214,236,224,.32)" fontFamily={MONO} fontSize={15}>{(i * 5 + Math.floor(drift / (CM * 5)) * 5) % 60}</text>)}
      </svg>
      {/* the window light: two crisp bands from the top left */}
      {[[-120, 520], [640, 260]].map(([x, w], k) => (
        <div key={k} style={{ position: "absolute", inset: 0, background: `rgba(255,244,222,${k ? 0.05 : 0.075})`, clipPath: `polygon(${x + f * 0.6}px 0, ${x + w + f * 0.6}px 0, ${x + w - 900 + f * 0.6}px 1080, ${x - 900 + f * 0.6}px 1080)`, filter: "blur(1.5px)" }} />
      ))}
      <AbsoluteFill style={{ background: "linear-gradient(128deg, rgba(255,246,228,.10) 0%, transparent 42%, rgba(0,0,0,.32) 100%)" }} />
      {children}
    </Ground>
  );
};

/* ---------------- type ---------------- */
const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string }> = ({ children, size = 20, color = MUTED }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.08em", textTransform: "uppercase", color }}>{children}</span>
);
/** Two lines rising out of a mask; the second in the workshop's hot orange. */
const Two: React.FC<{ f: number; lines: [string, string]; size: number; from?: number; out?: number }> = ({ f, lines, size, from = 0, out }) => {
  const gone = out === undefined ? 0 : io(f, out, out + 8);
  return (
    <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.03, letterSpacing: "-0.045em", color: CREAM, opacity: 1 - gone }}>
      {lines.map((l, k) => (
        <div key={k} style={{ overflow: "hidden", paddingBottom: size * 0.1 }}>
          <div style={{ transform: `translateY(${(1 - io(f, from + k * 6, from + k * 6 + 18) - gone) * 110}%)`, textShadow: k ? undefined : "0 6px 20px rgba(0,0,0,.45)" }}>
            {k ? <span style={{ backgroundImage: LINE2, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", filter: "drop-shadow(0 6px 16px rgba(0,0,0,.45))" }}>{l}</span> : l}
          </div>
        </div>
      ))}
    </div>
  );
};
const Head: React.FC<{ f: number; kicker: string; lines: [string, string]; from: number; out?: number; size?: number; x?: number; y?: number }> = ({ f, kicker, lines, from, out, size = 60, x = 96, y = 56 }) => (
  <div style={{ position: "absolute", left: x, top: y }}>
    <div style={{ opacity: io(f, from, from + 10) * (out === undefined ? 1 : 1 - io(f, out, out + 6)) }}><Mono size={19} color="#FF9A5C">{kicker}</Mono></div>
    <div style={{ marginTop: 10 }}><Two f={f} lines={lines} size={size} from={from + 3} out={out} /></div>
  </div>
);

/* ---------------- the stencil sheet with tape ---------------- */
// the takes are 1920 x 1080; the sheet shows them at 1240 wide
const VW = 1240, VH = (VW * 9) / 16, PAD = 22;
const Tape: React.FC<{ x: number; y: number; r: number; w?: number }> = ({ x, y, r, w = 150 }) => (
  <div style={{ position: "absolute", left: x - w / 2, top: y - 19, width: w, height: 38, transform: `rotate(${r}deg)`, background: `linear-gradient(180deg, rgba(110,160,235,.94), ${TAPE} 60%, #3E73C4)`, boxShadow: "inset 0 1px 0 rgba(255,255,255,.35), 4px 6px 0 rgba(0,0,0,.16)", clipPath: "polygon(2% 0, 98% 4%, 100% 30%, 97% 62%, 100% 100%, 3% 96%, 0 70%, 2% 38%)" }} />
);
/** A stiff milky stencil sheet: crisp edge, gloss, a long hard shadow down and right from the window, taped at two corners. */
const Sheet: React.FC<{ f: number; w: number; h: number; label?: string; children: React.ReactNode; sheen?: number }> = ({ f, w, h, label, children, sheen = -1 }) => (
  <div style={{ position: "relative", width: w + PAD * 2, height: h + PAD * 2 + (label ? 34 : 0), borderRadius: 5, background: "linear-gradient(162deg, #FFFFFF 0%, #F1F4F1 46%, #DCE3DF 100%)", boxShadow: "inset 0 2px 0 #fff, inset 0 0 0 1px rgba(0,30,20,.14), 42px 52px 0 -8px rgba(4,14,12,.34), 70px 90px 70px rgba(0,0,0,.32), 0 2px 5px rgba(0,0,0,.35)" }}>
    <div style={{ position: "absolute", left: PAD, top: PAD, width: w, height: h, overflow: "hidden", borderRadius: 3, background: "#0b0b0d", boxShadow: "0 0 0 1px rgba(0,0,0,.4)" }}>
      {children}
      {sheen >= 0 && sheen <= 1 && <Sheen p={sheen} strength={0.12} width={18} />}
    </div>
    {/* the sheet's own sheen, crossing slowly */}
    <div style={{ position: "absolute", inset: 0, borderRadius: 5, background: `linear-gradient(115deg, transparent ${18 + f * 0.08}%, rgba(255,255,255,.13) ${21 + f * 0.08}%, transparent ${26 + f * 0.08}%)`, pointerEvents: "none" }} />
    {label && <div style={{ position: "absolute", left: PAD + 2, bottom: 14 }}><Mono size={16} color="rgba(20,40,34,.62)">{label}</Mono></div>}
    <Tape x={18} y={14} r={-38} />
    <Tape x={w + PAD * 2 - 18} y={14} r={38} />
  </div>
);
const Take: React.FC<{ name: string; from?: number; rate?: number }> = ({ name, from = 0, rate = 1 }) => (
  <OffthreadVideo src={staticFile(`rec/real/${name}.mp4`)} trimBefore={from} playbackRate={rate} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
);
/** A glossy dark card on the mat. */
const card = (on: number, dy = 40): React.CSSProperties => ({ position: "relative", borderRadius: 22, background: "linear-gradient(170deg, #2D3330 0%, #181C1B 55%, #0E1110 100%)", boxShadow: "inset 0 1.5px 0 rgba(255,255,255,.18), inset 0 0 0 1px rgba(255,255,255,.07), 26px 32px 0 -6px rgba(4,14,12,.3), 40px 60px 60px rgba(0,0,0,.32)", opacity: Math.min(1, on * 2), transform: `translateY(${(1 - on) * dy}px) scale(${0.94 + 0.06 * on})`, transformOrigin: "left center" });

/* ---------------- 1. the problem ---------------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 125);
  return (
    <Mat f={f}>
      <Push p={p} to={1.06} at="76% 34%">
        <CoinShadow x={1500} y={330} size={250} color="rgba(0,10,8,.55)" />
        <Coin x={1500} y={330} size={250} turn={[0.22 + Math.sin(f / 26) * 0.05, -0.7 + f * 0.012]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 626, opacity: io(f, 2, 12) }}><Mono size={24} color="#FF9A5C">Lumeo · Stencil</Mono></div>
      <div style={{ position: "absolute", left: 96, top: 672 }}><Two f={f} lines={["Cut your logo out as a stencil", "and the middle of every O falls out."]} size={80} from={4} /></div>
    </Mat>
  );
};

/* ---------------- 2. a word under the logo, and the bridges it needs ---------------- */
const MX = 600, MY = 250, K = VW / 1920;
const m = (key: string, click = CLICK) => Math.round((T.make[key] + click - MAKE_FROM) / MAKE_RATE);
const Make: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 230), s = after(f, 0, 120, 16), plan = m("plan");
  return (
    <Mat f={f + 110}>
      <Push p={p} to={1.04} at="64% 60%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: MX, top: MY + (1 - s) * 120, opacity: Math.min(1, s * 1.6), transform: "rotate(-0.6deg)" }}>
            <Sheet f={f} w={VW} h={VH} label="/stencil · the cut plan" sheen={lin(f, 10, 44)}>
              <Take name="make" from={MAKE_FROM} rate={MAKE_RATE} />
              {/* the bridges, ringed where the page drew them, popping one after another */}
              {T.make.rings.map((r, i) => {
                const on = after(f, plan + 4 + i * 4, 260, 11);
                return on > 0 && (
                  <div key={i} style={{ position: "absolute", left: r.x * K - 26, top: r.y * K - 26, width: 52, height: 52, borderRadius: 99, border: `4px solid ${ORANGE}`, transform: `scale(${0.4 + on * 0.8})`, opacity: 1 - lin(f, plan + 34 + i * 4, plan + 52 + i * 4), boxShadow: "0 0 0 2px rgba(0,0,0,.35), inset 0 0 0 2px rgba(0,0,0,.25)" }} />
                );
              })}
            </Sheet>
          </div>
        </Layer>
        <Layer p={p} depth={1.35}>
          <div style={{ position: "absolute", left: 150, top: 470, width: 410 }}>
            {(() => {
              const on = after(f, plan + 8, 190, 13), n = Math.round(Math.min(1, lin(f, plan + 6, plan + 6 + MADE.bridges * 4)) * MADE.bridges);
              return (
                <div style={{ ...card(on), padding: "24px 28px" }}>
                  <Mono size={16}>Added by the page</Mono>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 14, marginTop: 4 }}>
                    <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 104, lineHeight: 1, letterSpacing: "-0.05em", color: ORANGE }}>{n}</div>
                    <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 44, letterSpacing: "-0.03em", color: CREAM }}>bridges</div>
                  </div>
                  <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 23, color: MUTED, marginTop: 6 }}>holding the {MADE.pieces} pieces that would fall out: the middles of D, O, B and A.</div>
                </div>
              );
            })()}
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Type a word under the logo" lines={["It finds every piece", "that would fall out."]} from={4} out={plan - 10} />
      {f >= plan - 10 && <Head f={f} kicker="The cut plan" lines={["Then it adds bridges", "to hold them in."]} from={plan - 8} />}
    </Mat>
  );
};

/* ---------------- 3. how thick, how big ---------------- */
const b = (key: string, click = CLICK) => Math.round((T.bridges[key] + click - BR_FROM) / BR_RATE);
const CHIPS = [["Thin", "2 mm bridges", b("thin")], ["Sturdy", "6 mm bridges", b("sturdy")], ["60 cm wide", `${BIG.bridges} bridges, ${T.files.pages} A4 pages`, b("size")]] as const;
const Bridges: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 180);
  return (
    <Mat f={f + 330}>
      <Push p={p} to={1.04} at="40% 60%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: 96, top: 250, transform: "rotate(0.5deg)" }}><Sheet f={f} w={VW} h={VH} label="/stencil · bridges and size" sheen={lin(f, 8, 40)}><Take name="bridges" from={BR_FROM} rate={BR_RATE} /></Sheet></div>
        </Layer>
        <Layer p={p} depth={1.3} dx={-60}>
          <div style={{ position: "absolute", left: 96 + VW + PAD * 2 + 50, top: 300, width: 400 }}>
            {CHIPS.map(([name, note, at], i) => {
              const on = after(f, at, 210, 13), live = f >= at && (i === CHIPS.length - 1 || f < CHIPS[i + 1][2]);
              return (
                <div key={name} style={{ ...card(on), padding: "18px 24px", marginBottom: 18, boxShadow: `${card(on).boxShadow}${live ? `, inset 0 0 0 2px ${ORANGE}` : ""}` }}>
                  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 42, letterSpacing: "-0.03em", color: live ? ORANGE : CREAM }}>{name}</div>
                  <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 22, color: MUTED }}>{note}</div>
                </div>
              );
            })}
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Bridge width · stencil size" lines={["Thin, normal or sturdy,", "10 to 60 cm wide."]} from={4} />
    </Mat>
  );
};

/* ---------------- 4. the print: the PDF's own A4 pages, taped into one sheet ---------------- */
// the page grid as the PDF tiles it: 4 x 4 portrait A4, each page's printable area 190 x 277 mm, 12 mm overlap
const COLS = 4, ROWS = Math.ceil(T.files.pages / COLS), MM = 0.74, PW = 210 * MM, PH = 297 * MM, GAP = 14, MARG = 10 * MM;
const STEP_X = (190 - 12) * MM, STEP_Y = (277 - 12) * MM;
const GX = 1920 - 110 - (COLS * 210 * MM + (COLS - 1) * GAP), GY = 76;
const Print: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 150), join = after(f, 64, 90, 16);
  const spreadW = COLS * PW + (COLS - 1) * GAP, joinW = (COLS - 1) * STEP_X + PW - 2 * MARG, ox = (spreadW - joinW) / 2;
  return (
    <Mat f={f + 500}>
      <Push p={p} to={1.035} at="72% 50%">
        <Layer p={p} depth={1}>
          {Array.from({ length: T.files.pages }, (_, i) => {
            const col = i % COLS, row = Math.floor(i / COLS), on = after(f, 4 + i * 2.6, 230, 15);
            const sx = col * (PW + GAP), sy = row * (PH + GAP), jx = ox + col * STEP_X - MARG, jy = 16 + row * STEP_Y - MARG;
            const x = sx + (jx - sx) * join, y = sy + (jy - sy) * join, trim = MARG * join;
            return on > 0 && (
              <div key={i} style={{ position: "absolute", left: GX + x, top: GY + y + (1 - on) * -140, width: PW, height: PH, opacity: Math.min(1, on * 2), transform: `rotate(${(1 - join) * ((i * 37) % 7 - 3) * 0.5 + (1 - on) * 8}deg)`, clipPath: `inset(${trim}px ${col === COLS - 1 ? 0 : trim}px ${row === ROWS - 1 ? 0 : trim}px ${trim}px)`, filter: `drop-shadow(${12 - join * 8}px ${16 - join * 10}px 0 rgba(4,14,12,${0.3 - join * 0.12}))` }}>
                <Img src={staticFile(`rec/real/stencil-page-${i + 1}.png`)} style={{ width: "100%", height: "100%", display: "block" }} />
              </div>
            );
          })}
        </Layer>
        <Layer p={p} depth={1.3}>
          <div style={{ position: "absolute", left: 156, top: 560, width: 520 }}>
            <div style={{ ...card(after(f, 30, 190, 14)), padding: "20px 26px" }}>
              <Mono size={16}>The print, as it saved</Mono>
              <div style={{ fontFamily: MONO, fontSize: 21, color: CREAM, marginTop: 8 }}>{T.files.saved.pdf.name}</div>
              <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 23, color: MUTED, marginTop: 4 }}>{T.files.pages} pages · crop marks · 12 mm overlap · page numbers</div>
            </div>
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Print it at home" lines={["Too big for a printer?", `${T.files.pages} A4 pages.`]} from={4} size={68} />
    </Mat>
  );
};

/* ---------------- 5. sprayed on the wall, and the end card ---------------- */
const FILES = [["Cut file", "SVG in mm, for a cutter", T.files.saved.svg.name], ["Print", `PDF, ${T.files.pages} A4 pages`, T.files.saved.pdf.name], ["Wall picture", "PNG, 1920 × 1080", T.files.saved.png.name]] as const;
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 110), s = after(f, 0, 140, 16), spray = lin(f, 6, 34), pill = after(f, 26);
  const CW = 1000, CH = (CW * 9) / 16;
  return (
    <Mat f={f + 640}>
      <Push p={p} to={1.035} at="70% 55%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: 840, top: 340 + (1 - s) * 100, opacity: Math.min(1, s * 1.8), transform: "rotate(-1.4deg)" }}>
            <Sheet f={f} w={CW} h={CH} label="The wall picture, sprayed on brick at real size">
              {/* the picture comes in behind a crisp moving edge, left to right, like a spray pass */}
              <Img src={staticFile(`rec/real/stencil-${T.files.saved.png.name}`)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", clipPath: `inset(0 ${(1 - spray) * 100}% 0 0)` }} />
              {spray < 1 && <div style={{ position: "absolute", top: 0, bottom: 0, left: `calc(${spray * 100}% - 2px)`, width: 4, background: ORANGE, boxShadow: "0 0 0 1px rgba(0,0,0,.3)" }} />}
            </Sheet>
          </div>
        </Layer>
        <CoinShadow x={1420} y={165} size={120} color="rgba(0,10,8,.55)" />
        <Coin x={1420} y={165} size={120} turn={[0.2 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.01]} />
      </Push>
      <div style={{ position: "absolute", left: 96, top: 92 }}><Two f={f} lines={["Cut it. Spray it.", "Nothing falls out."]} size={96} from={4} /></div>
      <div style={{ position: "absolute", left: 104, top: 352, opacity: Math.min(1, pill * 2), transform: `translateY(${(1 - pill) * 24}px) scale(${0.96 + 0.04 * pill})`, transformOrigin: "left center", background: "linear-gradient(172deg, #FFFFFF, #E9EEEA)", boxShadow: "inset 0 1.5px 0 #fff, 22px 28px 0 -6px rgba(4,14,12,.32), 0 2px 5px rgba(0,0,0,.35)", color: "#10201C", fontFamily: DISPLAY, fontWeight: 800, fontSize: 46, letterSpacing: "-0.02em", padding: "18px 40px 22px", borderRadius: 999 }}>lumeo.technology/stencil</div>
      <div style={{ position: "absolute", left: 96, top: 520, width: 660 }}>
        {FILES.map(([name, note], i) => {
          const on = after(f, 34 + i * 6, 200, 14);
          return (
            <div key={name} style={{ ...card(on, 30), display: "flex", alignItems: "center", gap: 18, padding: "14px 22px", marginBottom: 14 }}>
              <div style={{ width: 46, height: 46, borderRadius: 12, background: `linear-gradient(160deg, #FFA055, ${ORANGE})`, boxShadow: "inset 0 1.5px 0 rgba(255,255,255,.5)", display: "flex", alignItems: "center", justifyContent: "center", color: "#1A0F08", fontFamily: TEXT, fontWeight: 800, fontSize: 24 }}>↓</div>
              <div>
                <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 28, letterSpacing: "-0.02em", color: CREAM }}>{name}</div>
                <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 20, color: MUTED }}>{note}</div>
              </div>
            </div>
          );
        })}
      </div>
    </Mat>
  );
};

/** The cut: a blade slices across the frame on a slant, the next shot on its far side, a bright steel edge along the cut. */
const KnifeCut: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame(), t = lin(f, 0, KNIFE), k = first ? 1 : t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
  const tilt = 300, x = -tilt + (1920 + tilt * 2) * k;
  return (
    <AbsoluteFill style={{ clipPath: k >= 1 ? undefined : `polygon(0 0, ${x + tilt}px 0, ${x - tilt}px 1080px, 0 1080px)` }}>
      {children}
      {k < 1 && (
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          <line x1={x + tilt} y1={0} x2={x - tilt} y2={1080} stroke="rgba(255,255,255,.95)" strokeWidth={3} />
          <line x1={x + tilt - 7} y1={0} x2={x - tilt - 7} y2={1080} stroke={ORANGE} strokeWidth={2} opacity={0.9} />
        </svg>
      )}
    </AbsoluteFill>
  );
};

const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Make key="m" />, <Bridges key="b" />, <Print key="p" />, <End key="e" />];
export const RealStencilFilm: React.FC = () => (
  <AbsoluteFill style={{ background: MAT, overflow: "hidden" }}>
    {SHOTS.map((shot, i) => {
      const len = (STENCIL_CUTS[i + 1] ?? STENCIL_FRAMES) - STENCIL_CUTS[i] + (i < SHOTS.length - 1 ? KNIFE : 0);
      return <Sequence key={i} from={STENCIL_CUTS[i]} durationInFrames={len}><KnifeCut first={i === 0}>{shot}</KnifeCut></Sequence>;
    })}
    <Audio src={staticFile("audio/lumeo-real-stencil.wav")} />
  </AbsoluteFill>
);
