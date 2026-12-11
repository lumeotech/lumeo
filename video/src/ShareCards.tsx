import React, { useId, useMemo } from "react";
import { AbsoluteFill, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { createTimeline, stagger } from "animejs";
import { loadFont as loadText } from "@remotion/google-fonts/InstrumentSans";
import { planCard } from "../../src/lib/cards.ts";
import { formatById, type FormatId } from "../../src/lib/formats.ts";
import { SAMPLE_KIT, type Kit } from "../../src/lib/kit.ts";
import type { Layout } from "../../src/lib/layout.ts";
import { manualWords, PNL_EXAMPLE, pnlSpec, type ManualInput, type PnlWords } from "../../src/lib/pnl-card.ts";
import LayoutSvg from "../../src/components/LayoutSvg";
import { cardMotion, frameOf } from "../../src/components/cards/motion";
import { Burst, DISPLAY, MONO, io } from "./Ad";
import { AD_OVERLAP, AdFrame, type AdFrameProps, AdSection, type AdSectionProps, type Clip, ListCard, adSectionLen } from "./AdFrame";

/**
 * The share cards video (deployed 2026-12-11, Worker c2bb8d4a), 16:9 in the light ad look, made with Remotion and
 * anime.js. The animated cards are not a recording: they are the site's own share cards (planned by src/lib/cards.ts,
 * drawn by src/components/LayoutSvg) and their entrance is the site's own anime.js timeline (cardMotion), seeked to
 * each video frame, so the video shows exactly the motion Card Studio plays and exports. The scene titles also come in
 * on anime.js timelines. Between them, recordings of the live site (public/rec/rshare/, not committed, from
 * scripts/record-share-cards.mjs): typing a long and a short trade, Play the motion, Download video, the ad templates.
 * Render with --config=remotion.site.config.js.
 */

const TEXT = loadText("normal", { weights: ["500", "600", "700"], subsets: ["latin"] }).fontFamily;
const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const INK = "#141211";
const SOFT = "#6F6A63";
const SUNSET = "linear-gradient(100deg, #FFB627, #FF6B35 34%, #E0348C 68%, #7B3FE4)";
const SHADOW = "0 50px 120px -40px rgba(40,25,15,.32), 0 0 0 1px rgba(20,18,17,.06)";
const FPS = 30;

/* ---------- the cards: real plans, real motion ---------- */

const kitOf = (name: string, logo: string, colors: string[]): Kit => ({
  ...SAMPLE_KIT, name, logo: { src: staticFile(`teaser/${logo}`), aspect: 1 },
  colors: colors.map((value, i) => ({ role: (["ground", "accent", "text", "extra"] as const)[i], value })),
});
const LUMEO = kitOf("Lumeo", "lumeo-icon.svg", ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"]);
const ORBIT = kitOf("Orbit", "orbit-logo.svg", ["#F4F1EA", "#2F5BEA", "#121417", "#FF6B35"]);
const NOVA = kitOf("Nova", "nova-logo.svg", ["#1B1030", "#FF4D8D", "#FFF4EC", "#8A5CF6"]);

const trade = (m: Partial<ManualInput>) => pnlSpec(manualWords({ ...PNL_EXAMPLE, ...m }) as PnlWords);
const share = (kit: Kit, format: FormatId, m: Partial<ManualInput>) => {
  const l = planCard(kit, formatById(format)!, trade(m)).find((x) => x.variant === "share" && x.pass);
  if (!l) throw new Error(`no share card for ${kit.name} ${format}`);
  return { kit, layout: l };
};

/**
 * One share card playing its entrance from frame `at`: the site's anime.js timeline is seeked to this frame, its
 * poses become CSS on the card's layer groups (as the preview does), and the counting figure goes in the layout.
 */
const AnimeCard: React.FC<{ kit: Kit; layout: Layout; at: number; width: number }> = ({ kit, layout, at, width }) => {
  const frame = useCurrentFrame();
  const id = useId().replace(/:/g, "");
  const m = useMemo(() => cardMotion(layout, { autoplay: false }), [layout]);
  m.tl.seek(Math.max(0, Math.min(((frame - at) / FPS) * 1000, m.tl.duration)));
  const { layout: shown } = frameOf(m, layout);
  const css = m.poses.map((p, i) => p && `.${id} g[data-li="${i}"]{transform-box:fill-box;transform-origin:center;opacity:${p.alpha};transform:translate(${p.dx}px,${p.dy}px) scale(${p.scale});${p.wipe < 1 ? `clip-path:inset(-50% ${(1 - p.wipe) * 100}% -50% 0);` : ""}}`).filter(Boolean).join("");
  const vars = { "--font-display": DISPLAY, "--font-text": TEXT, "--font-jetbrains": MONO } as React.CSSProperties;
  return (
    <div className={id} style={{ width, borderRadius: 22, overflow: "hidden", boxShadow: SHADOW, ...vars }}>
      <style>{css}</style>
      <LayoutSvg layout={shown} logoSrc={kit.logo.src} bg={{ imageUrl: null, palette: kit.colors.map((c) => c.value), seed: 1, style: "glow" }} label={`${kit.name} share card`} />
    </div>
  );
};

/* ---------- titles on an anime.js timeline ---------- */

/** The title's words rise in one after another (anime.js stagger), the accent words in the sunset. */
const AnimeTitle: React.FC<{ text: string; accent: string; size: number; at?: number }> = ({ text, accent, size, at = 0 }) => {
  const frame = useCurrentFrame();
  const words = text.split(" ");
  const cut = words.length - (accent ? accent.split(" ").length : 0);
  const { tl, state } = useMemo(() => {
    const state = words.map(() => ({ y: size * 0.5, o: 0 }));
    const tl = createTimeline({ autoplay: false });
    tl.add(state, { y: [size * 0.5, 0], o: [0, 1], duration: 700, ease: "outExpo", delay: stagger(70) }, 0);
    return { tl, state };
  }, [text, size]);
  tl.seek(Math.max(0, ((frame - at) / FPS) * 1000));
  return (
    <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.05, letterSpacing: "-0.045em", whiteSpace: "nowrap", paddingBottom: 12 }}>
      {words.map((w, i) => (
        <span key={i} style={{ display: "inline-block", marginRight: "0.24em", opacity: state[i].o, transform: `translateY(${state[i].y}px)`, ...(i >= cut ? { backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" } : { color: INK }) }}>{w}</span>
      ))}
    </div>
  );
};

const Tags: React.FC<{ label: string; chips: string[] }> = ({ label, chips }) => (
  <div style={{ position: "absolute", left: 120, top: 70, display: "flex", gap: 14, alignItems: "center" }}>
    <span style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: MONO, fontSize: 24, color: INK, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(255,107,53,.55)", padding: "10px 20px 10px 14px", borderRadius: 12 }}><Burst size={26} />{label}</span>
    {chips.map((t) => <span key={t} style={{ fontFamily: MONO, fontSize: 24, color: SOFT, boxShadow: "0 0 0 1.5px rgba(20,18,17,.14)", padding: "10px 20px", borderRadius: 12 }}>{t}</span>)}
  </div>
);

/** A scene on warm paper that slides up and away at its end, like the recorded sections. */
const Paper: React.FC<{ len: number; children: React.ReactNode }> = ({ len, children }) => {
  const frame = useCurrentFrame();
  const out = io(frame, len - AD_OVERLAP, len);
  return (
    <AbsoluteFill style={{ background: "#F5F2EC", overflow: "hidden", transform: `translateY(${-1080 * out}px)`, boxShadow: out > 0 ? "0 40px 80px rgba(40,25,15,.25)" : undefined }}>
      <AbsoluteFill style={{ background: "radial-gradient(42% 55% at 70% 96%, rgba(255,107,53,.34), transparent 70%), radial-gradient(38% 50% at 94% 74%, rgba(224,52,140,.24), transparent 70%), radial-gradient(30% 40% at 30% 100%, rgba(255,182,39,.26), transparent 70%)" }} />
      {children}
    </AbsoluteFill>
  );
};

/* ---------- the two anime.js scenes ---------- */

const ONE = share(LUMEO, "post-16x9", { token: "BTC", quote: "USDT", entry: "96400", exit: "98950", amount: "0.5", held: "6h 12m", side: "long", leverage: "10" });
const SCENE_ONE = 165;
const OneCard: React.FC = () => (
  <Paper len={SCENE_ONE}>
    <Tags label="Share card" chips={["Your kit", "Six checks"]} />
    <div style={{ position: "absolute", left: 114, top: 140 }}><AnimeTitle text="Every trade, on brand." accent="on brand." size={104} /></div>
    <div style={{ position: "absolute", left: 300, top: 318, transform: "perspective(2600px) rotateX(6deg)", transformOrigin: "50% 0%" }}>
      <AnimeCard {...ONE} at={14} width={1320} />
    </div>
  </Paper>
);

const SHORT = share(ORBIT, "square", { token: "SOL", quote: "USDC", entry: "182.4", exit: "189.1", amount: "40", held: "2h", side: "short", leverage: "5" });
const STORY = share(NOVA, "story", { token: "ETH", quote: "USDT", entry: "3420", exit: "3611", amount: "2", held: "1d", side: "long", leverage: "20" });
const SPOT = share(LUMEO, "square", {});
const SCENE_THREE = 180;
const ThreeCards: React.FC = () => (
  <Paper len={SCENE_THREE}>
    <Tags label="Any DEX or CEX" chips={["Spot", "Long", "Short", "Leverage"]} />
    <div style={{ position: "absolute", left: 114, top: 140 }}><AnimeTitle text="Long, short or spot." accent="or spot." size={104} /></div>
    <div style={{ position: "absolute", left: 150, top: 340 }}><AnimeCard {...SHORT} at={16} width={560} /></div>
    <div style={{ position: "absolute", left: 750, top: 318 }}><AnimeCard {...STORY} at={30} width={420} /></div>
    <div style={{ position: "absolute", left: 1210, top: 340 }}><AnimeCard {...SPOT} at={44} width={560} /></div>
  </Paper>
);

/* ---------- recordings and the whole timeline ---------- */

const s = (sec: number) => Math.round(sec * FPS);
const part = (file: string, total: number, from: number, to: number, zoom?: number, origin?: string): Clip => {
  const frames = Math.floor(total * FPS);
  return { file: `rshare/${file}.mp4`, frames, trimStart: s(from), trimEnd: frames - s(to), zoom, origin };
};

export const SHARE_CARDS: { open: AdFrameProps; sections: AdSectionProps[]; end: AdFrameProps } = {
  open: {
    tags: ["Brand studio", "PnL cards", "Ad templates"], lines: ["Your trades,", "on brand."], hero: "ad/u37s-open.jpg", heroLabel: "Card Studio",
    card: <ListCard title="EVERY SHARE CARD" items={["Your logo and colors", "Gain in green, loss in red", "Moves, then holds still", "PNG or video"]} scale={1.35} />,
    heroLeft: 780, cta: "Cards your team posts every day.", url: "lumeo.technology",
  },
  sections: [
    { label: "Card Studio", title: "Type the trade.", accent: ["the trade."], chips: ["Entry, exit, amount"], clip: part("s-pnl", 30.1, 12.4, 18.6, 1.25, "62% 40%") },
    { label: "Side", title: "Long or short, with leverage.", accent: ["with leverage."], chips: ["Gain green", "Loss red"], clip: part("s-pnl", 30.1, 19.0, 28.6, 1.7, "36% 38%") },
    { label: "Motion", title: "Press play. It moves.", accent: ["It moves."], chips: ["anime.js", "Every format"], clip: part("s-motion", 14.933, 0.8, 10.6, 1.5, "40% 45%") },
    { label: "Video", title: "Download it as a video.", accent: ["a video."], chips: ["MP4", "Made in your browser"], clip: part("s-video", 12.4, 0.8, 11.6, 1.35, "80% 50%") },
    { label: "Ad templates", title: "Ads, drawn in your kit.", accent: ["your kit."], chips: ["Ribbon", "Two-tone", "Big number", "Color field"], clip: part("s-ads", 23.967, 10.6, 22.8, 1.55, "28% 22%") },
  ],
  end: {
    tags: ["Brand studio", "PnL cards", "Ad templates"], lines: ["Share the trade,", "keep the brand."], hero: "ad/u37s-end.jpg", heroLabel: "Studio", heroLeft: 780,
    cta: "Make one in Studio.", url: "lumeo.technology/studio", ca: CA,
  },
};

type Scene = { len: number; node: React.ReactNode };
const AD_OPEN = 96;
const END = 165;
const scenes = (): Scene[] => {
  const rec = SHARE_CARDS.sections.map((x) => ({ len: adSectionLen(x), node: <AdSection s={x} /> }));
  const one = { len: SCENE_ONE, node: <OneCard /> }, three = { len: SCENE_THREE, node: <ThreeCards /> };
  // the anime.js card, the typed trades, the three cards, then motion, video and the ad templates
  return [one, ...rec.slice(0, 2), three, ...rec.slice(2)];
};
const timeline = () => {
  const list = scenes();
  const starts = list.reduce<number[]>((a, x, i) => [...a, i === 0 ? AD_OPEN - AD_OVERLAP : a[i - 1] + list[i - 1].len - AD_OVERLAP], []);
  const endAt = starts[starts.length - 1] + list[list.length - 1].len - AD_OVERLAP;
  return { list, starts, endAt, total: endAt + END };
};
export const SHARE_CARDS_FRAMES = timeline().total;

/** Each scene slides up to reveal the next beneath it, so later scenes are drawn first. */
export const ShareCards: React.FC = () => {
  const { list, starts, endAt } = timeline();
  useVideoConfig();
  return (
    <AbsoluteFill style={{ background: "#F5F2EC", overflow: "hidden" }}>
      <Sequence from={endAt}><AdFrame {...SHARE_CARDS.end} /></Sequence>
      {list.map((x, i) => [x, i] as const).reverse().map(([x, i]) => <Sequence key={i} from={starts[i]} durationInFrames={x.len}>{x.node}</Sequence>)}
      <Sequence durationInFrames={AD_OPEN}><AdFrame {...SHARE_CARDS.open} fadeOutAt={AD_OPEN} fadeOut={AD_OVERLAP} /></Sequence>
    </AbsoluteFill>
  );
};
