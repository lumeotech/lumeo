import React from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY, MONO, TEXT, io } from "./Ad";
import { CoinShadow, Ground, Layer, lift, pop, Push, Sheen, TopLight } from "./Finish";
import { Coin, Lines, lin } from "./RealShared";
import T from "./real-embroider-takes.json";

/**
 * Embroider your logo (/embroider), from real takes of the page (scripts/record-real-embroider.mjs): a made-up kit's
 * logo (Fenwick: an F whose two arms are gold and whose lower arm ends in a rust knot) stitched on a cap front, then a
 * hoodie chest and a 75 mm patch, each with the stitch count and run time the page gave, and the cap's .DST saved and
 * read back. 25 s at 30 frames a second.
 * Its look is "atelier": a dark cotton twill lit by one warm studio light from the upper left, with a crisp light slash
 * across it; macro satin columns of glossy thread that draw themselves in under a needle; the recording in a brass clamp
 * frame with thumb screws; woven garment labels and an embroidery machine's amber readout beside it; a slow push with
 * parallax and springs; and every cut is a seam sewn across the frame with the next shot on the far side of it.
 * The glossy coin is the only 3D. The counts, sizes and header fields are the ones the page gave for this kit.
 * No CA, prices or charts.
 */
export const EMB_FRAMES = 750;
export const EMB_CUTS = [0, 105, 290, 475, 620];
const SEAM = 18;
// a mark is logged as the pointer sets off; the click lands this many frames of the take later
export const CLICK = 22;
export const SIZE_RATE = 0.97, FILE_RATE = 0.86;
const CREAM = "#F4ECDF", MUTED = "rgba(244,236,223,.62)", GOLD = "#E8A33D", RUST = "#C2412D", AMBER = "#FFB54A", TINT = "rgba(0,0,0,.6)";
const THREADS = ["#F3EDE2", GOLD, RUST];
const after = (f: number, at: number, k = 170, d = 13) => (f < at ? 0 : pop(f, at, 30, k, d));

/* ---------------- the cloth ---------------- */
const TWILL = "repeating-linear-gradient(135deg, rgba(255,230,200,.055) 0 2px, rgba(0,0,0,.18) 2px 5px, rgba(255,230,200,.02) 5px 7px)";
const WEFT = "repeating-linear-gradient(45deg, rgba(0,0,0,.08) 0 1px, transparent 1px 9px)";
/** Dark cotton twill under one warm light from the upper left, with a crisp slash of light across it. */
const Cloth: React.FC<{ at?: string; slash?: number; children?: React.ReactNode }> = ({ at = "22% 16%", slash = 0, children }) => (
  <Ground base="#1A1310" light="#4B3826" edge="#060404" at={at} pattern={`${TWILL}, ${WEFT}`} patternSize="7px 7px, 9px 9px" grain={0.07} vignette={0.55}>
    {/* the light through a studio window: one hard-edged band, no glow */}
    <div style={{ position: "absolute", inset: 0, background: `linear-gradient(118deg, transparent ${18 + slash}%, rgba(255,214,164,.055) ${18.4 + slash}%, rgba(255,214,164,.035) ${33 + slash}%, transparent ${33.4 + slash}%)` }} />
    {children}
  </Ground>
);

/* ---------------- glossy thread ---------------- */
type P = [number, number];
const bez = (a: P, b: P, c: P, d: P, t: number): P => {
  const u = 1 - t;
  return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]];
};
const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1)));
  return `rgb(${c.join(",")})`;
};
/**
 * A satin column: glossy stitches laid across a curve, each with a dark core shadow, its thread body and a highlight
 * toward the light; `p` is how far the needle has come along it (0 to 1), and the needle rides at the newest stitch.
 */
const Satin: React.FC<{ curve: [P, P, P, P]; width: number; color: string; p: number; n?: number; needle?: boolean; f?: number }> = ({ curve, width, color, p, n = 220, needle = true, f = 0 }) => {
  const shown = Math.floor(n * p), dark = shade(color, 0.42), lite = shade(color, 1.55);
  const st: React.ReactNode[] = [];
  let tip: P | null = null;
  for (let i = 0; i < shown; i++) {
    const t = i / (n - 1), c = bez(...curve, t), c2 = bez(...curve, Math.min(1, t + 0.002)), c1 = bez(...curve, Math.max(0, t - 0.002));
    const tx = c2[0] - c1[0], ty = c2[1] - c1[1], l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l, sx = (tx / l) * width * 0.18, sy = (ty / l) * width * 0.18;
    const w = width / 2, a: P = [c[0] - nx * w - sx, c[1] - ny * w - sy], b: P = [c[0] + nx * w + sx, c[1] + ny * w + sy];
    st.push(
      <g key={i}>
        <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={dark} strokeWidth={5.2} strokeLinecap="round" />
        <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={3.6} strokeLinecap="round" />
        <line x1={a[0] + (b[0] - a[0]) * 0.18} y1={a[1] + (b[1] - a[1]) * 0.18 - 0.9} x2={a[0] + (b[0] - a[0]) * 0.62} y2={a[1] + (b[1] - a[1]) * 0.62 - 0.9} stroke={lite} strokeWidth={1.2} strokeLinecap="round" opacity={0.85} />
      </g>,
    );
    if (i === shown - 1) tip = b;
  }
  const bob = Math.abs(Math.sin(f * 1.4)) * 26;
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible", filter: "drop-shadow(0 3px 3px rgba(0,0,0,.55))" }}>
      {st}
      {needle && tip && p < 1 && (
        <g transform={`translate(${tip[0]}, ${tip[1] - 150 + bob})`}>
          <rect x={-3} y={0} width={6} height={150} rx={3} fill="url(#steel)" />
          <ellipse cx={0} cy={22} rx={1.4} ry={8} fill="#1A1310" />
          <defs><linearGradient id="steel" x1="0" x2="1"><stop offset="0" stopColor="#6E7378" /><stop offset=".45" stopColor="#FFFFFF" /><stop offset="1" stopColor="#4A4E52" /></linearGradient></defs>
        </g>
      )}
    </svg>
  );
};
/** A short satin bar for a thread swatch: slanted glossy stitches in CSS. */
const SatinBar: React.FC<{ color: string; w: number; h?: number }> = ({ color, w, h = 26 }) => (
  <div style={{ width: w, height: h, borderRadius: 6, background: `repeating-linear-gradient(72deg, ${shade(color, 0.5)} 0 1px, ${color} 1px 3px, ${shade(color, 1.45)} 3px 4px, ${color} 4px 5.5px)`, boxShadow: `inset 0 1px 0 ${shade(color, 1.6)}, inset 0 -2px 3px rgba(0,0,0,.35), 0 3px 6px rgba(0,0,0,.5)` }} />
);

/* ---------------- type ---------------- */
const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string }> = ({ children, size = 20, color = MUTED }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.08em", textTransform: "uppercase", color }}>{children}</span>
);
const Head: React.FC<{ f: number; kicker: string; lines: [string, string]; from: number; out?: number; size?: number }> = ({ f, kicker, lines, from, out, size = 60 }) => (
  <div style={{ position: "absolute", left: 96, top: 52 }}>
    <div style={{ opacity: io(f, from, from + 10) * (out === undefined ? 1 : 1 - io(f, out, out + 6)) }}><Mono size={20} color={GOLD}>{kicker}</Mono></div>
    <div style={{ marginTop: 10 }}><Lines f={f} lines={lines} size={size} from={from + 3} out={out} color={CREAM} /></div>
  </div>
);

/* ---------------- the brass clamp frame ---------------- */
const SW = 1260, SH = (SW * 9) / 16, RIM = 8, BAR = 46;
const WIN = { w: SW + RIM * 2, h: SH + RIM * 2 + BAR };
const BRASS = "linear-gradient(155deg, #FBEBC2 0%, #B98C47 26%, #F4DA9C 50%, #7C5826 76%, #DDB774 100%)";
const Screw: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <div style={{ position: "absolute", left: x - 17, top: y - 17, width: 34, height: 34, borderRadius: 99, background: "radial-gradient(circle at 35% 30%, #FFF4D6 0%, #D7AE62 38%, #7A5524 100%)", boxShadow: "0 3px 6px rgba(0,0,0,.6), inset 0 0 0 1px rgba(0,0,0,.25)" }}>
    <div style={{ position: "absolute", left: 6, right: 6, top: 15.5, height: 3, borderRadius: 2, background: "rgba(60,38,12,.75)", transform: "rotate(-30deg)" }} />
  </div>
);
const Frame: React.FC<{ children: React.ReactNode; sheen?: number }> = ({ children, sheen = -1 }) => (
  <div style={{ position: "relative", width: WIN.w, height: WIN.h, borderRadius: 22, padding: RIM, background: BRASS, boxShadow: `inset 0 1.5px 0 rgba(255,250,230,.8), inset 0 -2px 0 rgba(60,36,10,.6), ${lift(TINT, 1.1)}` }}>
    <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 15, overflow: "hidden", background: "linear-gradient(172deg, #2A221C 0%, #15110E 40%, #0B0908 100%)", boxShadow: "inset 0 1px 0 rgba(255,236,200,.2)" }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: BAR, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ padding: "6px 22px", borderRadius: 99, background: "rgba(0,0,0,.4)", boxShadow: "inset 0 1px 2px rgba(0,0,0,.6), inset 0 0 0 1px rgba(255,220,170,.1)", fontFamily: MONO, fontSize: 17, color: "rgba(244,236,223,.78)", letterSpacing: "0.02em" }}>lumeo.technology/embroider</div>
      </div>
      <div style={{ position: "absolute", left: 0, top: BAR, width: SW, height: SH, overflow: "hidden", background: "#0b0b0d" }}>
        {children}
        {sheen >= 0 && sheen <= 1 && <Sheen p={sheen} strength={0.1} width={18} />}
      </div>
    </div>
    <Screw x={-4} y={WIN.h * 0.3} /><Screw x={-4} y={WIN.h * 0.7} /><Screw x={WIN.w + 4} y={WIN.h * 0.3} /><Screw x={WIN.w + 4} y={WIN.h * 0.7} />
  </div>
);
const Take: React.FC<{ name: string; from?: number; rate?: number }> = ({ name, from = 0, rate = 1 }) => (
  <OffthreadVideo src={staticFile(`rec/real/${name}.mp4`)} trimBefore={from} playbackRate={rate} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
);

/* ---------------- cards ---------------- */
const card = (rim = "rgba(232,163,61,.3)"): React.CSSProperties => ({
  borderRadius: 22, background: "linear-gradient(170deg, #31271F 0%, #1B1511 45%, #0F0C0A 100%)",
  boxShadow: `inset 0 1.5px 0 rgba(255,236,206,.26), inset 0 0 0 1px ${rim}, ${lift(TINT, 0.7)}`, overflow: "hidden",
});
/** The machine's readout: black glass, amber segments, a faint scanline. */
const lcd: React.CSSProperties = {
  borderRadius: 18, background: "linear-gradient(180deg, #120C06 0%, #070503 100%)",
  boxShadow: `inset 0 2px 8px rgba(0,0,0,.9), inset 0 0 0 1px rgba(255,181,74,.22), 0 0 0 6px #1E1712, 0 0 0 7px rgba(255,230,190,.14), ${lift(TINT, 0.7)}`,
};
const Scan: React.FC = () => <div style={{ position: "absolute", inset: 0, borderRadius: 18, background: "repeating-linear-gradient(180deg, rgba(255,181,74,.035) 0 2px, transparent 2px 4px)", pointerEvents: "none" }} />;
const glow = (c = AMBER) => `0 0 12px ${c}66`;
/** A woven garment label: cream cloth with a fine weave, a running stitch around it, folded ends in shadow. */
const Label: React.FC<{ on: boolean; lit: number; children: React.ReactNode }> = ({ on, lit, children }) => (
  <div style={{ position: "relative", padding: "18px 26px 18px", borderRadius: 6, background: `repeating-linear-gradient(0deg, rgba(90,60,30,.06) 0 1px, transparent 1px 3px), repeating-linear-gradient(90deg, rgba(90,60,30,.05) 0 1px, transparent 1px 3px), linear-gradient(170deg, #FBF5EA 0%, #EFE5D4 60%, #E2D5BF 100%)`, boxShadow: `inset 0 1.5px 0 #fff, inset 10px 0 12px -10px rgba(80,50,20,.35), inset -10px 0 12px -10px rgba(80,50,20,.35), ${lift(TINT, on ? 0.8 : 0.5)}`, filter: on ? "none" : "brightness(.72) saturate(.85)", transform: `translateX(${-lit * 14}px) scale(${on ? 1 + 0.03 * lit : 0.97})`, transformOrigin: "left center" }}>
    <div style={{ position: "absolute", inset: 7, borderRadius: 3, border: `2px dashed ${on ? RUST : "rgba(120,90,60,.45)"}`, pointerEvents: "none" }} />
    {children}
  </div>
);

/* ---------------- 1. the problem ---------------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 120);
  return (
    <Cloth at="70% 26%" slash={f * 0.05}>
      <Layer p={p} depth={0.5} dx={-30}>
        <Satin curve={[[-60, 990], [520, 860], [1100, 1100], [1980, 900]]} width={58} color={GOLD} p={io(f, 2, 92)} f={f} n={240} />
        <Satin curve={[[-60, 1050], [600, 940], [1200, 1160], [1980, 990]]} width={30} color={RUST} p={io(f, 20, 100)} needle={false} n={200} />
      </Layer>
      <Push p={p} to={1.06} at="78% 34%">
        <CoinShadow x={1590} y={360} size={230} color="rgba(0,0,0,.7)" />
        <Coin x={1590} y={360} size={230} turn={[0.24 + Math.sin(f / 26) * 0.05, -0.8 + f * 0.012]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 352, opacity: io(f, 2, 12) }}><Mono size={24} color={GOLD}>Lumeo · embroider your logo</Mono></div>
      <div style={{ position: "absolute", left: 96, top: 398 }}><Lines f={f} lines={["The shop wants a .DST file.", "Your logo is a PNG."]} size={88} from={4} color={CREAM} /></div>
    </Cloth>
  );
};

/* ---------------- 2. the cap ---------------- */
const RX = 560, RY = 262;
const CAP = { look: T.cap.look, count: T.cap.count, stats: T.cap.stats };
const Cap: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 200), win = after(f, 0, 120, 16);
  const thr = after(f, 14, 170, 14), cnt = after(f, CAP.count + 8, 190, 13), run = after(f, CAP.stats + 14, 190, 13);
  const n = Math.round(1982 * io(f, CAP.count + 8, CAP.count + 34));
  return (
    <Cloth at="60% 30%" slash={f * 0.03}>
      <Push p={p} to={1.04} at="40% 60%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: RX, top: RY + (1 - win) * 120, opacity: Math.min(1, win * 1.6) }}>
            <Frame sheen={lin(f, 10, 44)}><Take name="emb-cap" /></Frame>
          </div>
        </Layer>
        <Layer p={p} depth={1.35}>
          <div style={{ position: "absolute", left: 96, top: 300, width: 400, padding: "22px 26px 24px", ...card(), opacity: Math.min(1, thr * 2), transform: `translateX(${(1 - thr) * -70}px)` }}>
            <TopLight strength={0.08} />
            <Mono size={16}>Threads · in sewing order</Mono>
            {THREADS.map((c, i) => (
              <div key={c} style={{ marginTop: 16, display: "flex", alignItems: "center", gap: 16, opacity: io(f, 22 + i * 6, 32 + i * 6) }}>
                <div style={{ fontFamily: MONO, fontSize: 18, color: MUTED, width: 16 }}>{i + 1}</div>
                <SatinBar color={c} w={190} />
                <div style={{ fontFamily: MONO, fontSize: 18, color: CREAM }}>{c}</div>
              </div>
            ))}
          </div>
          <div style={{ position: "absolute", left: 96, top: 560, width: 400, padding: "22px 28px 26px", ...lcd, opacity: Math.min(1, cnt * 2), transform: `translateX(${(1 - cnt) * -70}px)` }}>
            <Scan />
            <Mono size={16} color="rgba(255,181,74,.7)">Stitches · cap front</Mono>
            <div style={{ marginTop: 6, fontFamily: MONO, fontWeight: 500, fontSize: 76, letterSpacing: "0.02em", color: AMBER, textShadow: glow() }}>{n.toLocaleString("en-US")}</div>
            <div style={{ marginTop: 10, opacity: Math.min(1, run * 2), transform: `translateY(${(1 - run) * 12}px)` }}>
              <Mono size={16} color="rgba(255,181,74,.7)">Run time · 800 a minute</Mono>
              <div style={{ marginTop: 6, fontFamily: MONO, fontSize: 34, color: AMBER, textShadow: glow() }}>{T.stats.cap["Run time"].replace("About", "about")}</div>
            </div>
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Kit Fenwick · cap front" lines={["Your kit's logo,", "in thread on a cap."]} from={4} />
    </Cloth>
  );
};

/* ---------------- 3. chest and patch ---------------- */
const SX = 112;
const SIZES = [
  { key: "cap", name: "Cap front", at: -1 },
  { key: "chest", name: "Chest", at: Math.round((T.sizes.Chest + CLICK) / SIZE_RATE) },
  { key: "patch", name: "Patch", at: Math.round((T.sizes.Patch + CLICK) / SIZE_RATE) },
] as const;
const Sizes: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 200);
  const now = SIZES.reduce((k, s, i) => (i && f >= s.at + 2 ? i : k), 0);
  return (
    <Cloth at="34% 30%" slash={f * 0.03 + 8}>
      <Push p={p} to={1.04} at="40% 60%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: SX, top: RY }}><Frame sheen={lin(f, 8, 40)}><Take name="emb-sizes" rate={SIZE_RATE} /></Frame></div>
        </Layer>
        <Layer p={p} depth={1.3} dx={-60}>
          <div style={{ position: "absolute", left: SX + WIN.w + 52, top: RY + 30, width: 1920 - (SX + WIN.w + 52) - 50 }}>
            {SIZES.map((s, i) => {
              const st = (T.stats as Record<string, Record<string, string>>)[s.key], on = after(f, 4 + i * 5, 190, 14), act = i === now;
              const lit = act ? after(f, i ? s.at + 2 : 0, 260, 14) : 0;
              return (
                <div key={s.key} style={{ marginBottom: 22, opacity: Math.min(1, on * 2), transform: `translateX(${(1 - on) * 80}px)` }}>
                  <Label on={act} lit={lit}>
                    <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 32, letterSpacing: "-0.03em", color: "#1B130E" }}>{s.name}</div>
                    <div style={{ marginTop: 4, fontFamily: MONO, fontSize: 17, color: act ? "#7A2414" : "#6B5A48" }}>{st.Stitches} stitches</div>
                    <div style={{ marginTop: 2, fontFamily: MONO, fontSize: 17, color: "#6B5A48" }}>{st["Run time"].replace("About", "about")} · {st.Size}</div>
                  </Label>
                </div>
              );
            })}
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Same logo · three sizes" lines={["Chest or a patch,", "stitched again for each."]} from={6} />
    </Cloth>
  );
};

/* ---------------- 4. the machine file ---------------- */
export const FILE_AT = { dst: Math.round((T.file.dst + CLICK) / FILE_RATE), png: Math.round((T.file.png + CLICK) / FILE_RATE) };
const ROWS: [string, string, string][] = [
  ["LA", T.dst.label, "label"],
  ["ST", String(T.dst.ST), "records"],
  ["CO", String(T.dst.CO), "color changes"],
  ["±X", `${T.dst["+X"]} / ${T.dst["-X"]}`, "tenths of a mm"],
  ["±Y", `${T.dst["+Y"]} / ${T.dst["-Y"]}`, "tenths of a mm"],
];
const File: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 140), box = after(f, FILE_AT.dst + 3, 200, 14), png = after(f, FILE_AT.png + 3, 200, 14);
  return (
    <Cloth at="62% 30%" slash={f * 0.03 + 16}>
      <Push p={p} to={1.035} at="60% 70%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: RX, top: RY }}><Frame sheen={lin(f, 6, 36)}><Take name="emb-file" rate={FILE_RATE} /></Frame></div>
        </Layer>
        <Layer p={p} depth={1.35}>
          <div style={{ position: "absolute", left: 96, top: 296, width: 410, padding: "22px 26px 24px", ...lcd, opacity: Math.min(1, box * 2), transform: `translate(${(1 - box) * 200}px, ${(1 - box) * 40}px) scale(${0.88 + 0.12 * box})` }}>
            <Scan />
            <div style={{ fontFamily: MONO, fontSize: 21, color: AMBER, textShadow: glow() }}>{T.dst.name}</div>
            <div style={{ marginTop: 4 }}><Mono size={15} color="rgba(255,181,74,.62)">{T.dst.bytes.toLocaleString("en-US")} bytes · Tajima DST</Mono></div>
            <div style={{ marginTop: 14, borderTop: "1px solid rgba(255,181,74,.18)" }} />
            {ROWS.map(([k, v, note], i) => (
              <div key={k} style={{ marginTop: 12, display: "flex", alignItems: "baseline", gap: 14, opacity: io(f, FILE_AT.dst + 10 + i * 5, FILE_AT.dst + 14 + i * 5) }}>
                <div style={{ width: 40, fontFamily: MONO, fontSize: 20, color: "rgba(255,181,74,.62)" }}>{k}</div>
                <div style={{ fontFamily: MONO, fontSize: 26, color: AMBER, textShadow: glow() }}>{v}</div>
                <div style={{ fontFamily: TEXT, fontSize: 17, color: "rgba(255,206,140,.55)" }}>{note}</div>
              </div>
            ))}
          </div>
          <div style={{ position: "absolute", left: 96, top: 742, width: 410, padding: "18px 24px", ...card(), opacity: Math.min(1, png * 2), transform: `translate(${(1 - png) * 200}px, ${(1 - png) * 40}px)` }}>
            <TopLight strength={0.08} />
            <Mono size={15}>The preview, as a PNG</Mono>
            <div style={{ marginTop: 8, fontFamily: MONO, fontSize: 19, color: CREAM }}>{T.png.name}</div>
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Saved from the page" lines={["The .DST file", "for the shop's machine."]} from={6} />
    </Cloth>
  );
};

/* ---------------- 5. the end card ---------------- */
const STILLS = [["cap", "Cap front"], ["chest", "Chest"], ["patch", "Patch"]] as const;
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 120), pill = after(f, 22);
  return (
    <Cloth at="72% 24%" slash={f * 0.04 + 4}>
      <Push p={p} to={1.04} at="78% 30%">
        <CoinShadow x={1600} y={290} size={200} color="rgba(0,0,0,.7)" />
        <Coin x={1600} y={290} size={200} turn={[0.2 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.01]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 110, opacity: io(f, 4, 14) }}><Mono size={24} color={GOLD}>Cap front · chest · 75 mm patch</Mono></div>
      <div style={{ position: "absolute", left: 96, top: 156 }}><Lines f={f} lines={["Your logo,", "in thread."]} size={118} from={6} color={CREAM} /></div>
      <div style={{ position: "absolute", left: 104, top: 448, opacity: Math.min(1, pill * 2), transform: `translateY(${(1 - pill) * 24}px) scale(${0.96 + 0.04 * pill})`, transformOrigin: "left center", background: "linear-gradient(180deg, #FFFFFF, #EDE4D4)", boxShadow: `inset 0 1.5px 0 #fff, ${lift(TINT, 0.6)}`, color: "#140E0A", fontFamily: DISPLAY, fontWeight: 800, fontSize: 52, letterSpacing: "-0.02em", padding: "20px 46px 24px", borderRadius: 999 }}>lumeo.technology/embroider</div>
      <div style={{ position: "absolute", left: 96, top: 620, display: "flex", gap: 30 }}>
        {STILLS.map(([file, name], i) => {
          const on = after(f, 10 + i * 4, 170, 14);
          return (
            <div key={file} style={{ opacity: Math.min(1, on * 2), transform: `translateY(${(1 - on) * 90 - f * 0.1 * (i % 2 ? 1 : 0.6)}px)` }}>
            <div style={{ position: "relative", width: 520, height: 380, borderRadius: 16, overflow: "hidden", boxShadow: `0 0 0 6px #2A2019, 0 0 0 7px rgba(255,230,190,.16), ${lift(TINT, 0.6)}` }}>
              <Img src={staticFile(`rec/real/emb-still-${file}.png`)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transform: "scale(1.12)", transformOrigin: "50% 35%" }} />
              <TopLight strength={0.1} />
              <Sheen p={lin(f, 20 + i * 5, 50 + i * 5)} strength={0.1} width={20} />
              </div>
            <div style={{ marginTop: 18, marginLeft: 4 }}><Mono size={16} color="rgba(244,236,223,.82)">{name} · {(T.stats as Record<string, Record<string, string>>)[file].Stitches} stitches</Mono></div>
            </div>
          );
        })}
      </div>
    </Cloth>
  );
};

/** The cut: a seam is sewn across the frame on a slant; the next shot is on the far side of it. */
const SeamCut: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame(), t = lin(f, 0, SEAM), k = first ? 1 : t * t * (3 - 2 * t), e = -420 + k * 2760, lean = 260;
  if (k >= 1) return <AbsoluteFill>{children}</AbsoluteFill>;
  const top = e + lean, bot = e - lean;
  return (
    <AbsoluteFill style={{ clipPath: `polygon(0 0, ${top}px 0, ${bot}px 1080px, 0 1080px)` }}>
      {children}
      {/* the turned-under edge, then two rows of glossy running stitches along it */}
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <line x1={top} y1={0} x2={bot} y2={1080} stroke="rgba(0,0,0,.55)" strokeWidth={26} />
        <line x1={top - 4} y1={0} x2={bot - 4} y2={1080} stroke="#3A2A1E" strokeWidth={10} />
        {[[-26, GOLD, 0], [-48, RUST, 11]].map(([o, c, off]) => (
          <g key={String(c)} transform={`translate(${o as number}, 0)`}>
            <line x1={top} y1={0} x2={bot} y2={1080} stroke={shade(c as string, 0.4)} strokeWidth={7} strokeDasharray="24 12" strokeDashoffset={off as number} strokeLinecap="round" />
            <line x1={top} y1={0} x2={bot} y2={1080} stroke={c as string} strokeWidth={5} strokeDasharray="24 12" strokeDashoffset={off as number} strokeLinecap="round" />
            <line x1={top - 1} y1={-1} x2={bot - 1} y2={1079} stroke={shade(c as string, 1.6)} strokeWidth={1.4} strokeDasharray="12 24" strokeDashoffset={(off as number) - 4} strokeLinecap="round" opacity={0.9} />
          </g>
        ))}
      </svg>
    </AbsoluteFill>
  );
};

const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Cap key="c" />, <Sizes key="s" />, <File key="f" />, <End key="e" />];
export const RealEmbroiderFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#060404", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => {
      const len = (EMB_CUTS[i + 1] ?? EMB_FRAMES) - EMB_CUTS[i] + (i < SHOTS.length - 1 ? SEAM : 0);
      return <Sequence key={i} from={EMB_CUTS[i]} durationInFrames={len}><SeamCut first={i === 0}>{shot}</SeamCut></Sequence>;
    })}
    <Audio src={staticFile("audio/lumeo-real-embroider.wav")} />
  </AbsoluteFill>
);
