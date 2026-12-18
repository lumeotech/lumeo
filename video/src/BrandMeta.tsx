import React from "react";
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, io, MONO } from "./Ad";
import { CA } from "./Demo";
import { ALL, Type } from "./HolderFilm";
import { LIGHT } from "./StyleStudy";
import { Coin, mix, Pic, pow, sp } from "./WeekRecap";

/**
 * Brand meta explainer, 15 s: what the brand meta is (one look on every post) and the shortest way in, three steps on the
 * live site with Lumeo's own site as the link (scripts/record-brand-meta.mjs): paste the link, the kit is read, write and
 * download. Its own look: a cream ground with a numbered rail on the left, the live captures as a stack of cards that
 * rise and push the last one back, and a dark end panel the coin sits on. Real logos only: Base, BNB Chain, Solana, Lumeo.
 */
export const META_FRAMES = 900;
const META = 150, STEP1 = 330, STEP2 = 480, STEP3 = 630, END = 780;
const CREAM = "#F4F1EA", INK = "#0B0A0A", MUTE = "#7D776F";
const STEPS = [
  { at: STEP1, n: "01", title: "Paste your link", note: "site, @handle, repo or CA" },
  { at: STEP2, n: "02", title: "Kit in a second", note: "logo, colors and type, read for you" },
  { at: STEP3, n: "03", title: "Write it. Download.", note: "every format, six checks passed" },
];
const MESS = ["neon-st", "candy-sq", "cast-forest", "mono-sq", "ocean-sq", "cast-lime", "signal-st", "paper-sq"];
const post = (id: string) => ({ src: `week-recap/${id}.jpg`, w: id.endsWith("-st") ? 360 : id.startsWith("cast-") ? 200 : 260, ratio: id.endsWith("-st") ? 9 / 16 : id.startsWith("cast-") ? 16 / 9 : 1 });

/** A line of type that rises out of its own baseline. */
const Line: React.FC<{ f: number; at: number; children: React.ReactNode }> = ({ f, at, children }) => {
  const t = Math.min(1, sp(f, at, 18, 120));
  return <div style={{ overflow: "hidden", paddingBottom: "0.1em" }}><div style={{ transform: `translateY(${(1 - t) * 110}%)` }}>{children}</div></div>;
};

/** Part of a live capture (1600 x 928 CSS px, two pictures per pixel), shown `width` wide. */
const Shot: React.FC<{ src: string; crop: { x: number; y: number; w: number; h: number }; width: number; full?: { w: number; h: number }; children?: React.ReactNode }> = ({ src, crop, width, full = { w: 1600, h: 928 }, children }) => {
  const k = width / crop.w;
  return (
    <div style={{ position: "relative", width, height: crop.h * k, overflow: "hidden", borderRadius: 30, background: INK, boxShadow: "0 0 0 2px rgba(11,10,10,.9), 0 60px 90px -40px rgba(40,20,10,.55)" }}>
      <Img src={staticFile(src)} style={{ position: "absolute", left: -crop.x * k, top: -crop.y * k, width: full.w * k, height: full.h * k, maxWidth: "none" }} />
      {children}
    </div>
  );
};

/** One card of the stack: rises from below at `at`, is pushed back and up when the next one comes at `next`. */
const Card: React.FC<{ f: number; at: number; next: number; children: React.ReactNode }> = ({ f, at, next, children }) => {
  if (f < at - 2 || f > next + 30) return null;
  const rise = Math.min(1, sp(f, at, 17, 90)), back = pow(f, next - 4, next + 22, 2);
  return (
    <div style={{ position: "absolute", left: 780, top: 150, width: 1080, height: 800, perspective: 2200, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ transform: `translateY(${(1 - rise) * 900 - back * 420}px) rotateX(${(1 - rise) * 22 + back * -18}deg) scale(${1 - back * 0.16})`, opacity: 1 - back, transformOrigin: "50% 100%" }}>{children}</div>
    </div>
  );
};

const Click: React.FC<{ f: number; at: number; x: number; y: number }> = ({ f, at, x, y }) => {
  const t = io(f, at, at + 22);
  if (t <= 0 || t >= 1) return null;
  return <div style={{ position: "absolute", left: x - 120 * t, top: y - 120 * t, width: 240 * t, height: 240 * t, borderRadius: 999, border: `6px solid ${C.ember}`, opacity: 1 - t }} />;
};

const ChainLogo: React.FC<{ file: string; h: number; w?: number }> = ({ file, h, w = h }) => <Img src={staticFile(`chains/${file}.svg`)} style={{ height: h, width: w, display: "block" }} />;

/** Frame 0 is the thumbnail: the question, a pile of posts in eight different looks, the coin. Then the meta lands. */
const Open: React.FC<{ f: number }> = ({ f }) => {
  const away = pow(f, META - 10, META + 20, 2), coinGo = sp(f, META - 6, 18, 80);
  return (
    <AbsoluteFill>
      {MESS.map((id, i) => {
        const p = post(id), x = 120 + (i % 4) * 250 + (i > 3 ? 110 : 0), y = 430 + Math.floor(i / 4) * 280 + (i % 2) * 30, rot = [-11, 7, -4, 13, 6, -9, 10, -6][i];
        return <div key={id} style={{ position: "absolute", left: x - away * (900 + i * 80), top: y + Math.sin(f / 24 + i) * 8, width: p.w, height: p.w / p.ratio > 360 ? 360 : p.w / p.ratio, borderRadius: 18, overflow: "hidden", transform: `rotate(${rot + Math.sin(f / 30 + i * 2) * 2}deg)`, boxShadow: "0 24px 40px -14px rgba(40,20,10,.45)" }}><Pic src={p.src} /></div>;
      })}
      <Coin x={mix(1480, 2300, coinGo)} y={mix(560, 300, coinGo)} r={mix(270, 120, coinGo)} turn={-0.7 + f / 150} shadow="0 50px 50px rgba(40,20,10,.35)" />
      <div style={{ position: "absolute", left: 110, top: 80, opacity: 1 - io(f, META - 18, META) }}>
        <Type size={116}>Every post looks</Type>
        <Type size={116} sun={ALL}>like another project?</Type>
      </div>
    </AbsoluteFill>
  );
};

/** The brand meta: one look on every post, shown by the live All formats view. */
const Meta: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill>
    <div style={{ position: "absolute", left: 110, top: 300, width: 640 }}>
      <div style={{ fontFamily: MONO, fontWeight: 600, fontSize: 30, letterSpacing: "0.14em", color: C.ember }}><Line f={f} at={4}>THE BRAND META</Line></div>
      <div style={{ marginTop: 26 }}><Line f={f} at={10}><Type size={104}>One brand,</Type></Line></div>
      <Line f={f} at={18}><Type size={104} sun={ALL}>every visual.</Type></Line>
      <div style={{ marginTop: 34, fontFamily: LIGHT, fontSize: 38, lineHeight: 1.3, color: MUTE, opacity: io(f, 30, 50) }}>Same logo, colors and type on every post, so people know it is you before they read it.</div>
    </div>
  </AbsoluteFill>
);

/** The rail: three numbered steps, the live one lit. */
const Rail: React.FC<{ f: number }> = ({ f }) => (
  <div style={{ position: "absolute", left: 110, top: 220, display: "flex", flexDirection: "column", gap: 70 }}>
    {STEPS.map((s, i) => {
      const on = io(f, s.at - STEP1, s.at - STEP1 + 12) - (i < 2 ? io(f, STEPS[i + 1].at - STEP1, STEPS[i + 1].at - STEP1 + 12) * 0.62 : 0), enter = Math.min(1, sp(f, i * 5, 17, 110));
      return (
        <div key={s.n} style={{ display: "flex", gap: 30, alignItems: "flex-start", opacity: enter * (0.38 + on * 0.62), transform: `translateX(${(1 - enter) * -80}px)` }}>
          <div style={{ fontFamily: LIGHT, fontWeight: 700, fontSize: 84, letterSpacing: "-0.05em", lineHeight: 1, width: 120, backgroundImage: on > 0.5 ? ALL : "none", WebkitBackgroundClip: on > 0.5 ? "text" : undefined, color: on > 0.5 ? "transparent" : INK }}>{s.n}</div>
          <div style={{ width: 460 }}>
            <div style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 52, letterSpacing: "-0.035em", lineHeight: 1.05, color: INK }}>{s.title}</div>
            <div style={{ marginTop: 10, fontFamily: MONO, fontWeight: 500, fontSize: 25, color: MUTE }}>{s.note}</div>
            {i === 0 && (
              <div style={{ marginTop: 18, display: "flex", gap: 18, alignItems: "center", opacity: io(f, 30, 44) }}>
                <span style={{ fontFamily: MONO, fontSize: 22, color: MUTE }}>CA on</span>
                <ChainLogo file="base-lockup" h={30} w={118} /><ChainLogo file="bnb" h={40} /><ChainLogo file="solana" h={40} />
              </div>
            )}
          </div>
        </div>
      );
    })}
  </div>
);

const LINK = "lumeo.technology";
const Steps: React.FC<{ f: number }> = ({ f }) => {
  const typed = Math.round(LINK.length * io(f, 8, 64)), zoom = io(f, STEP3 - STEP1 + 40, STEP3 - STEP1 + 110);
  return (
    <AbsoluteFill>
      <Card f={f} at={0} next={STEP2 - STEP1}>
        <Shot src={`brand-meta/type-${String(typed).padStart(2, "0")}.jpg`} crop={{ x: 0, y: 0, w: 740, h: 300 }} full={{ w: 740, h: 300 }} width={1020}>
          <Click f={f} at={92} x={487 * (1020 / 740)} y={208 * (1020 / 740)} />
        </Shot>
      </Card>
      <Card f={f} at={STEP2 - STEP1} next={STEP3 - STEP1}>
        <div style={{ position: "relative" }}>
          <Shot src="brand-meta/kit.jpg" crop={{ x: 0, y: 0, w: 1280, h: 822 }} full={{ w: 1280, h: 822 }} width={1040} />
          <div style={{ position: "absolute", left: 18, top: -70, fontFamily: MONO, fontWeight: 600, fontSize: 30, color: INK, background: CREAM, padding: "10px 22px", borderRadius: 999, boxShadow: `0 0 0 3px ${C.ember}`, opacity: io(f, STEP2 - STEP1 + 26, STEP2 - STEP1 + 40) }}>read in 0.4 s · from lumeo.technology</div>
        </div>
      </Card>
      <Card f={f} at={STEP3 - STEP1} next={END - STEP1 + 40}>
        <div style={{ width: 1060, height: 648, overflow: "hidden", borderRadius: 30 }}>
          <div style={{ transform: `scale(${mix(1, 1.4, zoom)})`, transformOrigin: "100% 96%" }}>
            <Shot src="brand-meta/studio.jpg" crop={{ x: 262, y: 110, w: 1338, h: 818 }} width={1060}>
              <Click f={f} at={STEP3 - STEP1 + 118} x={(1297 + 120 - 262) * (1060 / 1338)} y={(803 + 20 - 110) * (1060 / 1338)} />
            </Shot>
          </div>
        </div>
      </Card>
      <Rail f={f} />
    </AbsoluteFill>
  );
};

/** The end: a dark panel with the full Lumeo logo, the coin standing on its top edge. */
const End: React.FC<{ f: number }> = ({ f }) => {
  const panel = Math.min(1, sp(f, 0, 17, 90)), drop = sp(f, 8, 13, 90);
  const rise = (at: number): React.CSSProperties => { const u = Math.min(1, sp(f, at, 17)); return { opacity: u, transform: `translateY(${(1 - u) * 30}px)` }; };
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 260, top: 240, width: 1400, height: 730, borderRadius: 48, background: INK, transform: `translateY(${(1 - panel) * 800}px)`, boxShadow: "0 60px 100px -50px rgba(40,20,10,.6)", display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 160, gap: 30 }}>
        <Img src={staticFile("series/lumeo-logo-on-dark.svg")} style={{ width: 620, ...rise(16) }} />
        <div style={{ ...rise(26), fontFamily: MONO, fontWeight: 600, fontSize: 34, color: "#C9C2B8" }}>Paste a link. Get the kit. Post.</div>
          <span style={{ ...rise(34), fontFamily: MONO, fontWeight: 600, fontSize: 50, color: INK, background: CREAM, borderRadius: 999, padding: "18px 44px" }}>lumeo.technology</span>
          <span style={{ ...rise(42), display: "inline-flex", alignItems: "center", gap: 16, padding: "10px 28px 10px 10px", borderRadius: 999, background: "#1C1917", boxShadow: "0 0 0 2px rgba(244,241,234,.14)" }}>
            <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 24, color: INK, background: ALL, padding: "9px 18px", borderRadius: 999, whiteSpace: "nowrap" }}>$LUMEO CA</span>
            <span style={{ fontFamily: MONO, fontSize: 28, color: CREAM }}>{CA}</span>
          </span>
      </div>
      <Coin x={960} y={mix(-300, 240, drop)} r={140} turn={0.3 + f / 120} shadow="0 40px 40px rgba(0,0,0,.45)" />
      <div style={{ position: "absolute", left: 0, right: 0, top: 1000, textAlign: "center", fontFamily: MONO, fontWeight: 600, fontSize: 32, color: MUTE, ...rise(52) }}>Built on Robinhood Chain.</div>
    </AbsoluteFill>
  );
};

type Sound = [file: string, at: number, volume: number];
const SOUNDS: Sound[] = [
  ["whoosh", META - 12, 0.3], ["lock", META + 10, 0.35],
  ...[STEP1, STEP2, STEP3].map((at): Sound => ["whoosh", at - 10, 0.28]),
  ...Array.from({ length: 10 }, (_, i): Sound => ["key", STEP1 + 10 + i * 5, 0.25]), ["click", STEP1 + 92, 0.5],
  ["tick", STEP2 + 30, 0.45], ["click", STEP3 + 118, 0.5], ["boom", END + 20, 0.3],
];

export const BrandMeta: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: CREAM, overflow: "hidden" }}>
      {f < META + 40 && <Open f={f} />}
      {f >= META && f < STEP1 + 20 && <div style={{ opacity: 1 - io(f, STEP1 - 14, STEP1 + 6) }}><Meta f={f - META} /></div>}
      {f >= META && f < STEP1 + 30 && (
        <Card f={f} at={META + 6} next={STEP1}>
          <Shot src="brand-meta/formats.jpg" crop={{ x: 262, y: 30, w: 740, h: 620 }} width={900} />
        </Card>
      )}
      {f >= STEP1 && f < END + 40 && <div style={{ opacity: 1 - io(f, END, END + 16) }}><Steps f={f - STEP1} /></div>}
      {f >= END && <End f={f - END} />}
      <Audio src={staticFile("audio/lumeo-brand-meta.wav")} volume={0.9} />
      {SOUNDS.map(([s, at, volume], i) => <Sequence key={i} from={at} layout="none"><Audio src={staticFile(`v2/sfx/${s}.wav`)} volume={volume} /></Sequence>)}
    </AbsoluteFill>
  );
};
