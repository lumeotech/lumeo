import React, { useMemo } from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion";
import { FORMATS } from "../../src/lib/formats.ts";
import { planLayouts } from "../../src/lib/layout.ts";
import { parseAnnouncement } from "../../src/lib/parse.ts";
import { Burst, C, DISPLAY, MONO, TEXT } from "./Ad";
import { Decode, GatherMark, INK, Label, Pill, PixelGrid, PixelWipe, SOFT, clamp01 } from "./Pixel";
import { Post, starter } from "./RecapMotion";

/**
 * The comparison post as motion graphics in the pixel look on warm paper (as Update40Pixel and Update42Pixel). A split
 * screen: on the left a made-up design canvas where a logo is nudged by hand, colours are picked by eye and a figure is
 * retyped wrong while a clock runs toward two hours; on the right one sentence is typed, the Midnight sample kit locks
 * its logo, colours and fonts, and the site's own engine draws the post, keeps the figures as typed and runs its seven
 * checks (the kit carries own rules, so the seventh is real). No measured time is claimed for the Lumeo side.
 * Render with the site config:
 * npx remotion render src/index-comparison.tsx Comparison ../brand/video/lumeo-comparison.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const SHADOW = "0 30px 70px -30px rgba(40,25,15,.38), 0 0 0 1px rgba(20,18,17,.08)";
const RED = "#D8372B";
const GREEN = "#1FA971";
const WIPE = 735;
export const COMPARISON_FRAMES = 900;

const LINE = "Mainnet is live: 12,480 wallets and 3 new chains";
const WRONG = "12,840";
const KIT = (() => {
  const k = starter("midnight");
  return { ...k, rules: { ...k.rules, own: { banned: ["moon", "guaranteed"], disclaimer: "", handle: "", minLogo: 0 } } };
})();
const POST_FORMAT = FORMATS.find((x) => x.id === "post-16x9")!;

const up = (f: number, at: number, len = 16) => clamp01((f - at) / len);
const rise = (p: number): React.CSSProperties => ({ opacity: p, transform: `translateY(${(1 - p) * 24}px)` });
const typed = (f: number, at: number, text: string, per = 1.5) => text.slice(0, Math.max(0, Math.min(text.length, Math.floor((f - at) / per))));
const blink = (f: number) => Math.floor(f / 8) % 2 === 0;
const Caret: React.FC<{ on: boolean; h?: number }> = ({ on, h = 30 }) => <span style={{ display: "inline-block", width: 3, height: h, margin: "0 -5px 0 2px", verticalAlign: -h * 0.18, background: on ? C.ember : "transparent" }} />;

const Lock: React.FC<{ shut: number; size?: number }> = ({ shut, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
    <path d={`M8 11 V${7 - (1 - shut) * 3} a4 4 0 0 1 8 0 V${11 - (1 - shut) * 4}`} fill="none" stroke={shut > 0.5 ? C.ember : SOFT} strokeWidth={2.4} strokeLinecap="round" />
    <rect x={5} y={11} width={14} height={10} rx={2.5} fill={shut > 0.5 ? C.ember : SOFT} />
  </svg>
);

const Tick: React.FC<{ on: number; size?: number; color?: string }> = ({ on, size = 22, color = GREEN }) => (
  <span style={{ width: size, height: size, borderRadius: size * 0.28, flexShrink: 0, background: on > 0.5 ? color : "rgba(20,18,17,.08)", display: "inline-grid", placeItems: "center" }}>
    {on > 0.5 && <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 16 16"><path d="M3 8.5 L6.5 12 L13 4.5" fill="none" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" /></svg>}
  </span>
);

/** A plain arrow pointer, drawn here. */
const Cursor: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <svg width={28} height={34} viewBox="0 0 28 34" style={{ position: "absolute", left: x, top: y, filter: "drop-shadow(0 3px 4px rgba(0,0,0,.25))" }}>
    <path d="M2 2 L2 26 L8.5 20 L13 31 L17.5 29 L13 18.5 L22 18.5 Z" fill="#fff" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
  </svg>
);

// ---------- the column titles and the clock ----------

const Titles: React.FC = () => {
  const f = useCurrentFrame();
  const mins = 118 * Math.pow(clamp01(f / 700), 1.25);
  const h = Math.floor(mins / 60), m = Math.floor(mins % 60);
  const tab: React.CSSProperties = { display: "flex", alignItems: "center", gap: 10, fontFamily: MONO, fontSize: 22, padding: "8px 18px", borderRadius: 12 };
  return (
    <>
      <div style={{ position: "absolute", left: 90, top: 64, ...tab, color: SOFT, background: "#F5F2EC", boxShadow: "0 0 0 1.5px rgba(20,18,17,.14)" }}>Before an announcement</div>
      <div style={{ position: "absolute", left: 1010, top: 64, ...tab, color: INK, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(255,107,53,.55)", paddingLeft: 12 }}><Burst size={24} />One sentence in Lumeo</div>
      {/* The clock on the manual side. */}
      <div style={{ position: "absolute", left: 620, top: 52, display: "flex", alignItems: "center", gap: 16 }}>
        <svg width={64} height={64} viewBox="0 0 64 64">
          <circle cx={32} cy={32} r={27} fill="#FFFFFF" stroke="rgba(20,18,17,.14)" strokeWidth={6} />
          <circle cx={32} cy={32} r={27} fill="none" stroke={RED} strokeWidth={6} strokeLinecap="round" pathLength={1000} strokeDasharray={`${(mins / 120) * 1000} 1000`} transform="rotate(-90 32 32)" />
          <line x1={32} y1={32} x2={32 + 14 * Math.sin((mins / 60) * 2 * Math.PI)} y2={32 - 14 * Math.cos((mins / 60) * 2 * Math.PI)} stroke={INK} strokeWidth={3} strokeLinecap="round" />
          <circle cx={32} cy={32} r={3} fill={INK} />
        </svg>
        <div>
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 46, letterSpacing: "-0.03em", color: INK, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{h}:{String(m).padStart(2, "0")}</div>
          <div style={{ fontFamily: MONO, fontSize: 15, letterSpacing: "0.18em", color: SOFT, marginTop: 4 }}>H : MIN</div>
        </div>
      </div>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        <line x1={960} y1={60} x2={960} y2={880} stroke={INK} strokeWidth={2} strokeDasharray="8 10" opacity={0.3} />
      </svg>
    </>
  );
};

// ---------- left: the canvas by hand ----------

const PICKS: [number, string][] = [[290, "#44D19B"], [330, "#36E59A"], [370, "#4FD8A0"]];
const FILES = ["announcement-v3.png", "announcement-v4-final.png", "announcement-final-2.png", "announcement-FINAL-use-this.png"];

const Manual: React.FC = () => {
  const f = useCurrentFrame();
  // The logo wanders while it is dragged, never quite settling, and is a bit stretched and soft.
  const drag = f < 260 ? f : 260;
  const lx = 40 + 26 * Math.sin(drag / 23) + 9 * Math.sin(drag / 7.3);
  const ly = 30 + 14 * Math.cos(drag / 19) + 5 * Math.sin(drag / 5.1);
  const ls = 62 + 10 * Math.sin(drag / 31);
  const pick = PICKS.filter(([at]) => f >= at + 10).length;
  const accent = pick ? PICKS[pick - 1][1] : "#3DDC97";
  // The figure: deleted then retyped wrong, from 405.
  const del = Math.min(6, Math.max(0, Math.floor((f - 405) / 3)));
  const re = f >= 425 ? WRONG.slice(0, Math.min(6, Math.floor((f - 425) / 4))) : "";
  const fig = f < 405 ? "12,480" : "12,480".slice(0, 6 - del) + re;
  const wrong = up(f, 450, 10);
  const files = FILES.filter((_, i) => f >= 520 + i * 40).length;
  const cursor = f < 262 ? [140 + 76 + lx + ls * 0.8, 98 + 60 + ly + ls * 0.7] : f < 400 ? [140 + 600 + 30, 150 + 120 + (pick ? pick - 1 : 0) * 48] : [140 + 330, 150 + 450];
  const art = { x: 76, y: 76, w: 490, h: 276 };
  return (
    <div style={{ position: "absolute", left: 90, top: 150, width: 780, height: 560, background: "#FFFFFF", borderRadius: 22, boxShadow: SHADOW, overflow: "hidden" }}>
      {/* A generic editor: a tool rail, a toolbar, an artboard, a side panel. */}
      <div style={{ height: 50, borderBottom: "1px solid rgba(20,18,17,.08)", display: "flex", alignItems: "center", gap: 10, padding: "0 18px", fontFamily: MONO, fontSize: 16, color: SOFT }}>
        {[0, 1, 2, 3, 4].map((i) => <span key={i} style={{ width: 26, height: 20, borderRadius: 5, background: "rgba(20,18,17,.07)" }} />)}
        <span style={{ marginLeft: "auto" }}>untitled-announcement</span>
      </div>
      <div style={{ position: "absolute", left: 0, top: 50, width: 52, bottom: 0, borderRight: "1px solid rgba(20,18,17,.08)", display: "flex", flexDirection: "column", alignItems: "center", gap: 12, paddingTop: 16 }}>
        {[0, 1, 2, 3, 4, 5].map((i) => <span key={i} style={{ width: 26, height: 26, borderRadius: 6, background: i === 1 ? "rgba(255,107,53,.25)" : "rgba(20,18,17,.07)" }} />)}
      </div>
      <div style={{ position: "absolute", left: art.x, top: art.y, width: art.w, height: art.h, background: "#10202F", borderRadius: 6, overflow: "hidden" }}>
        <Img src={staticFile("kits/midnight.svg")} style={{ position: "absolute", left: lx, top: ly, width: ls * 1.16, height: ls * 0.92, filter: "blur(2.2px)", opacity: 0.92 }} />
        {f < 262 && <div style={{ position: "absolute", left: lx - 4, top: ly - 4, width: ls * 1.16 + 8, height: ls * 0.92 + 8, border: "1.5px solid #4C8DFF" }}>
          {[[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => <span key={`${a}${b}`} style={{ position: "absolute", left: `calc(${a * 100}% - 5px)`, top: `calc(${b * 100}% - 5px)`, width: 9, height: 9, background: "#fff", border: "1.5px solid #4C8DFF" }} />)}
        </div>}
        <div style={{ position: "absolute", left: 36, top: 132, width: 34, height: 4, background: accent }} />
        <div style={{ position: "absolute", left: 34, top: 146, fontFamily: "Georgia, serif", fontStyle: "italic", fontWeight: 700, fontSize: 40, color: "#EEF1F6", letterSpacing: "0.01em" }}>Mainnet is live</div>
        <div style={{ position: "absolute", left: 36, top: 204, fontFamily: "Arial, sans-serif", fontSize: 19, color: "#C9D2DE", whiteSpace: "nowrap" }}>
          <span style={{ position: "relative" }}>{fig}{wrong > 0 && <span style={{ position: "absolute", inset: "-4px -6px", borderRadius: 5, boxShadow: `0 0 0 2.5px ${RED}`, opacity: wrong }} />}</span> wallets and 3 new chains
        </div>
      </div>
      {/* The side panel: colours picked by eye. */}
      <div style={{ position: "absolute", left: 600, top: 76, width: 160 }}>
        <div style={{ fontFamily: MONO, fontSize: 14, letterSpacing: "0.18em", color: SOFT, marginBottom: 12 }}>FILL</div>
        {PICKS.map(([at, hex]) => (
          <div key={hex} style={{ display: "flex", alignItems: "center", gap: 10, height: 48, ...rise(up(f, at, 12)) }}>
            <span style={{ width: 30, height: 30, borderRadius: 7, background: hex, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.1)" }} />
            <span style={{ fontFamily: MONO, fontSize: 17, color: INK }}>{hex}</span>
          </div>
        ))}
        <div style={{ fontFamily: MONO, fontSize: 14, letterSpacing: "0.14em", color: RED, marginTop: 6, ...rise(up(f, 300)) }}>BY EYE</div>
      </div>
      {/* The text field where the figure gets retyped. */}
      <div style={{ position: "absolute", left: art.x, top: 384, width: art.w }}>
        <div style={{ fontFamily: MONO, fontSize: 14, letterSpacing: "0.18em", color: SOFT, marginBottom: 8 }}>TEXT</div>
        <div style={{ height: 50, borderRadius: 10, background: "#F7F4EF", boxShadow: `0 0 0 ${f >= 405 && f < 460 ? 2.5 : 1.5}px ${wrong > 0.5 ? RED : f >= 405 ? C.ember : "rgba(20,18,17,.12)"}`, padding: "0 16px", display: "flex", alignItems: "center", fontFamily: TEXT, fontWeight: 500, fontSize: 21, color: INK, whiteSpace: "nowrap" }}>
          <span style={{ whiteSpace: "pre" }}>{fig}<Caret on={f >= 405 && f < 460 && blink(f)} h={24} />{" wallets and 3 new chains"}</span>
        </div>
        <div style={{ fontFamily: MONO, fontSize: 16, color: RED, marginTop: 10, ...rise(wrong) }}>12,480 became {WRONG}</div>
      </div>
      {/* Exports piling up. */}
      <div style={{ position: "absolute", left: 600, top: 300, width: 170, display: "flex", flexDirection: "column", gap: 8 }}>
        {FILES.slice(0, files).map((n, i) => (
          <div key={n} style={{ fontFamily: MONO, fontSize: 13, color: i === files - 1 ? INK : SOFT, background: "#F7F4EF", borderRadius: 7, padding: "7px 9px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", ...rise(up(f, 520 + i * 40, 10)) }}>{n}</div>
        ))}
      </div>
      <Cursor x={cursor[0] - 90} y={cursor[1] - 150} />
    </div>
  );
};

// ---------- right: one sentence, the kit, the engine ----------

const Lumeo: React.FC = () => {
  const f = useCurrentFrame();
  const parsed = useMemo(() => parseAnnouncement(LINE), []);
  const l = useMemo(() => {
    const ls = planLayouts(KIT, POST_FORMAT, parsed, 3);
    return ls.find((x) => x.variant === "stack" && x.pass) ?? ls.find((x) => x.pass)!;
  }, [parsed]);
  const draw = 150;
  const css = (c: string) => {
    const rules = [`.${c} svg > g:not([data-li]){opacity:${up(f, draw, 20)}}`];
    l.layers.forEach((x, i) => {
      const t = up(f, draw + 12 + i * 8, 18);
      const wipe = x.type === "text" ? `clip-path:inset(-20% ${(1 - t) * 100}% -20% 0);` : "";
      rules.push(`.${c} svg > g[data-li="${i}"]{transform-box:fill-box;transform-origin:center;opacity:${t};transform:translateY(${(1 - t) * 18}px);${wipe}}`);
    });
    return rules.join("");
  };
  const PW = 540, k = PW / l.width;
  const logo = l.layers.find((x) => x.type === "logo") as { rect: { x: number; y: number; w: number; h: number } } | undefined;
  const ring = up(f, 214, 12) * (1 - up(f, 300, 12));
  const typing = f >= 18 && f < 18 + LINE.length * 1.5 + 6;
  const chips: { at: number; label: string; body: React.ReactNode }[] = [
    { at: 100, label: "Logo", body: <Img src={staticFile("kits/midnight.svg")} style={{ width: 26, height: 26 }} /> },
    { at: 112, label: "Colors", body: <span style={{ display: "flex", gap: 4 }}>{KIT.colors.map((c) => <span key={c.value} style={{ width: 18, height: 18, borderRadius: 5, background: c.value, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.12)" }} />)}</span> },
    { at: 124, label: "Fonts", body: <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 20, color: INK }}>Aa<span style={{ fontFamily: TEXT, fontWeight: 500, marginLeft: 6 }}>Aa</span></span> },
  ];
  const checks = l.checks;
  const lit = checks.filter((_, i) => f >= 520 + i * 13).length;
  return (
    <>
      {/* Empty frames where the post and its checks will be, so the first frame already shows both sides. */}
      <div style={{ position: "absolute", left: 1010, top: 370, width: PW, height: PW * (l.height / l.width), borderRadius: 14, border: "2px dashed rgba(20,18,17,.18)", opacity: 1 - up(f, draw, 10) }} />
      <div style={{ position: "absolute", left: 1574, top: 370, width: 276, height: 316, borderRadius: 20, border: "2px dashed rgba(20,18,17,.18)", opacity: 1 - up(f, 196, 10) }} />
      {/* The sentence. */}
      <div style={{ position: "absolute", left: 1010, top: 150, width: 840, background: "#FFFFFF", borderRadius: 22, boxShadow: SHADOW, padding: "20px 28px" }}>
        <div style={{ fontFamily: MONO, fontSize: 15, letterSpacing: "0.18em", color: SOFT }}>ONE SENTENCE</div>
        <div style={{ marginTop: 10, fontFamily: TEXT, fontWeight: 600, fontSize: 32, color: INK, whiteSpace: "nowrap", height: 40 }}>{typed(f, 18, LINE)}<Caret on={(typing || f < 18) && blink(f)} h={34} /></div>
      </div>
      {/* The kit, locked once. */}
      <div style={{ position: "absolute", left: 1010, top: 290, display: "flex", gap: 14, alignItems: "center" }}>
        <span style={{ fontFamily: MONO, fontSize: 15, letterSpacing: "0.18em", color: SOFT, marginRight: 4, ...rise(up(f, 94)) }}>KIT</span>
        {chips.map((c) => (
          <span key={c.label} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 14px 8px 10px", borderRadius: 12, background: "#FFFFFF", boxShadow: `0 0 0 1.5px ${up(f, c.at + 12, 6) > 0.5 ? "rgba(255,107,53,.6)" : "rgba(20,18,17,.12)"}`, ...rise(up(f, c.at, 12)) }}>
            {c.body}
            <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 20, color: INK }}>{c.label}</span>
            <Lock shut={up(f, c.at + 10, 8)} />
          </span>
        ))}
      </div>
      {/* The post, drawn by the site's engine from the sentence and the kit. */}
      <div style={{ position: "absolute", left: 1010, top: 370, opacity: up(f, draw - 6, 8) }}>
        <Post kit={KIT} layout={l} width={PW} css={css} radius={14} shadow={SHADOW} />
        {logo && ring > 0 && <div style={{ position: "absolute", left: logo.rect.x * k - 8, top: logo.rect.y * k - 8, width: logo.rect.w * k + 16, height: logo.rect.h * k + 16, borderRadius: 10, boxShadow: `0 0 0 3px ${C.ember}`, opacity: ring }} />}
      </div>
      <div style={{ position: "absolute", left: 1010, top: 700, ...rise(ring) }}><Pill>Placed from the kit file, never redrawn</Pill></div>
      {/* The figures, as typed. */}
      <div style={{ position: "absolute", left: 1010, top: 700, display: "flex", alignItems: "center", gap: 12, opacity: up(f, 316, 12) }}>
        <span style={{ fontFamily: MONO, fontSize: 15, letterSpacing: "0.18em", color: SOFT, marginRight: 4 }}>FIGURES</span>
        {parsed.figures.map((n, i) => (
          <span key={n} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 16px 8px 10px", borderRadius: 12, background: "#FFFFFF", boxShadow: SHADOW, ...rise(up(f, 322 + i * 14, 12)) }}>
            <Tick on={up(f, 334 + i * 14, 6)} />
            <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 28, color: INK }}>{n}</span>
          </span>
        ))}
        <span style={{ ...rise(up(f, 368)) }}><Pill>As typed</Pill></span>
      </div>
      {/* The seven checks. */}
      <div style={{ position: "absolute", left: 1574, top: 370, width: 276, background: "#FFFFFF", borderRadius: 20, boxShadow: lit === checks.length ? `${SHADOW}, 0 0 0 3px ${GREEN}` : SHADOW, padding: "16px 18px", ...rise(up(f, 196, 16)) }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <span style={{ fontFamily: MONO, fontSize: 14, letterSpacing: "0.18em", color: SOFT }}>CHECKS</span>
          <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 30, color: lit === checks.length ? GREEN : INK }}>{lit}<span style={{ color: SOFT, opacity: 0.5 }}>/{checks.length}</span></span>
        </div>
        {checks.map((c, i) => (
          <div key={c.name} style={{ display: "flex", alignItems: "center", gap: 10, height: 34, borderTop: "1px solid rgba(20,18,17,.07)", fontFamily: TEXT, fontWeight: 500, fontSize: 18, color: INK, marginTop: i ? 0 : 8 }}>
            <Tick on={f >= 520 + i * 13 && c.pass ? 1 : 0} size={18} />{c.name}
          </div>
        ))}
      </div>
    </>
  );
};

// ---------- end card ----------

const End: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <GatherMark at={WIPE + 10} cx={960} cy={380} size={300} Mark={({ size }) => <Burst size={size} />} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 590, display: "flex", flexDirection: "column", alignItems: "center", gap: 18, ...rise(up(f, WIPE + 80, 18)) }}>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 30, color: "#F4F1EA", background: INK, padding: "14px 28px", borderRadius: 14 }}>lumeo.technology/studio</span>
        <span style={{ display: "flex", alignItems: "center", gap: 12, padding: "6px 18px 6px 6px", borderRadius: 999, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(20,18,17,.12)" }}>
          <span style={{ padding: "5px 12px", borderRadius: 999, background: SUNSET, fontFamily: MONO, fontWeight: 500, fontSize: 17, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
          <span style={{ fontFamily: MONO, fontSize: 19, color: INK }}>{CA}</span>
        </span>
      </div>
    </AbsoluteFill>
  );
};

export const Comparison: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <PixelGrid />
      {f < WIPE && (
        <>
          <Titles />
          <Manual />
          <Label x={480} y={738} show={1}>By hand</Label>
          <Lumeo />
        </>
      )}
      {f >= WIPE && <End />}
      <Decode text="Two hours, or one sentence." at={-40} out={120} y={900} />
      <Decode text="Your logo, locked." at={150} out={292} y={900} />
      <Decode text="Your numbers, untouched." at={306} out={496} y={900} />
      <Decode text="One sentence in." at={512} out={714} y={900} />
      <Decode text="Your kit, locked once. One sentence each time." at={830} out={1000} y={900} />
      <PixelWipe at={WIPE} />
    </AbsoluteFill>
  );
};
