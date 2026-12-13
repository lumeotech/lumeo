import React from "react";
import { AbsoluteFill, Audio, Freeze, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { Mat } from "./BrandAd";
import { ALL, Type } from "./HolderFilm";
import { PixelWipe, SUNSET_STOPS } from "./HubFilm";
import { up } from "./IdlexCollab";
import { Card } from "./TechPictures";

/**
 * Five features in use on the live site, one take each and at the speed it happened (scripts/record-live.mjs), so there
 * is nothing on screen a visitor can't do on lumeo.technology. The clock counts the recording's own seconds. `look` is
 * where the picture moves in: from second `at`, around a point of the recording, to `zoom`.
 */
type Take = { a: string; b: string; seconds: number; world: number; look: { at: number; x: number; y: number; zoom: number } };
export const TAKES = {
  kit: { a: "Paste a link.", b: "Get a brand kit.", seconds: 7.29, world: 8, look: { at: 5.4, x: 0.6, y: 0.48, zoom: 1.22 } },
  poster: { a: "One sentence.", b: "Any brand.", seconds: 10.8, world: 1, look: { at: 3.6, x: 0, y: 0.46, zoom: 1.2 } },
  colors: { a: "Every brand,", b: "by color.", seconds: 9.49, world: 3, look: { at: 99, x: 0.5, y: 0.5, zoom: 1 } },
  check: { a: "Real account,", b: "or a copy?", seconds: 8.52, world: 0, look: { at: 1.9, x: 0.1, y: 0.62, zoom: 1.3 } },
  receipt: { a: "Don't trust it.", b: "Check the hash.", seconds: 6.04, world: 5, look: { at: 1.1, x: 0.86, y: 0.62, zoom: 1.55 } },
} satisfies Record<string, Take>;
export type TakeId = keyof typeof TAKES;

/** In thirtieths of a second: the first frame of the recording stands still, then it runs, then its last frame holds. */
const START = 24, HOLD = 18, CARD = 84, WIN = { x: 210, y: 196, w: 1500, h: 844 };
const cut = (id: TakeId) => START + Math.floor(TAKES[id].seconds * 30) + HOLD;
export const takeFrames = (id: TakeId) => (cut(id) + CARD) * 2;

export const LiveDemo: React.FC<{ id: TakeId }> = ({ id }) => {
  const f = useCurrentFrame() / 2, { a, b, seconds, world, look }: Take = TAKES[id], end = cut(id), run = Math.floor(seconds * 60) - 2;
  const t = Math.min(seconds, Math.max(0, (f - START) / 30)), zoom = 1 + (look.zoom - 1) * io(t, look.at, look.at + 0.9), src = staticFile(`live/${id}.mp4`);
  const film = (from: number, length: number, at: number, freeze: boolean) => (
    <Sequence from={from} durationInFrames={length} layout="none">
      {freeze ? <Still src={src} at={at} /> : <OffthreadVideo src={src} muted style={{ width: "100%", height: "100%", display: "block" }} />}
    </Sequence>
  );
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      {f < end ? (
        <>
          <Mat i={world} t={f / 30} words={false} />
          <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(11,10,10,.94) 12%, rgba(11,10,10,.5) 60%, rgba(11,10,10,.2))" }} />
          <div style={{ position: "absolute", left: WIN.x - 6, top: 48, display: "flex", gap: 14, ...up(f, -20, 40) }}><Type size={96} color={C.cream}>{a}</Type><Type size={96} sun={ALL}>{b}</Type></div>
          <div style={{ position: "absolute", left: WIN.x, top: WIN.y, width: WIN.w, height: WIN.h, borderRadius: 26, overflow: "hidden", background: "#0B0A0A", boxShadow: "0 0 0 2px rgba(246,241,234,.2), 0 60px 120px -20px rgba(0,0,0,.9)" }}>
            <div style={{ width: "100%", height: "100%", transform: `scale(${zoom})`, transformOrigin: `${look.x * 100}% ${look.y * 100}%` }}>
              {film(0, START * 2, 0, true)}
              {film(START * 2, run, 0, false)}
              {film(START * 2 + run, 9999, run - 1, true)}
            </div>
          </div>
          <div style={{ position: "absolute", right: 1920 - WIN.x - WIN.w, top: 92, display: "flex", alignItems: "center", gap: 14, fontFamily: MONO, fontWeight: 500, fontSize: 28, color: C.cream, opacity: 0.9 }}>
            <span style={{ width: 14, height: 14, borderRadius: 7, background: C.ember }} />real time <span style={{ minWidth: 92, textAlign: "right" }}>{t.toFixed(1)} s</span>
          </div>
        </>
      ) : <Card f={f - end} world={world} />}
      <PixelWipe f={f} at={end} stops={SUNSET_STOPS} from="l" />
      {/* The track ends with the video: its last chord falls inside the end card. */}
      <Audio src={staticFile("audio/lumeo-alarm-demo.wav")} trimBefore={38 * 60 - takeFrames(id)} volume={0.85} />
      <Sequence from={(end - 14) * 2} layout="none"><Audio src={staticFile("v2/sfx/whoosh.wav")} volume={0.3} /></Sequence>
    </AbsoluteFill>
  );
};

/** One frame of the recording, held. */
const Still: React.FC<{ src: string; at: number }> = ({ src, at }) => <Freeze frame={at}><OffthreadVideo src={src} muted style={{ width: "100%", height: "100%", display: "block" }} /></Freeze>;
