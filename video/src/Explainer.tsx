import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { AD_OVERLAP, AdFrame, type AdFrameProps, AdSection, type AdSectionProps, type Clip, ListCard, adSectionLen } from "./AdFrame";

/**
 * "What Lumeo is for": a short explainer (about 38 s, 16:9) for people who still don't get what Lumeo does, in the light
 * ad look. A flat hook on frame 0 (a problem the viewer feels), the answer, three beats on real recordings from
 * lumeo.technology (the kit, one sentence, a transaction read from the chain with its proof page), where it runs today,
 * and who it is for, with the CA chip on the end card only.
 * The transaction is a WETH mint on Robinhood Chain (someone wrapping ETH), never a burn; on the proof page the
 * recipient's address is blurred by the recorder. Recordings in public/rec/explain/ (not committed), stills in public/ad/.
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const s = (sec: number) => Math.round(sec * 30);
const part = (file: string, total: number, from: number, to: number, zoom?: number, origin?: string): Clip => {
  const frames = Math.floor(total * 30);
  return { file: `explain/${file}.mp4`, frames, trimStart: s(from), trimEnd: frames - s(to), zoom, origin };
};
const card = (title: string, items: string[]) => <ListCard title={title} items={items} scale={1.35} />;

type Scene = { frame: AdFrameProps; len: number } | { section: AdSectionProps };
const sceneLen = (x: Scene) => ("frame" in x ? x.len : adSectionLen(x.section));

const SCENES: Scene[] = [
  {
    len: 96,
    frame: { tags: ["Builders", "Crypto projects", "Robinhood Chain"], lines: ["You ship every day.", "Nobody sees it."], hero: "ad/ex-tx.jpg", heroLabel: "Try", cta: "Lumeo makes the post.", url: "lumeo.technology" },
  },
  {
    len: 96,
    frame: { tags: ["Lumeo", "On-brand", "Provable"], lines: ["You ship.", "Lumeo makes the post."], hero: "ad/ex-say.jpg", heroLabel: "Studio", card: card("AND PROVES IT", ["In your brand kit", "Six checks pass", "Proof from the chain"]), cta: "And proves it, on the chain.", url: "lumeo.technology/studio" },
  },
  { section: { label: "1 · Lock", title: "Lock your brand once.", accent: ["once."], chips: ["Logo", "Colors", "Typefaces"], clip: part("e-kit", 16.83, 9.6, 15.2, 1.3, "22% 42%") } },
  { section: { label: "2 · Say", title: "Say what happened.", accent: ["happened."], chips: ["One sentence"], clip: part("e-say", 19.03, 8.8, 14.0, 1.3, "62% 38%") } },
  { section: { label: "Or a tx", title: "Or paste a transaction.", accent: ["transaction."], chips: ["The figure comes from the chain", "6/6 checks"], clip: part("e-tx", 16.47, 7.2, 14.8, 1.25, "50% 42%") } },
  { section: { label: "3 · Prove", title: "Anyone can check it.", accent: ["check it."], chips: ["QR to the proof page", "Read from the chain again"], clip: part("e-proof", 11.0, 3.9, 9.2, 1.35, "35% 30%") } },
  {
    len: 96,
    frame: { tags: ["Live today", "Studio", "Design"], lines: ["Live today,", "in your browser."], hero: "ad/u25-design.jpg", heroLabel: "Design", card: card("LIVE TODAY", ["Studio", "Design", "Desktop app", "/check"]), cta: "Make it, check it, prove it.", url: "lumeo.technology/studio" },
  },
  {
    len: 140,
    frame: { tags: ["Crypto projects", "Builders", "Every day"], lines: ["For builders who", "post every day."], hero: "ad/ex-proof.jpg", heroLabel: "Proof", heroLeft: 780, cta: "Start in Studio.", url: "lumeo.technology/studio", ca: CA },
  },
];

const STARTS = SCENES.reduce<number[]>((a, x, i) => [...a, i === 0 ? 0 : a[i - 1] + sceneLen(SCENES[i - 1]) - AD_OVERLAP], []);
export const EXPLAINER_FRAMES = STARTS[STARTS.length - 1] + sceneLen(SCENES[SCENES.length - 1]);

/** Each scene slides up to reveal the next beneath it, so later scenes are drawn first. */
export const Explainer: React.FC = () => (
  <AbsoluteFill style={{ background: "#F5F2EC", overflow: "hidden" }}>
    {SCENES.map((x, i) => [x, i] as const).reverse().map(([x, i]) => {
      const last = i === SCENES.length - 1;
      return (
        <Sequence key={i} from={STARTS[i]} durationInFrames={sceneLen(x)}>
          {"frame" in x ? <AdFrame {...x.frame} {...(last ? {} : { fadeOutAt: x.len, fadeOut: AD_OVERLAP })} /> : <AdSection s={x.section} />}
        </Sequence>
      );
    })}
  </AbsoluteFill>
);
