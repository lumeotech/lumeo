import React from "react";
import { AbsoluteFill, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Burst, C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { AdFrame, ListCard, type AdFrameProps } from "./AdFrame";
import { CA } from "./Demo";

/**
 * "Lumeo, so far": the recap of every update from 26 Nov to 11 Dec 2026, 16:9, about 62 s, no sound, in the light ad
 * look of updates 26 to 39 and the roadmap video. Core first (a brand studio for teams that post every day), then the
 * themes in the order the product is built (kit, checks, cards, proof, Hub, Community, languages, Design, ship to post),
 * then what is next (labelled not live yet) and the ad end frame with the CA chip.
 * Heroes are real stills already used in the update videos (public/ad, recorded on lumeo.technology with the header's
 * CA chip hidden; Hub stills come from the demo Hub and say so). Proof is the WETH mint, never a burn. GPU nodes appear
 * only under Next. Registered from its own entry, src/index-recap.tsx, so Root.tsx is untouched.
 */

export const RECAP_FPS = 30;

const INK = "#141211";
const SOFT = "#6F6A63";
const PAPER = "#F5F2EC";
const SHADOW = "0 50px 120px -40px rgba(40,25,15,.28), 0 0 0 1px rgba(20,18,17,.06)";
const SHADOW_SM = "0 18px 40px -18px rgba(40,25,15,.22), 0 0 0 1px rgba(20,18,17,.06)";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const sunset: React.CSSProperties = { backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" };

/* ---------- pieces (the roadmap video's, kept local) ---------- */

const OVERLAP = 12;

/** Warm paper with the sunset glow; slides up and away over its last frames, revealing the next scene beneath. */
const Sheet: React.FC<{ len: number; children: React.ReactNode }> = ({ len, children }) => {
  const f = useCurrentFrame();
  const out = io(f, len - OVERLAP, len);
  return (
    <AbsoluteFill style={{ background: PAPER, overflow: "hidden", transform: `translateY(${-1080 * out}px)`, boxShadow: out > 0 ? "0 40px 80px rgba(40,25,15,.25)" : undefined }}>
      <AbsoluteFill style={{ background: `radial-gradient(42% 55% at 72% 98%, rgba(255,107,53,.30), transparent 70%), radial-gradient(38% 50% at 96% 76%, rgba(224,52,140,.22), transparent 70%), radial-gradient(30% 40% at 30% 102%, rgba(255,182,39,.24), transparent 70%)` }} />
      {children}
    </AbsoluteFill>
  );
};

const Rise: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, children, style }) => {
  const f = useCurrentFrame();
  const t = io(f, at, at + 18);
  return <div style={{ opacity: t, transform: `translateY(${(1 - t) * 30}px)`, filter: `blur(${(1 - t) * 6}px)`, ...style }}>{children}</div>;
};

const Tags: React.FC<{ items: string[] }> = ({ items }) => (
  <div style={{ position: "absolute", left: 120, top: 80, display: "flex", gap: 14, alignItems: "center" }}>
    {items.map((s, i) => i === 0 ? (
      <span key={s} style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: MONO, fontSize: 24, color: INK, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(255,107,53,.55)", padding: "10px 20px 10px 14px", borderRadius: 12 }}><Burst size={26} />{s}</span>
    ) : (
      <span key={s} style={{ fontFamily: MONO, fontSize: 24, color: SOFT, boxShadow: "0 0 0 1.5px rgba(20,18,17,.14)", padding: "10px 20px", borderRadius: 12 }}>{s}</span>
    ))}
  </div>
);

/** Two lines at ad size: ink, then all in the sunset. */
const Headline: React.FC<{ a: string; b: string; size: number; at?: number }> = ({ a, b, size, at = 4 }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.0, letterSpacing: "-0.05em", whiteSpace: "nowrap" }}>
    <Rise at={at}><div style={{ color: INK }}>{a}</div></Rise>
    <Rise at={at + 6}><div style={{ ...sunset, paddingBottom: size * 0.14 }}>{b}</div></Rise>
  </div>
);

const Check: React.FC<{ ok: number; size?: number }> = ({ ok, size = 26 }) => (
  <span style={{ width: size, height: size, flexShrink: 0, borderRadius: 99, background: ok > 0.5 ? C.green : "rgba(20,18,17,.10)", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
    <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" style={{ opacity: ok }}><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </span>
);

/** A white pill that slides in, its check landing a moment later. */
const Pill: React.FC<{ text: string; at: number; size?: number }> = ({ text, at, size = 30 }) => {
  const f = useCurrentFrame();
  const t = io(f, at, at + 14);
  return (
    <span style={{ opacity: t, transform: `translateX(${(1 - t) * -36}px)`, display: "inline-flex", alignItems: "center", gap: 12, padding: `${size * 0.45}px ${size * 0.8}px ${size * 0.45}px ${size * 0.5}px`, borderRadius: 999, background: "#FFFFFF", boxShadow: SHADOW_SM, fontFamily: TEXT, fontWeight: 600, fontSize: size, color: INK, whiteSpace: "nowrap" }}>
      <Check ok={io(f, at + 10, at + 18)} size={size * 0.85} />
      {text}
    </span>
  );
};

/** A real still in a white frame. `crop` = [x, y, w, h] in the 1920x1080 source, to show one part of a screen. */
const Shot: React.FC<{ src: string; w: number; crop?: [number, number, number, number]; style?: React.CSSProperties }> = ({ src, w, crop, style }) => {
  const [cx, cy, cw, ch] = crop ?? [0, 0, 1920, 1080];
  const inner = w - (2 * w) / 90, k = inner / cw;
  return (
    <div style={{ width: w, padding: w / 90, borderRadius: w / 34, background: "#FFFFFF", boxShadow: SHADOW, ...style }}>
      <div style={{ width: inner, height: ch * k, overflow: "hidden", borderRadius: w / 48, position: "relative" }}>
        <Img src={staticFile(src)} style={{ position: "absolute", left: -cx * k, top: -cy * k, width: 1920 * k, height: 1080 * k }} />
      </div>
    </div>
  );
};

/** The hero on the right, tilted back, drifting in from the right. `label` names a demo Hub where the still shows one. */
const Hero: React.FC<{ src: string; crop?: [number, number, number, number]; w?: number; left?: number; top?: number; label?: string }> = ({ src, crop, w = 1080, left = 900, top = 250, label }) => {
  const f = useCurrentFrame();
  const t = io(f, 6, 34);
  return (
    <div style={{ position: "absolute", left: left + (1 - t) * 160, top: top + Math.sin(f / 26) * 5, opacity: t, transform: "perspective(2600px) rotateY(-12deg) rotateX(6deg) rotateZ(-1.5deg)", transformOrigin: "0% 50%" }}>
      <Shot src={src} w={w} crop={crop} />
      {label ? <span style={{ position: "absolute", left: 28, top: -22, fontFamily: MONO, fontSize: 20, color: INK, background: "#FFFFFF", padding: "8px 16px", borderRadius: 10, boxShadow: SHADOW_SM }}>{label}</span> : null}
    </div>
  );
};

/** One theme: tags, a two-line headline, three or four checked pills, the real still on the right. */
type ThemeProps = { len: number; tags: string[]; a: string; b: string; pills: string[]; hero: React.ReactNode; size?: number };
const Theme: React.FC<ThemeProps> = ({ len, tags, a, b, pills, hero, size = 104 }) => (
  <Sheet len={len}>
    {hero}
    <Tags items={tags} />
    <div style={{ position: "absolute", left: 112, top: 170 }}><Headline a={a} b={b} size={size} at={2} /></div>
    <div style={{ position: "absolute", left: 120, top: 170 + size * 2.3, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 18 }}>
      {pills.map((p, i) => <Pill key={p} text={p} at={22 + i * 12} />)}
    </div>
  </Sheet>
);

/* ---------- scenes ---------- */

const LENS = { core: 165, numbers: 165, kit: 140, checks: 150, cards: 140, proof: 145, hub: 140, community: 140, languages: 140, design: 140, ship: 140, next: 180 };
type SceneKey = keyof typeof LENS;
const OPEN = 110;
const END = 165;
const ORDER = Object.keys(LENS) as SceneKey[];
const STARTS = ORDER.reduce<number[]>((a, k, i) => [...a, i === 0 ? OPEN - OVERLAP : a[i - 1] + LENS[ORDER[i - 1]] - OVERLAP], []);
const END_AT = STARTS[STARTS.length - 1] + LENS.next - OVERLAP;
export const RECAP_FRAMES = END_AT + END;

const OPEN_FRAME: AdFrameProps = {
  tags: ["Recap", "26 Nov to 11 Dec", "Every update"],
  lines: ["Lumeo,", "so far."],
  hero: "ad/u37s-open.jpg",
  heroLabel: "Studio",
  heroLeft: 760,
  card: <ListCard title="THE RECAP" items={["Studio and kits", "Six checks", "Cards", "Proof", "Hub and Community", "Languages", "Design"]} scale={1.3} />,
  cta: "Every update, in one minute.",
  url: "lumeo.technology",
};

const END_FRAME: AdFrameProps = {
  tags: ["Recap", "On brand", "Provable"],
  lines: ["One brand.", "Every visual."],
  hero: "ad/ude-open.jpg",
  heroLabel: "Design",
  heroLeft: 840,
  cta: "A brand studio for teams posting daily.",
  url: "lumeo.technology",
  ca: CA,
};

/* The core: a brand studio for teams that post every day. */
const Core: React.FC = () => {
  const f = useCurrentFrame();
  const shots = ["v2/kit-lumeo.jpg", "v2/kit-midnight.jpg", "v2/kit-neon.jpg", "v2/kit-paper.jpg", "v2/kit-forest.jpg"];
  return (
    <Sheet len={LENS.core}>
      <Tags items={["What Lumeo is", "Brand kit", "Six checks"]} />
      <div style={{ position: "absolute", left: 112, top: 160 }}><Headline a="One brand kit." b="Every post on brand." size={112} at={2} /></div>
      <Rise at={20} style={{ position: "absolute", left: 120, top: 432, fontFamily: TEXT, fontWeight: 600, fontSize: 38, color: INK }}>A brand studio for teams that post every day.</Rise>
      <div style={{ position: "absolute", left: 120, top: 520, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 18 }}>
        <Pill text="Set your logo, colors and type once" at={40} />
        <Pill text="Say what happened in one sentence" at={52} />
        <Pill text="Every X format, laid out for you" at={64} />
        <Pill text="Six brand checks before any download" at={76} />
      </div>
      {shots.map((s, i) => {
        const t = io(f, 14 + i * 8, 40 + i * 8);
        const y = 470 + i * 104 + Math.sin((f + i * 20) / 30) * 5;
        return <Shot key={s} src={s} w={660} style={{ position: "absolute", left: 1130 + i * 22, top: y, opacity: t, transform: `translateX(${(1 - t) * 140}px) rotate(${-4 + i * 1.6}deg)` }} />;
      })}
    </Sheet>
  );
};

/* Sixteen days in numbers, each counting up. */
const NUMBERS: [number, string][] = [[37, "updates shipped"], [8, "card types"], [14, "languages"], [10, "ready-made kits"], [6, "brand checks"], [5, "X formats"]];
const Numbers: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <Sheet len={LENS.numbers}>
      <Tags items={["In numbers", "16 days"]} />
      <div style={{ position: "absolute", left: 112, top: 160 }}><Headline a="Sixteen days," b="thirty-seven updates." size={104} at={2} /></div>
      <div style={{ position: "absolute", left: 120, right: 120, top: 470, display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 28 }}>
        {NUMBERS.map(([n, label], i) => {
          const at = 26 + i * 8;
          return (
            <Rise key={label} at={at} style={{ padding: "26px 36px 30px", borderRadius: 28, background: "#FFFFFF", boxShadow: SHADOW_SM }}>
              <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 120, lineHeight: 1, letterSpacing: "-0.05em", ...(i === 0 ? sunset : { color: INK }), paddingBottom: 6 }}>{Math.round(n * io(f, at, at + 40))}</div>
              <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 34, color: SOFT }}>{label}</div>
            </Rise>
          );
        })}
      </div>
    </Sheet>
  );
};

/* Six checks tick in beside a real export, then 6/6. */
const CHECKS = ["Logo", "Clear space", "Color", "Contrast", "Safe area", "Text limits"];
const Checks: React.FC = () => {
  const f = useCurrentFrame();
  const done = io(f, 30 + CHECKS.length * 9, 30 + CHECKS.length * 9 + 12);
  return (
    <Sheet len={LENS.checks}>
      <Tags items={["Six checks", "Auto-fix", "/audit"]} />
      <div style={{ position: "absolute", left: 112, top: 170 }}><Headline a="Six checks," b="before any download." size={104} at={2} /></div>
      <div style={{ position: "absolute", left: 120, top: 420, display: "grid", gridTemplateColumns: "auto auto", gap: "18px 18px", justifyContent: "start" }}>
        {CHECKS.map((c, i) => <Pill key={c} text={c} at={26 + i * 9} />)}
      </div>
      <div style={{ position: "absolute", left: 120, top: 700, display: "flex", flexDirection: "column", gap: 14 }}>
        <Rise at={96} style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 34, color: INK }}>Auto-fix puts a broken layout back in one click.</Rise>
        <Rise at={106} style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 34, color: SOFT }}>Audit your old posts. Preview them the way X shows them.</Rise>
      </div>
      <Rise at={8} style={{ position: "absolute", left: 1130, top: 430 }}>
        <div style={{ position: "relative", transform: "perspective(2600px) rotateY(-10deg) rotateZ(-1.5deg)" }}>
          <Shot src="v2/kit-lumeo.jpg" w={700} />
          <span style={{ position: "absolute", right: -24, top: -30, display: "inline-flex", alignItems: "center", gap: 12, padding: "12px 24px 12px 14px", borderRadius: 999, background: "#FFFFFF", boxShadow: SHADOW_SM, fontFamily: MONO, fontWeight: 500, fontSize: 34, color: INK, transform: `scale(${0.8 + 0.2 * done})`, opacity: done }}>
            <Check ok={done} size={36} />6/6
          </span>
        </div>
      </Rise>
    </Sheet>
  );
};

/* Proof: the WETH mint with its QR ringed as it is read. */
const Proof: React.FC = () => {
  const f = useCurrentFrame();
  const scan = io(f, 60, 96);
  const W = 860, inner = W - (2 * W) / 90;
  return (
    <Sheet len={LENS.proof}>
      <Tags items={["Proof", "Robinhood Chain", "/check"]} />
      <div style={{ position: "absolute", left: 112, top: 170 }}><Headline a="Numbers that" b="prove themselves." size={104} at={2} /></div>
      <div style={{ position: "absolute", left: 120, top: 170 + 104 * 2.3, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 18 }}>
        <Pill text="The exact figure, read from the chain" at={22} />
        <Pill text="A proof QR on the image" at={34} />
        <Pill text="/check catches a copy with one digit changed" at={46} />
        <Pill text="A Verified badge for your own site" at={58} />
      </div>
      <Rise at={8} style={{ position: "absolute", left: 1010, top: 330 }}>
        <div style={{ position: "relative", transform: "perspective(2600px) rotateX(10deg) rotateZ(-2deg)", transformOrigin: "50% 0%" }}>
          <Shot src="v2/weth.jpg" w={W} />
          <div style={{ position: "absolute", left: W / 90 + inner * 0.8265, top: W / 90 + inner * 0.5625 * 0.72, width: inner * 0.113, height: inner * 0.113, borderRadius: 10, boxShadow: `0 0 0 ${4 + scan * 6}px rgba(61,220,151,${0.95 * Math.min(1, scan * 3)})` }} />
        </div>
      </Rise>
    </Sheet>
  );
};

/* Next: in the works, not live. Wording of the 10 Dec roadmap video; no update numbers, no dates. */
type Item = { t: string; d: string };
const NEXT: Item[] = [
  { t: "Faster GPU backgrounds", d: "Built and tested. Not switched on yet." },
  { t: "Send drafts to your scheduler", d: "Hand a finished post to the tool you use." },
  { t: "Your own rules, check 7", d: "Required disclaimers, banned claims, tickers." },
  { t: "Alt text in all 14 languages", d: "One for each language version." },
  { t: "Fake PnL spotting on /check", d: "Names the templates fake generators copy." },
  { t: "Signed receipts", d: "Each export's receipt as an onchain attestation." },
];
const Next: React.FC = () => (
  <Sheet len={LENS.next}>
    <Tags items={["Next", "Not live yet"]} />
    <div style={{ position: "absolute", left: 112, top: 160 }}><Headline a="Next," b="in the works." size={104} at={2} /></div>
    <div style={{ position: "absolute", left: 120, right: 120, top: 430, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
      {NEXT.map((it, i) => (
        <Rise key={it.t} at={24 + i * 8} style={{ display: "flex", gap: 24, alignItems: "flex-start", padding: "24px 30px", borderRadius: 24, background: "#FFFFFF", boxShadow: SHADOW_SM }}>
          <span style={{ flexShrink: 0, width: 50, height: 50, borderRadius: 14, background: C.amber, display: "inline-flex", alignItems: "center", justifyContent: "center", fontFamily: MONO, fontWeight: 500, fontSize: 23, color: INK }}>{String(i + 1).padStart(2, "0")}</span>
          <div>
            <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 40, lineHeight: 1.1, letterSpacing: "-0.015em", color: INK }}>{it.t}</div>
            <div style={{ marginTop: 6, fontFamily: TEXT, fontWeight: 500, fontSize: 29, lineHeight: 1.25, color: SOFT }}>{it.d}</div>
          </div>
        </Rise>
      ))}
    </div>
  </Sheet>
);

const SCENES: Record<SceneKey, React.FC> = {
  core: Core,
  numbers: Numbers,
  kit: () => <Theme len={LENS.kit} tags={["Studio", "Brand kit"]} a="Your brand," b="set once." pills={["A kit from your website or X handle", "10 ready-made kits, one click each", "A kit library, one kit per client", "An AI art director: three directions"]} hero={<Hero src="ad/u39-open.jpg" />} />,
  checks: Checks,
  cards: () => <Theme len={LENS.cards} tags={["Cards", "Post, square, story"]} a="Every card," b="on brand." pills={["8 card types, from PnL to Partnership", "A PnL share card that moves", "Download it as a video"]} hero={<Hero src="ad/u37s-open.jpg" />} />,
  proof: Proof,
  hub: () => <Theme len={LENS.hub} tags={["Hub", "/b/your-project"]} a="One official" b="brand page." pills={["Only your domain's owner can publish it", "Counts: posts on brand, posts with proof", "A Build Record of what you ship", "Community remix, approved by the team"]} hero={<Hero src="ad/u35-open.jpg" label="Demo Hub" />} />,
  community: () => <Theme len={LENS.community} tags={["Community", "/community"]} size={96} a="Other teams'" b="layouts, your kit." pills={["Teams share a layout, never their brand", "Drawn in your logo, colors and type", "Checked by the same six checks"]} hero={<Hero src="ad/com-open.jpg" />} />,
  languages: () => <Theme len={LENS.languages} tags={["Languages", "14"]} a="14 languages," b="figures exact." pills={["Japanese, Korean, Chinese, Hindi, Thai", "Arabic reads right to left", "Every language in one ZIP"]} hero={<Hero src="ad/u34-open.jpg" crop={[1450, 128, 310, 470]} w={560} left={1180} top={190} />} />,
  design: () => <Theme len={LENS.design} tags={["Design", "Templates"]} a="Design freely," b="stay on brand." pills={["A design editor, checked as you work", "One frame becomes every X format", "Ad and post templates in your kit", "Your own post as a template"]} hero={<Hero src="ad/ude-end.jpg" />} />,
  ship: () => <Theme len={LENS.ship} tags={["Ship to post", "Drafts only"]} a="What you ship," b="drafted for you." pills={["A new release becomes a draft post", "API v1: one request, one visual", "A person always posts"]} hero={<Hero src="ad/u30-open.jpg" label="Demo Hub" />} />,
  next: Next,
};

/** Each scene slides up to reveal the next beneath it, so later scenes are drawn first. */
export const Recap: React.FC = () => (
  <AbsoluteFill style={{ background: PAPER, overflow: "hidden" }}>
    <Sequence from={END_AT}><AdFrame {...END_FRAME} /></Sequence>
    {ORDER.map((k, i) => [k, i] as const).reverse().map(([k, i]) => {
      const S = SCENES[k];
      return <Sequence key={k} from={STARTS[i]} durationInFrames={LENS[k]}><S /></Sequence>;
    })}
    <Sequence durationInFrames={OPEN}><AdFrame {...OPEN_FRAME} fadeOutAt={OPEN} fadeOut={OVERLAP} /></Sequence>
  </AbsoluteFill>
);

/** Frame where each scene starts, for stills: npx remotion still src/index-recap.tsx Recap out.png --frame=N */
export const RECAP_STARTS = Object.fromEntries(ORDER.map((k, i) => [k, STARTS[i]]));
