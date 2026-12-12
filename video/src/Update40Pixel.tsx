import React from "react";
import { AbsoluteFill, interpolate, interpolateColors, useCurrentFrame } from "remotion";
import { Burst, C, DISPLAY, MONO, TEXT } from "./Ad";
import { Decode, GatherMark, INK, IsoBlock, Label, Pill, PixelGrid, PixelWipe, SOFT, clamp01, isoAt } from "./Pixel";

/**
 * Update 40, your own rules as a seventh check, as pure motion graphics in the pixel look on warm paper (the shared
 * parts are in Pixel.tsx, as in Update42Pixel). Four chapters split by pixel wipes: the kit and a post with its six
 * checks, then the team's rules typed in and a seventh light on the kit; the post failing the seventh check with the
 * reasons as Studio words them, the banned word changed by hand, Auto-fix adding the line; the rules saved with the kit;
 * the mark gathering, the URL and the CA. The post is Studio's sample: "Weekend update: v2 sends exports to the moon".
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const SHADOW = "0 30px 70px -30px rgba(40,25,15,.38), 0 0 0 1px rgba(20,18,17,.08)";
const RED = "#D8372B";
const GREEN = "#1FA971";
const WIPES = [330, 790, 912];
export const UPDATE_40_PIXEL_FRAMES = 1060;

const up = (f: number, at: number, len = 16) => clamp01((f - at) / len);
const rise = (p: number): React.CSSProperties => ({ opacity: p, transform: `translateY(${(1 - p) * 24}px)` });
const sunAt = (t: number) => interpolateColors(clamp01(t), [0, 0.34, 0.68, 1], [C.amber, C.ember, C.rose, C.violet]);
/** Typed text, `per` frames a letter from frame `at`. */
const typed = (f: number, at: number, text: string, per = 1.6) => text.slice(0, Math.max(0, Math.min(text.length, Math.floor((f - at) / per))));
const Caret: React.FC<{ on: boolean }> = ({ on }) => <span style={{ display: "inline-block", width: 3, height: "1em", margin: "0 -5px 0 2px", verticalAlign: "-0.12em", background: on ? C.ember : "transparent" }} />;
const blink = (f: number) => Math.floor(f / 8) % 2 === 0;

const Tags: React.FC = () => (
  <div style={{ position: "absolute", left: 120, top: 64, display: "flex", gap: 12, alignItems: "center" }}>
    <span style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: MONO, fontSize: 22, color: INK, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(255,107,53,.55)", padding: "8px 18px 8px 12px", borderRadius: 12 }}><Burst size={24} />Update 40</span>
    <span style={{ fontFamily: MONO, fontSize: 22, color: SOFT, background: "#F5F2EC", boxShadow: "0 0 0 1.5px rgba(20,18,17,.14)", padding: "8px 18px", borderRadius: 12 }}>Your rules</span>
  </div>
);

/** The brand kit as an isometric box: vents on the left face, one light per check on the right face. */
const KitBox: React.FC<{ x: number; y: number; s: number; lit: number; lights?: number; glow?: number; id: string }> = ({ x, y, s, lit, lights = 7, glow = 0, id }) => {
  const w = 2.3, d = 2.3, h = 1.5;
  const p = isoAt(x, y, s);
  const quad = (ps: (readonly [number, number])[]) => ps.map((q) => q.join(",")).join(" ");
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
      <IsoBlock id={id} x={x} y={y} s={s} w={w} d={d} h={h} glow={glow} />
      {Array.from({ length: 6 }, (_, k) => {
        const z = h * (0.3 + k * 0.09);
        const [a, b] = [p(w * 0.1, d, z), p(w * 0.38, d, z)];
        return <line key={k} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={INK} strokeWidth={1.6} opacity={0.75} />;
      })}
      {Array.from({ length: lights }, (_, k) => {
        const span = (d * 0.72) / lights, y0 = d * 0.14 + k * span, q = span * 0.7, z = h * 0.4;
        const on = clamp01(lit * lights - k);
        return <polygon key={k} points={quad([p(w, y0, z), p(w, y0 + q, z), p(w, y0 + q, z + q), p(w, y0, z + q)])}
          fill={on > 0 ? sunAt(1 - k / (lights - 1)) : "#FBF9F5"} fillOpacity={on > 0 ? 0.25 + on * 0.75 : 1} stroke={INK} strokeWidth={1.3} strokeLinejoin="round" />;
      })}
    </svg>
  );
};

/** A dashed connection drawn in from `from`, with a small ember square riding it once. */
const Link: React.FC<{ d: string; at: number; ride?: number }> = ({ d, at, ride = at + 14 }) => {
  const f = useCurrentFrame();
  const draw = up(f, at, 28);
  const p = clamp01((f - ride) / 30);
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
      <path d={d} fill="none" stroke={INK} strokeWidth={2} strokeDasharray="8 10" pathLength={1000} strokeDashoffset={(1 - draw) * 1000} opacity={0.55} />
      {p > 0 && p < 1 && <rect x={-7} y={-7} width={14} height={14} rx={3} fill={C.ember} style={{ offsetPath: `path("${d}")`, offsetDistance: `${p * 100}%` } as React.CSSProperties} />}
    </svg>
  );
};

/** Studio's sample post, small or large; `word` replaces "the moon", `line` is what Auto-fix appended. */
const Post: React.FC<{ width: number; word?: React.ReactNode; line?: React.ReactNode; logo?: number }> = ({ width, word = "the moon", line, logo = 1 }) => {
  const k = width / 860;
  return (
    <div style={{ position: "relative", width, height: width * (9 / 16), borderRadius: 14 * k + 4, overflow: "hidden", boxShadow: SHADOW, background: "radial-gradient(120% 120% at 100% 30%, #B4502A 0%, #3A1D14 35%, #141110 62%)" }}>
      <div style={{ position: "absolute", left: 56 * k, top: 46 * k }}><Burst size={36 * k * logo} /></div>
      <div style={{ position: "absolute", left: 56 * k, top: 186 * k, width: 40 * k, height: 4 * k, background: C.ember }} />
      <div style={{ position: "absolute", left: 56 * k, top: 206 * k, fontFamily: TEXT, fontWeight: 600, fontSize: 92 * k, letterSpacing: "-0.03em", lineHeight: 1, color: "#F4F1EA" }}>Weekend update</div>
      <div style={{ position: "absolute", left: 56 * k, top: 330 * k, fontFamily: TEXT, fontWeight: 500, fontSize: 26 * k, color: "#F4F1EA", whiteSpace: "nowrap" }}>v2 sends exports to {word}{line}</div>
    </div>
  );
};

// ---------- chapter 1: the kit, six checks, then the team's rules ----------

const FIELDS: [string, string, number][] = [
  ["Banned words", "moon, guaranteed, 100x", 172],
  ["Line every post carries", "Not financial advice", 212],
  ["Handle to mention", "@yourteam", 248],
  ["Logo min. width", "12 %", 270],
];

const Kit: React.FC = () => {
  const f = useCurrentFrame();
  const six = up(f, 40, 70);
  const move = interpolate(up(f, 134, 30), [0, 1], [0, 1], { easing: (t) => 1 - (1 - t) ** 3 });
  const seventh = up(f, 292, 16);
  const bx = interpolate(move, [0, 1], [470, 1230]);
  return (
    <AbsoluteFill>
      <div style={rise(up(f, 0, 1))}><KitBox id="kit1" x={bx} y={300} s={100} lit={(six * 6 + seventh) / 7} glow={seventh} /></div>
      <Label x={bx} y={660} show={1}>Brand kit</Label>
      {/* Before the rules: the post and its six checks. */}
      <div style={{ opacity: 1 - move }}>
        <Link d="M 700 520 C 860 600, 1020 560, 1150 470" at={14} ride={30} />
        <div style={{ position: "absolute", left: 1160, top: 300, transform: "perspective(1800px) rotateY(-8deg) rotateX(4deg)" }}><Post width={460} /></div>
        <div style={{ position: "absolute", left: 1660, top: 304, display: "grid", gap: 10 }}>
          {Array.from({ length: 6 }, (_, k) => {
            const on = clamp01(six * 6 - k);
            return (
              <div key={k} style={{ width: 30, height: 30, borderRadius: 7, background: on > 0 ? GREEN : "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(20,18,17,.25)", display: "grid", placeItems: "center", opacity: 0.5 + on * 0.5 }}>
                {on > 0.5 && <svg width={16} height={16} viewBox="0 0 16 16"><path d="M3 8.5 L6.5 12 L13 4.5" fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /></svg>}
              </div>
            );
          })}
        </div>
        <Label x={1420} y={660}>A post, six checks</Label>
      </div>
      {/* The rules form, as it sits next to the kit in Studio. */}
      <div style={{ position: "absolute", left: 200, top: 170, width: 720, background: "#FFFFFF", borderRadius: 26, boxShadow: SHADOW, padding: "30px 36px", ...rise(up(f, 146, 20)) }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 17, letterSpacing: "0.18em", color: SOFT }}>
          <span>BRAND KIT · LUMEO SAMPLE</span><span style={{ color: seventh > 0.5 ? C.ember : SOFT }}>{seventh > 0.5 ? "7TH CHECK ON" : "OFF"}</span>
        </div>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 52, letterSpacing: "-0.04em", color: INK, margin: "16px 0 20px" }}>Your rules</div>
        {FIELDS.map(([label, value, at]) => {
          const typing = f >= at && f < at + value.length * 1.6 + 8;
          return (
            <div key={label} style={{ marginBottom: 14 }}>
              <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 19, color: SOFT, marginBottom: 7 }}>{label}</div>
              <div style={{ height: 50, borderRadius: 10, background: "#F7F4EF", boxShadow: `0 0 0 ${typing ? 2.5 : 1.5}px ${typing ? C.ember : "rgba(20,18,17,.12)"}`, padding: "0 16px", display: "flex", alignItems: "center", fontFamily: TEXT, fontWeight: 500, fontSize: 23, color: INK }}>
                {typed(f, at, value)}<Caret on={typing && blink(f)} />
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: bx, top: 710, transform: "translateX(-50%)", ...rise(seventh) }}><Pill>7th check on</Pill></div>
    </AbsoluteFill>
  );
};

// ---------- chapter 2: the seventh check, the reasons, the fix ----------

const CHECKS = ["Logo integrity", "Clear space", "Color accuracy", "Text contrast", "Safe area", "Text limits", "Own rules"];

const Checks: React.FC = () => {
  const f = useCurrentFrame();
  const a = WIPES[0];
  const fail = up(f, 430, 20);
  const strike = up(f, 572, 16);
  const retype = typed(f, 596, "every channel", 1.8);
  const fixed = up(f, 690, 20);
  const line = typed(f, 690, "Not financial advice", 1.4);
  const pass = up(f, 730, 12);
  const ok7 = pass > 0.5;
  const reasons = [
    { text: 'uses "moon", which this kit bans', gone: strike },
    { text: 'the line "Not financial advice" is missing', gone: fixed },
  ];
  const word = retype
    ? <span>{retype}<Caret on={f < 630 && blink(f)} /></span>
    : (
      <span style={{ position: "relative", display: "inline-block" }}>
        <span style={{ opacity: 1 - strike * 0.55, textDecoration: strike > 0.5 ? "line-through" : undefined }}>the moon</span>
        <span style={{ position: "absolute", inset: "-6px -10px", borderRadius: 8, boxShadow: `0 0 0 3px ${RED}`, opacity: fail * (1 - strike) }} />
      </span>
    );
  return (
    <AbsoluteFill>
      {/* The checks, as Studio lists them for the layout. */}
      <div style={{ position: "absolute", left: 150, top: 170, width: 560, background: "#FFFFFF", borderRadius: 26, boxShadow: ok7 ? `${SHADOW}, 0 0 0 4px ${GREEN}` : SHADOW, padding: "30px 36px", ...rise(up(f, a + 26, 20)) }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 17, letterSpacing: "0.18em", color: SOFT }}><span>STACK LAYOUT</span><span>CHECKS</span></div>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 112, letterSpacing: "-0.04em", lineHeight: 1, margin: "14px 0 22px", color: ok7 ? GREEN : INK }}>{ok7 ? 7 : 6}<span style={{ color: SOFT, opacity: 0.5 }}>/7</span></div>
        {CHECKS.map((c, k) => {
          const own = k === 6;
          const good = !own || ok7;
          return (
            <div key={c} style={{ display: "flex", alignItems: "center", gap: 14, height: 44, borderTop: "1px solid rgba(20,18,17,.07)", fontFamily: TEXT, fontWeight: own ? 600 : 500, fontSize: 24, color: INK, ...rise(up(f, a + 40 + k * 5, 12)) }}>
              <span style={{ width: 22, height: 22, borderRadius: 6, background: good ? GREEN : RED, opacity: own && !good ? 0.35 + fail * 0.65 : 1 }} />
              {c}
              {own && <span style={{ marginLeft: "auto", fontFamily: MONO, fontSize: 16, letterSpacing: "0.16em", color: good ? GREEN : RED, opacity: good ? 1 : fail }}>{good ? "PASS" : "FAIL"}</span>}
            </div>
          );
        })}
      </div>
      {/* The post, with the banned word marked and then changed, and the line Auto-fix appends. */}
      <div style={{ position: "absolute", left: 820, top: 170, ...rise(up(f, a + 34, 20)) }}>
        <Label x={0} y={-36} align="left">Post image · 1600 × 900</Label>
        <Post width={940} word={word} logo={interpolate(fixed, [0, 1], [1, 1.45])} line={line ? <span>. {line}<Caret on={f < 726 && blink(f)} /></span> : null} />
        <div style={{ marginTop: 30, display: "flex", flexDirection: "column", gap: 12, opacity: fail * (1 - pass) }}>
          {reasons.map((r) => (
            <div key={r.text} style={{ display: "flex", alignItems: "center", gap: 12, fontFamily: MONO, fontSize: 23, color: interpolateColors(r.gone, [0, 1], [RED, "rgba(111,106,99,.55)"]), textDecoration: r.gone > 0.5 ? "line-through" : undefined }}>
              <span style={{ width: 12, height: 12, borderRadius: 3, background: "currentColor" }} />{r.text}
            </div>
          ))}
        </div>
        <div style={{ position: "absolute", left: 0, top: 560, display: "flex", alignItems: "center", gap: 12, fontFamily: MONO, fontSize: 23, color: GREEN, ...rise(pass) }}>
          <span style={{ width: 12, height: 12, borderRadius: 3, background: GREEN }} />no banned words, "Not financial advice" included
        </div>
      </div>
      <div style={{ position: "absolute", left: 150, top: 780 }}>
        <div style={{ position: "absolute", whiteSpace: "nowrap", ...rise(fail * (1 - up(f, 548, 10))) }}><Pill>Pass or fail, with the reason</Pill></div>
        <div style={{ position: "absolute", whiteSpace: "nowrap", ...rise(up(f, 560) * (1 - up(f, 664, 10))) }}><Pill>Flagged, never rewritten</Pill></div>
        <div style={{ position: "absolute", whiteSpace: "nowrap", ...rise(up(f, 676)) }}><Pill>Auto-fix · seven of seven</Pill></div>
      </div>
    </AbsoluteFill>
  );
};

// ---------- chapter 3: saved with the kit ----------

const Saved: React.FC = () => {
  const f = useCurrentFrame();
  const a = WIPES[1] + 20;
  const spots: [number, string][] = [[480, "This browser"], [960, "Kit file"], [1440, "Your workspace"]];
  return (
    <AbsoluteFill>
      <div style={rise(up(f, a, 18))}><KitBox id="kit2" x={960} y={130} s={82} lit={1} glow={1} /></div>
      {spots.map(([x, label], k) => {
        const at = a + 26 + k * 10;
        return (
          <React.Fragment key={x}>
            <Link d={`M 960 ${130 + 2.3 * 82} C ${(960 + x) / 2} ${430}, ${x} ${440}, ${x} ${560}`} at={at} ride={at + 20} />
            <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, ...rise(up(f, at + 6, 16)) }}>
              <IsoBlock id={`spot${k}`} x={x} y={560} s={90} w={1.2} d={1.2} h={0.7} glow={up(f, at + 40, 12)} />
            </svg>
            <Label x={x} y={790} show={up(f, at + 20)}>{label}</Label>
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};

// ---------- chapter 4: the mark, the URL, the CA ----------

const End: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <GatherMark at={WIPES[2] + 10} cx={960} cy={380} size={300} Mark={({ size }) => <Burst size={size} />} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 590, display: "flex", flexDirection: "column", alignItems: "center", gap: 18, ...rise(up(f, WIPES[2] + 80, 18)) }}>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 30, color: "#F4F1EA", background: INK, padding: "14px 28px", borderRadius: 14 }}>lumeo.technology/studio</span>
        <span style={{ display: "flex", alignItems: "center", gap: 12, padding: "6px 18px 6px 6px", borderRadius: 999, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(20,18,17,.12)" }}>
          <span style={{ padding: "5px 12px", borderRadius: 999, background: SUNSET, fontFamily: MONO, fontWeight: 500, fontSize: 17, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
          <span style={{ fontFamily: MONO, fontSize: 19, color: INK }}>{CA}</span>
        </span>
      </div>
    </AbsoluteFill>
  );
};

export const Update40Pixel: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <PixelGrid />
      {f < WIPES[0] && <Kit />}
      {f >= WIPES[0] && f < WIPES[1] && <Checks />}
      {f >= WIPES[1] && f < WIPES[2] && <Saved />}
      {f >= WIPES[2] && <End />}
      {f < WIPES[2] && <Tags />}
      <Decode text="Every Lumeo post passes six brand checks." at={10} out={126} />
      <Decode text="Now your team can add its own rules." at={140} out={214} />
      <Decode text="Banned words, a line every post carries, a handle, a logo size." at={224} out={300} />
      <Decode text="Every post runs them as a seventh check." at={358} out={432} />
      <Decode text="If one fails, it tells you why." at={444} out={540} />
      <Decode text="Banned words get flagged. The new word is yours." at={556} out={654} />
      <Decode text="Auto-fix adds the missing line and grows a small logo." at={668} out={762} />
      <Decode text="The rules are saved with your kit." at={818} out={884} />
      <Decode text="Your rules, on every post." at={1000} out={1100} />
      {WIPES.map((w) => <PixelWipe key={w} at={w} />)}
    </AbsoluteFill>
  );
};
