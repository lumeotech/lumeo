import React from "react";
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, io } from "./Ad";
import { Words } from "./CastFilm";
import { PixelWipe, SUNSET_STOPS } from "./HubFilm";
import { Card } from "./TechPictures";

/**
 * Where a number comes from: a typed one carries the Self-reported badge, one read from the chain carries a QR, and the
 * badge stays in every language. The cards are the live Studio's own, from scripts/record-self-reported.mjs.
 */
/** The sunset without its violet end, which is too dark to read on these cards. */
const WARM = `linear-gradient(100deg, ${C.amber}, ${C.ember} 50%, ${C.rose})`;
type View = [x: number, y: number, w: number];
/** In thirtieths of a second. */
const BADGE = 70, CHAIN = 142, QR = CHAIN + 22, LANGS = 240, END = 330;
export const SELF_REPORTED_FRAMES = (END + 84) * 2;
const LANG = ["es", "ko", "ar", "ja", "hi", "de"];

/** A card under a camera that moves from view to view; views are in a card 950 wide. */
const Shot: React.FC<{ f: number; src: string; views: [at: number, v: View][] }> = ({ f, src, views }) => {
  let v = views[0][1];
  for (const [at, to] of views.slice(1)) { const t = io(f, at, at + 26); v = v.map((a, i) => a + (to[i] - a) * t) as View; }
  const s = (1920 / v[2]) * (1 + f * 0.00025);
  return <Img src={staticFile(src)} style={{ position: "absolute", left: 0, top: 0, width: 950, transformOrigin: "0 0", transform: `scale(${s}) translate(${-v[0]}px, ${-v[1]}px)` }} />;
};

export const SelfReported: React.FC = () => {
  const f = useCurrentFrame() / 2, back = io(f, LANGS, LANGS + 34);
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      {f < CHAIN && <Shot f={f} src="self-reported/typed.jpg" views={[[-40, [10, 5, 930]], [2, [51, 120, 530]], [BADGE, [62, 290, 420]]]} />}
      {f < BADGE + 6 && <div style={{ opacity: 1 - io(f, BADGE - 4, BADGE + 4) }}><Words f={f} at={14} a="Big number." b="Is it real?" size={120} sun={WARM} /></div>}
      {f >= BADGE && f < CHAIN && <Words f={f} at={BADGE + 16} a="You typed it," b="the card says so." size={124} top sun={WARM} />}
      {f >= CHAIN && f < LANGS && <>
        <Shot f={f - CHAIN} src="self-reported/chain.jpg" views={[[0, [10, 5, 930]], [QR - CHAIN, [470, 262, 420]]]} />
        <Words f={f} at={QR + 14} a="Read onchain?" b="Scan it yourself." size={124} sun={WARM} />
      </>}
      {f >= LANGS && f < END && <>
        <div style={{ position: "absolute", left: 0, top: 0, width: 1920, height: 610, display: "flex", transformOrigin: "50% 12%", transform: `scale(${2.1 - 1.1 * back + (f - LANGS) * 0.0003})` }}>
          {LANG.map((l) => <Img key={l} src={staticFile(`self-reported/${l}.jpg`)} style={{ width: 320, height: 610, objectFit: "cover" }} />)}
        </div>
        <Words f={f} at={LANGS + 12} a="14 languages," b="the number stays." size={136} />
      </>}
      {f >= END && <Card f={f - END} world={0} />}
      <PixelWipe f={f} at={CHAIN} stops={SUNSET_STOPS} from="l" />
      <PixelWipe f={f} at={LANGS} stops={SUNSET_STOPS} from="br" />
      <PixelWipe f={f} at={END} stops={SUNSET_STOPS} from="c" />
      <Audio src={staticFile("audio/lumeo-alarm-demo.wav")} trimBefore={38 * 60 - SELF_REPORTED_FRAMES} volume={(t) => 0.85 * Math.min(1, t / 20)} />
      {([["whoosh", 2, 0.25], ["whoosh", BADGE, 0.3], ["lock", BADGE + 20, 0.45], ["whoosh", CHAIN - 14, 0.3], ["scan", QR + 16, 0.35], ["whoosh", LANGS - 14, 0.3], ["whoosh", END - 14, 0.3]] as const).map(([s, at, volume]) => (
        <Sequence key={at} from={at * 2} layout="none"><Audio src={staticFile(`v2/sfx/${s}.wav`)} volume={volume} /></Sequence>
      ))}
    </AbsoluteFill>
  );
};
