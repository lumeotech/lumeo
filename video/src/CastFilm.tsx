import React from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, io, MONO } from "./Ad";
import { ALL, Type } from "./HolderFilm";
import { PixelWipe, SUNSET_STOPS } from "./HubFilm";
import { up } from "./IdlexCollab";
import { Card } from "./TechPictures";

/**
 * Cast: the flat logo file becomes a solid object, one logo in four looks, then six brands' videos as Studio exports
 * them. The turning logo and the clips come from scripts/record-cast.mjs.
 */
const LOOKS = ["chrome", "liquid", "satin", "holo"];
const BRANDS = ["lumeo", "forest", "neon", "paper", "signal", "lime"];
/** In thirtieths of a second: the flat file, the object, its four looks, then the brands; the first one runs longer. */
const SCAN = 20, FOUR = 78, CLIPS = 168, starts = BRANDS.map((_, i) => CLIPS + (i ? 78 + (i - 1) * 50 : 0)), END = CLIPS + 78 + 5 * 50;
export const CAST_FRAMES = (END + 84) * 2;

export const Words: React.FC<{ f: number; at: number; a: string; b: string; size?: number; top?: boolean; sun?: string }> = ({ f, at, a, b, size = 136, top, sun = ALL }) => (
  <div style={{ position: "absolute", left: 96, ...(top ? { top: 72 } : { bottom: 84 }) }}>
    <div style={up(f, at, 50)}><Type size={size} color={C.cream}>{a}</Type></div>
    <div style={up(f, at + 6, 50)}><Type size={size} sun={sun}>{b}</Type></div>
  </div>
);
const full: React.CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%" };

/** The flat file becomes the object, which then falls into its four looks. `turns` names the recordings, `edges` the slices, `flat` the file's place. */
const Reveal: React.FC<{ f: number; turns: string; logo: string; ground: string; flat: React.CSSProperties; edges: number[]; first: number; label?: number; size?: number; lines: [string, string][] }> = ({ f, turns, logo, ground, flat, edges: EDGES, first, label = 34, size, lines }) => {
  const scan = io(f, SCAN, SCAN + 24);
  return (
        <>
          {LOOKS.map((look, i) => {
            // Chrome is there first; the others drop into their slice of the same turning logo.
            const drop = i ? io(f, FOUR + i * 5, FOUR + 18 + i * 5) : 1, right = i ? 1920 - EDGES[i + 1] : 0;
            return drop > 0 && (
              <div key={look} style={{ ...full, clipPath: `inset(0 ${right}px ${(1 - drop) * 100}% ${EDGES[i]}px)` }}>
                <OffthreadVideo src={staticFile(`cast/${turns}-${look}.mp4`)} muted style={full} />
              </div>
            );
          })}
          {f < SCAN + 24 && (
            <div style={{ ...full, background: ground, clipPath: `inset(0 0 ${scan * 100}% 0)` }}>
              <Img src={staticFile(logo)} style={{ position: "absolute", ...flat }} />
            </div>
          )}
          {scan > 0 && scan < 1 && <div style={{ position: "absolute", left: 0, right: 0, top: `${(1 - scan) * 100}%`, height: 5, background: C.cream }} />}
          {LOOKS.map((look, i) => (
            <React.Fragment key={look}>
              {i > 0 && <div style={{ position: "absolute", left: EDGES[i] - 2, top: 0, width: 4, height: `${io(f, FOUR + i * 5, FOUR + 18 + i * 5) * 100}%`, background: C.cream }} />}
              <div style={{ position: "absolute", left: (i ? EDGES[i] : first) + 22, top: 48, fontFamily: MONO, fontWeight: 600, fontSize: label, color: C.cream, ...up(f, FOUR + 16 + i * 5, 24) }}>{look[0].toUpperCase() + look.slice(1)}</div>
            </React.Fragment>
          ))}
          {f < FOUR ? <Words f={f} at={-40} a={lines[0][0]} b={lines[0][1]} size={size} /> : <Words f={f} at={FOUR + 8} a={lines[1][0]} b={lines[1][1]} size={size} />}
        </>
  );
};

export const CastFilm: React.FC = () => {
  const f = useCurrentFrame() / 2;
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      {f < CLIPS && (
        <Reveal f={f} turns="turn" logo="cast/midnight.svg" ground="#0D1B2A" flat={{ left: 900, top: 110, width: 860, height: 860 }} edges={[0, 1117, 1330, 1543, 1920]} first={905} lines={[["Your logo,", "now in 3D."], ["Four looks,", "your colors."]]} />
      )}
      {BRANDS.map((id, i) => (
        <Sequence key={id} from={starts[i] * 2} durationInFrames={((starts[i + 1] ?? END) - starts[i]) * 2} layout="none">
          <OffthreadVideo src={staticFile(`cast/${id}.mp4`)} muted trimBefore={i ? 20 : 8} playbackRate={i ? 1.6 : 1.4} style={full} />
        </Sequence>
      ))}
      {f >= END && <Card f={f - END} world={0} />}
      <PixelWipe f={f} at={CLIPS} stops={SUNSET_STOPS} from="l" />
      <PixelWipe f={f} at={END} stops={SUNSET_STOPS} from="c" />
      <Audio src={staticFile("audio/lumeo-alarm-demo.wav")} trimBefore={38 * 60 - CAST_FRAMES} volume={0.85} />
      {[SCAN, FOUR, CLIPS - 14, END - 14].map((at) => <Sequence key={at} from={at * 2} layout="none"><Audio src={staticFile("v2/sfx/whoosh.wav")} volume={0.3} /></Sequence>)}
    </AbsoluteFill>
  );
};

/** The short follow-up: three logo files dropped into the live Studio, each in its own colors. One video for a quote post. */
const OWN = 78, OWN_END = OWN * 3;
export const CAST_COLORS_FRAMES = (OWN_END + 84) * 2;

export const CastColors: React.FC = () => {
  const f = useCurrentFrame() / 2;
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      {[0, 1, 2].map((i) => (
        <Sequence key={i} from={i * OWN * 2} durationInFrames={OWN * 2} layout="none">
          <OffthreadVideo src={staticFile(`cast/own-${i + 1}.mp4`)} muted trimBefore={i ? 34 : 54} playbackRate={1.3} style={full} />
        </Sequence>
      ))}
      {f >= OWN_END && <Card f={f - OWN_END} world={0} />}
      <PixelWipe f={f} at={OWN_END} stops={SUNSET_STOPS} from="c" />
      <Audio src={staticFile("audio/lumeo-alarm-demo.wav")} trimBefore={38 * 60 - CAST_COLORS_FRAMES} volume={(t) => 0.85 * Math.min(1, t / 20)} />
      {[OWN - 8, OWN * 2 - 8, OWN_END - 14].map((at) => <Sequence key={at} from={at * 2} layout="none"><Audio src={staticFile("v2/sfx/whoosh.wav")} volume={0.3} /></Sequence>)}
    </AbsoluteFill>
  );
};

/** For Pons, the launchpad $LUMEO came out on: its own logo, from ponsfamily.com, in the green of its site. */
export const CAST_PONS_FRAMES = (CLIPS + 84) * 2;

export const CastPons: React.FC = () => {
  const f = useCurrentFrame() / 2;
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      {f < CLIPS && (
        <Reveal f={f} turns="pons" logo="cast/pons.png" ground="#081000" flat={{ left: 1320 - 521, top: 546 - 508, width: 1043, height: 1043 }} edges={[0, 1190, 1325, 1460, 1920]} first={1040} label={26} size={124}
          lines={[["You know this P,", "now see its side."], ["Four looks,", "all Pons green."]]} />
      )}
      {f >= CLIPS && <Card f={f - CLIPS} world={0} />}
      <PixelWipe f={f} at={CLIPS} stops={SUNSET_STOPS} from="c" />
      <Audio src={staticFile("audio/lumeo-alarm-demo.wav")} trimBefore={38 * 60 - CAST_PONS_FRAMES} volume={(t) => 0.85 * Math.min(1, t / 20)} />
      {[SCAN, FOUR, CLIPS - 14].map((at) => <Sequence key={at} from={at * 2} layout="none"><Audio src={staticFile("v2/sfx/whoosh.wav")} volume={0.3} /></Sequence>)}
    </AbsoluteFill>
  );
};
