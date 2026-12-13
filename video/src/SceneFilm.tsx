import React from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, io } from "./Ad";
import { ALL, Type } from "./HolderFilm";
import { PixelWipe, SUNSET_STOPS } from "./HubFilm";
import { up } from "./IdlexCollab";
import { Card } from "./TechPictures";

/**
 * GPU scenes: a node makes the picture in black and white, Lumeo sets it in each brand's colors, and Studio's own video
 * export moves light across it. The pictures and the six clips come from scripts/record-scenes.mjs, as Studio made them.
 */
const SCENES = ["wave", "peaks", "agate", "canyon", "dunes", "stairs"];
/** In thirtieths of a second: one scene, the six side by side, then each brand's clip from where the light comes in; the first one runs longer. */
const SIX = 64, CLIPS = 168, starts = SCENES.map((_, i) => CLIPS + (i ? 78 + (i - 1) * 50 : 0)), END = CLIPS + 78 + 5 * 50;
export const SCENE_FRAMES = (END + 84) * 2;

const Words: React.FC<{ f: number; at: number; a: string; b: string }> = ({ f, at, a, b }) => (
  <>
    <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(8,7,7,.95) 6%, rgba(8,7,7,.76) 32%, rgba(8,7,7,0) 66%)" }} />
    <div style={{ position: "absolute", left: 96, bottom: 84 }}>
      <div style={up(f, at, 50)}><Type size={136} color={C.cream}>{a}</Type></div>
      <div style={up(f, at + 6, 50)}><Type size={136} sun={ALL}>{b}</Type></div>
    </div>
  </>
);

export const SceneFilm: React.FC = () => {
  const f = useCurrentFrame() / 2;
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      {f < SIX && (
        <>
          <Img src={staticFile("scenes/wave.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${1.22 - 0.16 * io(f, 0, SIX)})` }} />
          <Words f={f} at={4} a="A GPU node" b="makes the scene." />
        </>
      )}
      {f >= SIX && f < CLIPS && (
        <>
          {SCENES.map((id, i) => {
            const rise = io(f, SIX + i * 2, SIX + 16 + i * 2), color = io(f, SIX + 26 + i * 7, SIX + 46 + i * 7);
            const pic = (src: string): React.CSSProperties & { src: string } => ({ src, position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" });
            const { src: grey, ...look } = pic(`scenes/${id}.jpg`);
            return (
              <div key={id} style={{ position: "absolute", left: i * 320, top: 0, width: 321, height: 1080, overflow: "hidden", transform: `translateY(${(1 - rise) * (i % 2 ? -1080 : 1080)}px)` }}>
                <div style={{ position: "absolute", inset: 0, transform: `scale(${1.16 - 0.1 * io(f, SIX, CLIPS)})` }}>
                  <Img src={staticFile(grey)} style={look} />
                  <Img src={staticFile(`scenes/${id}-color.jpg`)} style={{ ...look, clipPath: `inset(${(1 - color) * 100}% 0 0 0)` }} />
                </div>
                {color > 0 && color < 1 && <div style={{ position: "absolute", left: 0, right: 0, top: `${(1 - color) * 100}%`, height: 5, background: C.cream }} />}
              </div>
            );
          })}
          <Words f={f} at={SIX + 22} a="Lumeo puts it" b="in your brand." />
        </>
      )}
      {SCENES.map((id, i) => (
        <Sequence key={id} from={starts[i] * 2} durationInFrames={((starts[i + 1] ?? END) - starts[i]) * 2} layout="none">
          <OffthreadVideo src={staticFile(`scenes/${id}.mp4`)} muted trimBefore={i ? 34 : 14} playbackRate={i ? 1.75 : 1.4} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
        </Sequence>
      ))}
      {f >= END && <Card f={f - END} world={0} />}
      <PixelWipe f={f} at={CLIPS} stops={SUNSET_STOPS} from="l" />
      <PixelWipe f={f} at={END} stops={SUNSET_STOPS} from="c" />
      <Audio src={staticFile("audio/lumeo-alarm-demo.wav")} trimBefore={38 * 60 - SCENE_FRAMES} volume={0.85} />
      {[CLIPS - 14, END - 14].map((at) => <Sequence key={at} from={at * 2} layout="none"><Audio src={staticFile("v2/sfx/whoosh.wav")} volume={0.3} /></Sequence>)}
    </AbsoluteFill>
  );
};
