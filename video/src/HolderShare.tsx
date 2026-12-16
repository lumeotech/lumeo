import React from "react";
import { AbsoluteFill, Img } from "remotion";
import { C, MONO, io } from "./Ad";
import { A } from "./HelpFilms";
import { ALL, Grid, INK, Type } from "./HolderFilm";
import { pop } from "./IdlexCollab";
import { film, Said, shadow, type Cue } from "./SceneFilms";
import { At, Coin, type Opening } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";

/**
 * Hold 3M $LUMEO: a coming offer. A holder's open browser tab draws pictures for brands, and $LUMEO comes back for it.
 * Cut like a blueprint: guides and corner marks on paper, small lines with a picture between the words, a dark band,
 * job then picture, the steps typed in a list, the name drawn then filled, word picture word, a wall of drawings.
 * The pictures are ones holders' tabs really drew; the page is /pixels. No amount, date or rate. Times in thirtieths.
 */

const OPEN = 62, SYM = OPEN, BAND = SYM + 96, JOBS = BAND + 92, STEPS = JOBS + 96, NAME = STEPS + 100, BEATS = NAME + 80, WALL = BEATS + 120, UI = WALL + 78, SAID = UI + 92, END = SAID + 54;
const GUIDE = "rgba(123,63,228,.55)";
const tick = (at: number, v = 0.35): Cue => ["tick", at, v];
const fade = (f: number, at: number, d = 8) => io(f, at, at + d);

/** A box with dashed guides running out of it and a + on each corner, as in a layout file. */
const Box: React.FC<{ x: number; y: number; w: number; h: number; f: number; at: number; fill?: string; guides?: boolean; children?: React.ReactNode }> = ({ x, y, w, h, f, at, fill = "transparent", guides, children }) => {
  const p = pop(f, at, 18), plus = (l: number, t: number, k: number) => <span key={k} style={{ position: "absolute", left: l - 14, top: t - 14, width: 28, height: 28, color: GUIDE, fontFamily: MONO, fontSize: 34, lineHeight: "28px", textAlign: "center" }}>+</span>;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, opacity: p }}>
      {guides && <><div style={{ position: "absolute", left: -2000, right: -2000, top: 0, borderTop: `2px dashed ${GUIDE}`, opacity: 0.5 }} /><div style={{ position: "absolute", left: -2000, right: -2000, bottom: 0, borderTop: `2px dashed ${GUIDE}`, opacity: 0.5 }} /></>}
      <div style={{ position: "absolute", inset: 0, background: fill, overflow: "hidden", transform: `scale(${0.9 + 0.1 * p})` }}>{children}</div>
      {[plus(0, 0, 0), plus(w, 0, 1), plus(0, h, 2), plus(w, h, 3)]}
    </div>
  );
};
const Pic: React.FC<{ src: string; pos?: string }> = ({ src, pos = "center" }) => <Img src={A(src)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: pos, display: "block" }} />;
const Small: React.FC<{ size?: number; color?: string; children: React.ReactNode }> = ({ size = 46, color = INK, children }) => <span style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: size, color, letterSpacing: "-0.02em", whiteSpace: "nowrap" }}>{children}</span>;

/* ---------- the opening, whole on frame 0: the coin and the offer ---------- */

const OpenHold: Opening = ({ f }) => (
  <AbsoluteFill><Grid />
    <Box x={1340} y={560} w={440} h={440} f={f} at={-40} guides />
    <Coin f={f - 40} x={1560} y={780} size={200} lean={-0.45} loses={false} glow="rgba(60,25,10,.35)" />
    <At x={96} y={110}><Type size={160}>Hold 3M $LUMEO.</Type><Type size={160} sun={ALL}>Lend a tab, get $LUMEO.</Type></At>
    <span style={{ position: "absolute", left: 110, top: 880, padding: "18px 36px", borderRadius: 99, background: C.ink, color: C.cream, fontFamily: LIGHT, fontWeight: 600, fontSize: 44, boxShadow: shadow }}>Coming soon</span>
  </AbsoluteFill>
);

/** The open-today version: drawing is open to 3M holders now; the pill leads, the coin sits top right. */
const OpenLive: Opening = ({ f }) => (
  <AbsoluteFill><Grid />
    <Box x={1400} y={60} w={420} h={420} f={f} at={-40} guides />
    <Coin f={f - 40} x={1610} y={270} size={230} lean={0.4} loses={false} glow="rgba(60,25,10,.35)" />
    <span style={{ position: "absolute", left: 110, top: 150, padding: "18px 36px", borderRadius: 99, background: `linear-gradient(100deg, ${C.amber}, ${C.ember} 40%, ${C.rose})`, color: "#fff", fontFamily: LIGHT, fontWeight: 600, fontSize: 44, boxShadow: shadow }}>Open today</span>
    <At x={96} y={470}><Type size={160}>Hold 3M $LUMEO.</Type><Type size={160} sun={ALL}>Draw for brands.</Type></At>
  </AbsoluteFill>
);

/* ---------- 1. a small line with a picture built from squares between the words ---------- */

// 13 x 11 pictures, one character per square: a framed picture with a sun and a hill, then a chip.
const FRAME = ["#############", "#...........#", "#........##.#", "#........##.#", "#...........#", "#....#......#", "#...###.....#", "#..#####..#.#", "#.#######.###", "#############", "............."];
const CHIP = ["..#.#.#.#.#..", ".#########...", "##.......##..", ".#.#####.#...", "##.#...#.##..", ".#.#.#.#.#...", "##.#...#.##..", ".#.#####.#...", "##.......##..", ".#########...", "..#.#.#.#.#.."];
const Squares: React.FC<{ map: string[]; f: number; at: number; cell?: number }> = ({ map, f, at, cell = 16 }) => (
  <div style={{ position: "relative", width: 13 * (cell + 3), height: 11 * (cell + 3) }}>
    {map.flatMap((row, r) => [...row].map((ch, c) => (ch === "#" ? <span key={`${r}-${c}`} style={{ position: "absolute", left: c * (cell + 3), top: r * (cell + 3), width: cell, height: cell, background: INK, opacity: fade(f, at + ((r * 7 + c * 5) % 17), 3) }} /> : null)))}
  </div>
);
const Sym: React.FC<{ f: number; live?: boolean }> = ({ f, live }) => {
  const second = f >= SYM + 48, at = second ? SYM + 48 : SYM + 2;
  return (
    <AbsoluteFill style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 70 }}><Grid />
      <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 70 }}>
        <span style={{ opacity: fade(f, at) }}><Small size={58}>{second ? (live ? "Holders' tabs" : "Every picture needs") : "Every brand needs"}</Small></span>
        <div style={{ padding: 30, outline: `2px dashed ${GUIDE}` }}><Squares map={second ? CHIP : FRAME} f={f} at={at + 4} /></div>
        <span style={{ opacity: fade(f, at + 14) }}><Small size={58}>{second ? (live ? "draw them." : "a graphics card.") : "pictures, every day."}</Small></span>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 2. the dark band: big words one by one, the coin rolling through them ---------- */

const BAND_WORDS = ["Your", "browser", "already", "has", "one."];
const BAND_LIVE = ["Lend", "your", "GPU", "to", "brands."];
const Band: React.FC<{ f: number; live?: boolean }> = ({ f, live }) => {
  const t = f - BAND;
  return (
    <AbsoluteFill><Grid />
      <div style={{ position: "absolute", left: 0, right: 0, top: 330, height: 420, background: C.ink, display: "flex", alignItems: "center", justifyContent: "center", gap: 36, overflow: "hidden" }}>
        {(live ? BAND_LIVE : BAND_WORDS).map((w, i) => <span key={w} style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 124, letterSpacing: "-0.05em", color: i === 4 ? C.amber : C.cream, opacity: fade(f, BAND + 4 + i * 11, 5), transform: `translateY(${(1 - fade(f, BAND + 4 + i * 11, 7)) * 40}px)` }}>{w}</span>)}
      </div>
      <Coin f={f} x={-200 + t * 26} y={540} size={120} lean={t / 9} loses={false} turns={false} glow="rgba(0,0,0,.6)" />
    </AbsoluteFill>
  );
};

/* ---------- 3. the job, then what a holder's tab drew for it ---------- */

const JOB_ROW: [string, string, string][] = [["Scene, square", "scene.jpg", "center"], ["Phone wallpaper", "phone.jpg", "center 30%"], ["Desktop wallpaper", "desktop.jpg", "center"]];
const Jobs: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill><Grid />
    <At x={0} y={150}><div style={{ width: 1920, textAlign: "center", opacity: fade(f, JOBS + 2) }}><Small size={62}>A brand asks. <span style={{ color: C.ember }}>A holder's tab draws it.</span></Small></div></At>
    {JOB_ROW.map(([job, src, pos], i) => (
      <React.Fragment key={job}>
        <Box x={130 + i * 590} y={430} w={250} h={250} f={f} at={JOBS + 10 + i * 18} fill="rgba(123,63,228,.08)" guides={i === 0}>
          <div style={{ padding: 26, fontFamily: MONO, fontSize: 28, lineHeight: 1.5, color: INK }}>job<br /><b>{job}</b><br /><span style={{ color: C.muted }}>for Lumeo</span></div>
        </Box>
        <Box x={400 + i * 590} y={430} w={250} h={250} f={f} at={JOBS + 22 + i * 18}><Pic src={src} pos={pos} /></Box>
      </React.Fragment>
    ))}
    <At x={0} y={800}><div style={{ width: 1920, textAlign: "center", opacity: fade(f, JOBS + 70) }}><Small size={40} color={C.muted}>Real pictures, drawn by the site's own code in a holder's browser.</Small></div></At>
  </AbsoluteFill>
);

/* ---------- 4. the steps, typed into a list ---------- */

const STEP_LINES: [string, string][] = [["01", "Open lumeo.technology/pixels"], ["02", "Sign in with your wallet"], ["03", "Press Start drawing"], ["04", "Leave the tab open"]];
const Steps: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill><Grid />
    <div style={{ position: "absolute", left: 420, top: 220, borderLeft: `3px solid rgba(20,18,17,.14)`, paddingLeft: 60 }}>
      {STEP_LINES.map(([n, line], i) => {
        const at = STEPS + 6 + i * 20, shown = line.slice(0, Math.max(0, Math.floor((f - at) * 2.2))), on = f >= at;
        return (
          <div key={n} style={{ display: "flex", alignItems: "center", gap: 36, height: 150, opacity: on ? 1 : 0.18, background: on && f < at + 20 ? "rgba(20,18,17,.05)" : "transparent", borderRadius: 18, padding: "0 30px" }}>
            <span style={{ fontFamily: MONO, fontSize: 40, color: C.violet }}>{n}</span>
            <span style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: 84, letterSpacing: "-0.03em", color: INK }}>{on ? shown : line}{on && shown.length < line.length && <span style={{ color: C.ember }}>|</span>}</span>
          </div>
        );
      })}
    </div>
  </AbsoluteFill>
);

/* ---------- 5. "Coming soon", then the name drawn as an outline and filled ---------- */

const Name: React.FC<{ f: number; live?: boolean }> = ({ f, live }) => {
  const draw = io(f, NAME + 14, NAME + 46), fill = io(f, NAME + 44, NAME + 56);
  return (
    <AbsoluteFill><Grid />
      <div style={{ position: "absolute", left: 0, right: 0, top: 250, textAlign: "center", opacity: fade(f, NAME + 2) * (1 - fill * 0.4) }}><Small size={60} color={C.muted}>{live ? "Open today" : "Coming soon"}</Small></div>
      <svg width={1920} height={400} style={{ position: "absolute", left: 0, top: 360 }}>
        <defs><linearGradient id="hs-sun" x1="0" x2="1"><stop offset="0" stopColor={C.amber} /><stop offset=".34" stopColor={C.ember} /><stop offset=".68" stopColor={C.rose} /><stop offset="1" stopColor={C.violet} /></linearGradient></defs>
        <text x={960} y={250} textAnchor="middle" style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 240, letterSpacing: "-0.05em" }} fill={INK} fillOpacity={fill} stroke={INK} strokeWidth={2.5} strokeDasharray="10 12" strokeDashoffset={(1 - draw) * 600} strokeOpacity={(1 - fill) * draw}>Pixel share</text>
      </svg>
      <div style={{ position: "absolute", left: 0, right: 0, top: 690, textAlign: "center", opacity: fade(f, NAME + 52) }}><Type size={96} sun={ALL}>{live ? "for 3M holders" : "paid in $LUMEO"}</Type></div>
    </AbsoluteFill>
  );
};

/* ---------- 6. word, picture, word ---------- */

const TabIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" width="150" height="150" fill="none" stroke={INK} strokeWidth="1.4" strokeLinejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="2" /><path d="M2.5 9h19M6 5v4M5 7h.01" /></svg>
);
const BEAT_LIST: [string, string, React.ReactNode][] = [["Lend", "a tab", <TabIcon key="t" />], ["Draw", "for brands", <Pic key="p" src="scene.jpg" />], ["Get", "$LUMEO", null]];
const BEAT_LIVE: typeof BEAT_LIST = [["Hold", "3M $LUMEO", null], ["Lend", "a tab", <TabIcon key="t" />], ["Draw", "for brands", <Pic key="p" src="scene.jpg" />]];
const Beats: React.FC<{ f: number; live?: boolean }> = ({ f, live }) => {
  const i = Math.min(2, Math.floor((f - BEATS) / 40)), at = BEATS + i * 40, [a, b, pic] = (live ? BEAT_LIVE : BEAT_LIST)[i];
  return (
    <AbsoluteFill><Grid />
      <div style={{ position: "absolute", left: 0, width: 690, top: 470, textAlign: "right", opacity: fade(f, at, 5) }}><Small size={90}>{a}</Small></div>
      <Box key={i} x={810} y={390} w={300} h={300} f={f} at={at} guides fill={i === (live ? 1 : 0) ? "rgba(123,63,228,.08)" : "transparent"}>{pic && <div style={{ width: "100%", height: "100%", display: "grid", placeItems: "center" }}>{pic}</div>}</Box>
      {!pic && <Coin f={f - at + 22} x={960} y={540} size={118} lean={(f - at) / 20} loses={false} glow="rgba(60,25,10,.35)" />}
      <div style={{ position: "absolute", left: 1230, top: 470, opacity: fade(f, at + 6, 5) }}><Small size={90} color={!pic ? C.ember : INK}>{b}</Small></div>
    </AbsoluteFill>
  );
};

/* ---------- 7. a wall of drawings, the camera pulling back ---------- */

const WALL_PICS = ["scene.jpg", "desktop.jpg", "phone.jpg", "backup-wall.png"];
const Wall: React.FC<{ f: number }> = ({ f }) => {
  const s = 1.9 - io(f, WALL + 4, WALL + 60) * 1.55, cell = 150;
  return (
    <AbsoluteFill style={{ background: "#F5F2EC", overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 960, top: 540, transform: `scale(${s})` }}>
        {Array.from({ length: 21 * 13 }, (_, k) => {
          const c = (k % 21) - 10, r = Math.floor(k / 21) - 6;
          return <div key={k} style={{ position: "absolute", left: c * (cell + 22) - cell / 2, top: r * (cell + 22) - cell / 2, width: cell, height: cell, borderRadius: 16, overflow: "hidden", opacity: 1 - Math.min(0.75, (Math.abs(c) + Math.abs(r)) / 22) }}><Pic src={WALL_PICS[(k * 7 + r + 100) % 4]} /></div>;
        })}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 430, textAlign: "center", opacity: fade(f, WALL + 34) }}>
        <span style={{ display: "inline-block", padding: "34px 70px", borderRadius: 40, background: C.cream, boxShadow: shadow }}><Type size={120}>Every open tab draws.</Type></span>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 8. the verbs, with the page ---------- */

const Ui: React.FC<{ f: number; live?: boolean }> = ({ f, live }) => {
  const second = f >= UI + 46, at = second ? UI + 46 : UI;
  return (
    <AbsoluteFill><Grid />
      <div style={{ position: "absolute", left: 100, top: 460, opacity: fade(f, at + 2, 5) }}><Type size={second ? 112 : 140} sun={second ? ALL : undefined}>{second ? "Get $LUMEO" : "Draw"}</Type></div>
      {!second && <Box x={760} y={330} w={1040} h={360} f={f} at={at} guides fill={C.ink}><Img src={A("pixels-on.png")} style={{ width: "100%", display: "block" }} /></Box>}
      {second && (
        <Box x={940} y={310} w={860} h={420} f={f} at={at} guides fill={C.ink}>
          <div style={{ padding: "60px 64px", color: C.cream, fontFamily: LIGHT }}>
            <div style={{ fontFamily: MONO, fontSize: 30, color: C.amber, letterSpacing: "0.06em" }}>{live ? "WALLETS HOLDING 3M $LUMEO" : "COMING SOON"}</div>
            <div style={{ fontSize: 66, fontWeight: 600, letterSpacing: "-0.03em", marginTop: 24, lineHeight: 1.1 }}>{live ? <>Paid from<br />the vault</> : <>For wallets holding<br />3M $LUMEO</>}</div>
            <div style={{ fontSize: 36, color: "#A49C93", marginTop: 28 }}>{live ? <>The dev wallet buys $LUMEO back<br />and puts it in the vault.</> : "The pictures your tab draws come back as $LUMEO."}</div>
          </div>
        </Box>
      )}
    </AbsoluteFill>
  );
};

const HoldThree = film(END, [OPEN, BAND, STEPS, WALL, SAID], [tick(SYM + 10), tick(SYM + 58), ["boom", BAND + 46, 0.35], tick(JOBS + 22), tick(JOBS + 40), tick(JOBS + 58), ...STEP_LINES.map((_, i) => tick(STEPS + 6 + i * 20, 0.3)), ["click", NAME + 44, 0.5], tick(BEATS + 2), tick(BEATS + 42), ["boom", BEATS + 82, 0.4], tick(UI + 2), ["click", UI + 48, 0.5]],
  ({ f }) => <OpenHold f={f + 40} />,
  ({ f }) => (f < BAND ? <Sym f={f} /> : f < JOBS ? <Band f={f} /> : f < STEPS ? <Jobs f={f} /> : f < NAME ? <Steps f={f} /> : f < BEATS ? <Name f={f} /> : f < WALL ? <Beats f={f} /> : f < UI ? <Wall f={f} /> : f < SAID ? <Ui f={f} /> : <Said f={f - SAID} src="shader:silk:56" a="Hold 3M $LUMEO." b="Coming soon." />));

/** Hold 3M, open today (from 2026-12-16): the same cut, its own opening, and where the $LUMEO comes from. */
const HoldOpen = film(END, [OPEN, BAND, STEPS, WALL, SAID], [tick(SYM + 10), tick(SYM + 58), ["boom", BAND + 46, 0.35], tick(JOBS + 22), tick(JOBS + 40), tick(JOBS + 58), ...STEP_LINES.map((_, i) => tick(STEPS + 6 + i * 20, 0.3)), ["click", NAME + 44, 0.5], ["boom", BEATS + 2, 0.4], tick(BEATS + 42), tick(BEATS + 82), tick(UI + 2), ["click", UI + 48, 0.5]],
  ({ f }) => <OpenLive f={f + 40} />,
  ({ f }) => (f < BAND ? <Sym f={f} live /> : f < JOBS ? <Band f={f} live /> : f < STEPS ? <Jobs f={f} /> : f < NAME ? <Steps f={f} /> : f < BEATS ? <Name f={f} live /> : f < WALL ? <Beats f={f} live /> : f < UI ? <Wall f={f} /> : f < SAID ? <Ui f={f} live /> : <Said f={f - SAID} src="shader:silk:56" a="Hold 3M $LUMEO." b="Open today." />));

export const HOLD = { HoldThree, HoldOpen };
