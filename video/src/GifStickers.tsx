import React from "react";
import { AbsoluteFill, Audio, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CA } from "./Demo";
import { ALL, Type } from "./HolderFilm";
import { pop, slide } from "./IdlexCollab";
import { Coin } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";
import data from "./gif-stickers-takes.json";

/**
 * GIFs and logo stickers: 25 s, 16:9. Its own look, a group chat on pale lilac: the coin is the one who writes, so every
 * headline is a message in a bubble beside it, and each scene opens out of a bubble that grows from the side it was sent
 * from. The editor is recorded by scripts/record-gif-stickers.mjs (clips and files in public/gif-stickers/, not
 * committed); every GIF and sticker that plays is a file the page saved. Music: the ecosystem film's track.
 */
const T = { open: 105, gif: 170, motion: 130, finish: 125, chat: 125, end: 95 };
export const GIF_STICKERS_FRAMES = Object.values(T).reduce((a, b) => a + b, 0);
const GROW = 16, LILAC = "#E4DDF8", NAVY = "#17212B", INK = "#141118", WHITE = "#FFFFFF";
const SUN = `linear-gradient(100deg, ${C.ember}, ${C.rose} 60%, ${C.violet})`;
const { takes, sizes } = data as { takes: Record<string, Record<string, number>>; sizes: Record<string, number> };
const file = (n: string) => staticFile(`gif-stickers/files/${n}`);
const weight = (name: string) => { const b = sizes[name]; return b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1000)} KB`; };
const GIF = Object.keys(sizes).find((n) => n.endsWith(".gif"))!, HOLO = "lumeo-sample-512x512-telegram-turn-holo.webm";

/** A message: a rounded box with its tail at the bottom, on the side of the one who sent it. */
const Bubble: React.FC<{ x: number; y: number; w?: number; h?: number; at?: number; side?: "left" | "right"; color?: string; pad?: string; children: React.ReactNode }> = ({ x, y, w, h, at = -99, side = "left", color = INK, pad = "34px 48px 40px", children }) => {
  const f = useCurrentFrame(), p = at < 0 ? 1 : pop(f, at, 15);
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, opacity: at < 0 ? 1 : io(f, at, at + 5), transform: `scale(${0.6 + 0.4 * p})`, transformOrigin: side === "left" ? "0% 100%" : "100% 100%", filter: "drop-shadow(0 26px 40px rgba(58,34,110,.22))" }}>
      <svg width={90} height={46} viewBox="0 0 90 46" style={{ position: "absolute", bottom: 0, [side]: -24, transform: side === "right" ? "scaleX(-1)" : undefined }}><path d="M90 46 H2 C18 40 24 26 24 0 H90 Z" fill={color} /></svg>
      <div style={{ position: "relative", width: w ? "100%" : undefined, height: h ? "100%" : undefined, boxSizing: "border-box", background: color, borderRadius: 40, padding: pad, overflow: "hidden" }}>{children}</div>
    </div>
  );
};
const Meta: React.FC<{ color?: string; children: React.ReactNode }> = ({ color = "#6D6288", children }) => <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 24, color, whiteSpace: "nowrap" }}>{children}</span>;

/** The coin's message: the chapter's two lines, beside a small coin. */
const Says: React.FC<{ a: string; b: string; y?: number; size?: number; x?: number }> = ({ a, b, y = 770, size = 76, x = 250 }) => {
  const f = useCurrentFrame();
  return (
    <>
      <Coin f={f} x={x - 118} y={y + 148} size={72} lean={-0.3} loses={false} turns={false} glow="rgba(58,34,110,.35)" />
      <Bubble x={x} y={y} at={4}><Type size={size} color={C.cream}>{a}</Type><Type size={size} sun={ALL}>{b}</Type></Bubble>
    </>
  );
};

/** Takes of one recording after another: [first frame, frames on screen, speed]. */
type Cut = [from: number, len: number, rate?: number];
const Takes: React.FC<{ name: string; cuts: Cut[] }> = ({ name, cuts }) => {
  let at = 0;
  return <>{cuts.map(([from, len, rate = 1], i) => { const start = at; at += len; return (
    <Sequence key={i} from={start} durationInFrames={i === cuts.length - 1 ? len + GROW + 4 : len} layout="none">
      <OffthreadVideo src={staticFile(`gif-stickers/${name}.mp4`)} trimBefore={Math.max(0, Math.round(from))} playbackRate={rate} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
    </Sequence>
  ); })}</>;
};
/** The recording seen through a window of w x h. The view is in the page's own pixels (1280 x 720): its left, top and width. */
type View = [at: number, left: number, top: number, width: number];
const Screen: React.FC<{ w: number; h: number; views: View[]; children: React.ReactNode }> = ({ w, h, views, children }) => {
  const f = useCurrentFrame();
  let v = views[0];
  for (let i = 1; i < views.length; i++) { const k = slide(f, views[i][0], views[i][0] + 24); v = [0, ...[1, 2, 3].map((j) => v[j] + (views[i][j] - v[j]) * k)] as View; }
  const s = w / v[3];
  return <div style={{ position: "relative", width: w, height: h, overflow: "hidden", background: "#0E0D0C" }}><div style={{ position: "absolute", left: -v[1] * s, top: -v[2] * s, width: 1280 * s, height: 720 * s }}>{children}</div></div>;
};

/** A sticker file as the page saved it, looping: its own frames, since the renderer cannot seek in a see-through WebM. */
const Sticker: React.FC<{ kind: string; frames: number; x: number; y: number; size: number; at?: number }> = ({ kind, frames, x, y, size, at = 0 }) => {
  const f = useCurrentFrame(), p = pop(f, at, 13);
  return (
    <div style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, opacity: io(f, at, at + 4), transform: `scale(${0.5 + 0.5 * p})` }}>
      <Img src={file(`frames/${kind}-${String((Math.max(0, f - at) % frames) + 1).padStart(3, "0")}.png`)} style={{ width: size, height: size }} />
    </div>
  );
};

/** The cut: the next scene opens out of a bubble, from the bottom left or right corner. */
const Open: React.FC<{ side: "left" | "right"; children: React.ReactNode }> = ({ side, children }) => {
  const f = useCurrentFrame(), k = 1 - slide(f, 0, GROW), far = k * 1720, up = k * 960, near = k * 60;
  return <AbsoluteFill style={{ clipPath: k > 0 ? `inset(${up}px ${side === "left" ? far : near}px ${near}px ${side === "left" ? near : far}px round ${40 + 60 * k}px)` : undefined }}>{children}</AbsoluteFill>;
};

/** Frame 0 is the thumbnail: the logo as it is usually sent, and the coin's answer. */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), shake = f < 26 ? 0 : Math.exp(-(f - 26) / 9) * Math.sin((f - 26) / 1.6) * 12;
  return (
    <AbsoluteFill style={{ background: LILAC }}>
      <Bubble x={1150} y={64} w={650} h={410} side="right" color={NAVY} pad="0">
        <div style={{ position: "absolute", left: 180, top: 40, width: 290, height: 290, background: WHITE, display: "grid", placeItems: "center", transform: `translateX(${shake}px)` }}>
          <Img src={staticFile("gif-stickers/logo.svg")} style={{ width: 200, height: 200 }} />
        </div>
        <div style={{ position: "absolute", left: 34, right: 34, bottom: 22, display: "flex", justifyContent: "space-between" }}><Meta color="#9FB0C0">logo.jpg</Meta><Meta color="#9FB0C0">5:04 PM</Meta></div>
      </Bubble>
      <Coin f={f} x={265} y={790} size={205} lean={-0.35} loses={false} glow="rgba(58,34,110,.45)" />
      <Bubble x={530} y={560} w={1270} h={370} pad="60px 58px"><Type size={109} color={C.cream}>In the group chat,</Type><Type size={109} sun={ALL}>your logo is a white box.</Type></Bubble>
    </AbsoluteFill>
  );
};

/** 1. The editor sends the video as a GIF; the file itself answers. */
const Gif: React.FC = () => {
  const t = takes.gif, cuts: Cut[] = [[t.big - 4, 26], [t.bigKnown - 6, 34], [t.save + 2, T.gif - 60, (t.end - t.save - 8) / (T.gif - 60)]];
  return (
    <AbsoluteFill style={{ background: LILAC }}>
      <Bubble x={760} y={60} w={1080} h={660} side="right" pad="0" color="#0E0D0C">
        <Screen w={1080} h={660} views={[[0, 100, 0, 1180], [16, 868, 236, 412]]}><Takes name="gif" cuts={cuts} /></Screen>
      </Bubble>
      <Bubble x={96} y={250} w={580} h={392} at={118} pad="0" color={WHITE}>
        <OffthreadVideo src={file("video-gif.mp4")} muted trimBefore={6} style={{ width: 580, height: 326, display: "block" }} />
        <div style={{ display: "flex", justifyContent: "space-between", padding: "14px 30px" }}><Meta>800 × 450 · 12 fps</Meta><Meta color={INK}>{weight(GIF)}</Meta></div>
      </Bubble>
      <Says a="Save the video as a GIF." b="You see the size first." />
    </AbsoluteFill>
  );
};

/** 2. The same sticker file on a light and a dark chat, the editor's panel between them. */
const Motion: React.FC = () => {
  const f = useCurrentFrame(), t = takes.motions, SWAP = 70;
  const both = (x: number) => <>{f < SWAP ? <Sticker kind="draw" frames={72} x={x} y={395} size={540} /> : <Sequence from={SWAP} layout="none"><Sticker kind="pulse" frames={48} x={x} y={395} size={540} /></Sequence>}</>;
  return (
    <AbsoluteFill style={{ background: WHITE }}>
      <div style={{ position: "absolute", left: 960, top: 0, width: 960, height: 1080, background: NAVY }} />
      {both(350)}{both(1570)}
      <div style={{ position: "absolute", left: 100, top: 50 }}><Meta>Light chat</Meta></div>
      <div style={{ position: "absolute", right: 100, top: 50 }}><Meta color="#9FB0C0">Dark chat</Meta></div>
      <Bubble x={735} y={60} w={450} h={656} side="right" pad="0" color="#0E0D0C">
        <Screen w={450} h={656} views={[[0, 984, 250, 290]]}><Takes name="motions" cuts={[[t.draw + 4, SWAP], [t.pulse + 14, T.motion - SWAP]]} /></Screen>
      </Bubble>
      <Says a="Your logo is now a sticker." b="No box around it." />
    </AbsoluteFill>
  );
};

/** 3. The four finishes, each its own file, on four grounds; the editor's panel switches with them. */
const LOOKS: [string, string, string][] = [["Chrome", "#CABDF0", "#5B5078"], ["Liquid", LILAC, "#6D6288"], ["Satin", NAVY, "#9FB0C0"], ["Holo", WHITE, "#6D6288"]];
const Finishes: React.FC = () => {
  const f = useCurrentFrame(), t = takes.finishes, step = 30;
  return (
    <AbsoluteFill style={{ background: INK }}>
      {LOOKS.map(([n, bg, ink], i) => (
        <div key={n} style={{ position: "absolute", left: i * 480, top: 0, width: 480, height: 1080, background: bg, overflow: "hidden" }}>
          <Sticker kind={`turn-${n.toLowerCase()}`} frames={84} x={240} y={360} size={430} at={i * 3} />
          <div style={{ position: "absolute", left: 0, right: 0, top: 618, textAlign: "center" }}>
            <span style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 34, padding: "10px 26px", borderRadius: 99, color: Math.floor(f / step) === i ? "#fff" : ink, backgroundImage: Math.floor(f / step) === i ? SUN : undefined }}>{n}</span>
          </div>
        </div>
      ))}
      <Bubble x={1484} y={720} w={390} h={300} side="right" pad="0" color="#0E0D0C">
        <Screen w={390} h={300} views={[[0, 984, 350, 290]]}><Takes name="finishes" cuts={LOOKS.map(([n], i) => [t[n], i === 3 ? T.finish - 3 * step : step])} /></Screen>
      </Bubble>
      <Says a="Or turn it in 3D." b="Four finishes." />
    </AbsoluteFill>
  );
};

/** 4. One click saves the clip Telegram asks for, and the same file lands in a chat. */
const Chat: React.FC = () => {
  const f = useCurrentFrame(), t = takes.finishes, save = 66;
  return (
    <AbsoluteFill style={{ background: LILAC }}>
      <Bubble x={96} y={60} w={760} h={640} pad="0" color="#0E0D0C">
        <Screen w={760} h={640} views={[[0, 984, 390, 290]]}><Takes name="finishes" cuts={[[t.save - 4, save, (t.end - 40 - t.save) / save], [t.end - 40, T.chat - save, 0.5]]} /></Screen>
      </Bubble>
      <div style={{ position: "absolute", left: 960, top: 0, width: 960, height: 1080, background: NAVY }}>
        <Sticker kind="turn-holo" frames={84} x={590} y={370} size={600} at={58} />
        <div style={{ position: "absolute", right: 70, top: 690, opacity: io(f, 66, 76) }}><Meta color="#9FB0C0">5:05 PM</Meta></div>
        <div style={{ position: "absolute", right: 70, top: 800, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 14, opacity: io(f, 74, 86) }}>
          <Meta color={C.cream}>WebM · 512 × 512 · see-through</Meta>
          <Meta color="#9FB0C0">{weight(HOLO)} of the 256 KB Telegram allows</Meta>
        </div>
      </div>
      <Says a="One click," b="sized for Telegram." size={70} />
    </AbsoluteFill>
  );
};

/** The end card: three messages in a row, the last sticker beside them. */
const End: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: LILAC }}>
      <Sticker kind="turn-holo" frames={84} x={1560} y={410} size={600} at={2} />
      <Coin f={f} x={190} y={880} size={108} lean={-0.3} loses={false} turns={false} glow="rgba(58,34,110,.4)" />
      <Bubble x={340} y={150} at={2} pad="40px 64px 52px">
        <div style={{ display: "flex", alignItems: "baseline", gap: 24, fontFamily: LIGHT, fontWeight: 500, fontSize: 142, letterSpacing: "-0.06em", color: C.cream, lineHeight: 1 }}>lumeo<span style={{ fontFamily: MONO, fontSize: 78, letterSpacing: "0", color: C.ember }}>/ design</span></div>
      </Bubble>
      <Bubble x={340} y={418} at={9} color={WHITE} pad="30px 52px 36px"><Type size={62}>Send your logo</Type><Type size={62} sun={SUN}>in motion.</Type></Bubble>
      <Bubble x={340} y={666} at={16} pad="28px 52px 32px"><span style={{ fontFamily: MONO, fontSize: 44, color: C.cream, whiteSpace: "nowrap" }}>lumeo.technology/design</span></Bubble>
      <div style={{ position: "absolute", left: 340, top: 846, display: "flex", alignItems: "center", gap: 16, padding: "12px 34px 12px 12px", borderRadius: 999, background: WHITE, opacity: io(f, 22, 32), transform: `translateY(${(1 - io(f, 22, 36)) * 24}px)` }}>
        <span style={{ padding: "8px 18px", borderRadius: 999, backgroundImage: SUN, fontFamily: MONO, fontWeight: 500, fontSize: 24, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
        <span style={{ fontFamily: MONO, fontSize: 30, color: INK }}>{CA}</span>
      </div>
    </AbsoluteFill>
  );
};

export const GifStickers: React.FC<{ music?: boolean }> = ({ music = true }) => {
  const scenes: [number, React.FC][] = [[T.open, Opening], [T.gif, Gif], [T.motion, Motion], [T.finish, Finishes], [T.chat, Chat], [T.end, End]];
  let at = 0;
  const cuts: number[] = [];
  return (
    <AbsoluteFill style={{ background: LILAC }}>
      {music && <Audio src={staticFile("audio/lumeo-ecosystem.wav")} volume={(t) => 0.8 * interpolate(t, [0, 10, GIF_STICKERS_FRAMES - 24, GIF_STICKERS_FRAMES], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />}
      {scenes.map(([len, Scene], i) => {
        const from = at; at += len; if (i) cuts.push(from);
        return <Sequence key={i} from={from} durationInFrames={len + (i < scenes.length - 1 ? GROW : 0)}>{i ? <Open side={i % 2 ? "right" : "left"}><Scene /></Open> : <Scene />}</Sequence>;
      })}
      {cuts.map((c) => <Sequence key={c} from={c} layout="none"><Audio src={staticFile("v2/sfx/flip.wav")} volume={0.35} /></Sequence>)}
    </AbsoluteFill>
  );
};
