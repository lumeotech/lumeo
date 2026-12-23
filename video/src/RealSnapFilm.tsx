import React from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY, MONO, TEXT, io } from "./Ad";
import { CoinShadow, Ground, Layer, lift, pop, Push, Sheen, TopLight } from "./Finish";
import { Coin, Lines, lin } from "./RealShared";
import takes from "./real-snap-print-link-takes.json";

/**
 * Snap a brand (/snap), from real takes of the live site (scripts/record-real-snap-print-link.mjs): Chrome's camera is fed
 * a CC0 photo of a pair of sneakers (its small brand patch painted out) with a handheld drift; the page reads it live,
 * one snap gives colors with jobs that pass contrast, a type pairing, a pattern cut from its shapes and a first post;
 * the brand is named Solvo (made up) and the post and the pattern are saved. 25 s at 30 frames a second, 120 beats a minute.
 * Its look is "the light table": a warm backlit table with strips of film and their sprocket holes drifting under grain;
 * the recording in a thick glossy white slide mount with an orange viewfinder's corners; the film drawn in the kit the
 * snap made (cream, plum, orange); a slow push with parallax; springs; and every cut is a camera's iris opening. The
 * glossy coin is the only 3D. No CA, prices or charts.
 */
const T = takes.snap as unknown as {
  camera: Record<string, number>; kit: Record<string, number>; post: Record<string, number>;
  read: { roles: string[][] };
};
export const SNAP_FRAMES = 750;
export const SNAP_CUTS = [0, 105, 330, 520, 665];
const IRIS = 18;
// the camera take from just after its scroll, a touch slowed; the kit and the post sped up to fit their shots
export const CAM_FROM = 56, CAM_RATE = 0.85, KIT_RATE = 1.55, POST_RATE = 1.18;
// a mark is logged as the pointer sets off; the click lands this many frames of the take later
export const CLICK = 22;
const INK = "#301D23", ORANGE = "#F75F0B", CREAM = "#F7F3EA", MUTED = "rgba(48,29,35,.62)", TINT = "rgba(80,50,30,.2)";
const after = (f: number, at: number, k = 170, d = 13) => (f < at ? 0 : pop(f, at, 30, k, d));
const ROLES = T.read.roles.map(([role, hex, check]) => ({ role, hex, check }));

/* ---------------- the light table ---------------- */
/** A strip of film on the table: dark translucent stock with the light coming through its sprocket holes. */
const Strip: React.FC<{ y: number; x: number; frames?: number; tilt?: number; n0: number }> = ({ y, x, frames = 9, tilt = 0, n0 }) => {
  const FW = 300, H = 210;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: FW * frames, height: H, transform: `rotate(${tilt}deg)`, background: "rgba(60,32,24,.075)", boxShadow: "0 1px 0 rgba(255,255,255,.6), 0 10px 30px rgba(80,50,30,.06)" }}>
      {Array.from({ length: frames }, (_, i) => (
        <div key={i} style={{ position: "absolute", left: i * FW + 18, top: 34, width: FW - 36, height: H - 68, borderRadius: 6, background: "rgba(255,250,240,.55)", boxShadow: "inset 0 0 0 1px rgba(60,32,24,.06)" }}>
          <div style={{ position: "absolute", left: 0, top: -27, fontFamily: MONO, fontSize: 13, letterSpacing: "0.1em", color: "rgba(200,90,20,.35)" }}>{n0 + i} ▸ {n0 + i}A</div>
        </div>
      ))}
      {[10, H - 22].map((top) => (
        <div key={top} style={{ position: "absolute", left: 0, right: 0, top, height: 12, backgroundImage: "linear-gradient(90deg, rgba(255,252,246,.9) 0 18px, transparent 18px 37.5px)", backgroundSize: "37.5px 12px", borderRadius: 3, opacity: 0.85 }} />
      ))}
    </div>
  );
};
const Table: React.FC<{ f: number; at?: string; children?: React.ReactNode }> = ({ f, at = "58% 40%", children }) => (
  <Ground base="#EFE8DC" light="#FFFDF8" edge="#D2C6B3" at={at} grain={0.075} vignette={0.24}>
    <div style={{ position: "absolute", inset: 0, opacity: 0.9 }}>
      <Strip y={70} x={-520 + f * 0.45} n0={12} tilt={-1.5} />
      <Strip y={470} x={-200 - f * 0.32} n0={21} tilt={1} />
      <Strip y={860} x={-700 + f * 0.26} n0={30} tilt={-0.6} />
    </div>
    {/* the table's own glow from below, brightest under the work */}
    <div style={{ position: "absolute", inset: 0, background: `radial-gradient(ellipse 60% 55% at ${at}, rgba(255,255,255,.55), transparent 70%)` }} />
    {children}
  </Ground>
);

/* ---------------- type ---------------- */
const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string }> = ({ children, size = 20, color = MUTED }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.08em", textTransform: "uppercase", color }}>{children}</span>
);
const Head: React.FC<{ f: number; kicker: string; lines: [string, string]; from: number; out?: number; size?: number; x?: number; y?: number }> = ({ f, kicker, lines, from, out, size = 60, x = 96, y = 50 }) => (
  <div style={{ position: "absolute", left: x, top: y }}>
    <div style={{ opacity: io(f, from, from + 10) * (out === undefined ? 1 : 1 - io(f, out, out + 6)) }}><Mono size={20} color="#C2510C">{kicker}</Mono></div>
    <div style={{ marginTop: 10 }}><Lines f={f} lines={lines} size={size} from={from + 3} out={out} color={INK} shadow="0 8px 26px rgba(90,50,20,.14)" sun="none" /></div>
  </div>
);

/* ---------------- the slide mount ---------------- */
// the takes are 1920 x 1080; the mount shows them at 1240 wide
const VW = 1240, VH = (VW * 9) / 16, SIDE = 28, TOP = 28, FOOT = 64;
export const MOUNT = { w: VW + SIDE * 2, h: VH + TOP + FOOT };
/** A thick glossy white slide mount, the recording in its window, an orange viewfinder's corners on the picture. */
const Mount: React.FC<{ f: number; label: string; children: React.ReactNode; sheen?: number; flash?: number }> = ({ f, label, children, sheen = -1, flash = 0 }) => {
  const breathe = 6 + Math.sin(f / 9) * 3;
  return (
    <div style={{ position: "relative", width: MOUNT.w, height: MOUNT.h, borderRadius: 30, background: "linear-gradient(170deg, #FFFFFF 0%, #F4F1EC 55%, #E7E1D7 100%)", boxShadow: `inset 0 2px 0 #FFFFFF, inset 0 -3px 0 rgba(120,90,60,.16), inset 0 0 0 1px rgba(120,90,60,.12), ${lift(TINT, 1.1)}` }}>
      <TopLight strength={0.25} />
      <div style={{ position: "absolute", left: SIDE, top: TOP, width: VW, height: VH, borderRadius: 10, overflow: "hidden", background: "#0b0a0a", boxShadow: "0 0 0 2px rgba(120,90,60,.22), inset 0 0 0 1px rgba(0,0,0,.5)" }}>
        {children}
        {flash > 0.01 && <div style={{ position: "absolute", inset: 0, background: "#fff", opacity: flash }} />}
        {sheen >= 0 && sheen <= 1 && <Sheen p={sheen} strength={0.12} width={18} />}
      </div>
      {/* the viewfinder's corners, breathing a little */}
      {[[0, 0], [1, 0], [0, 1], [1, 1]].map(([cx, cy]) => (
        <div key={`${cx}${cy}`} style={{ position: "absolute", left: SIDE + cx * VW - (cx ? 46 + breathe : -breathe), top: TOP + cy * VH - (cy ? 46 + breathe : -breathe), width: 46, height: 46, borderStyle: "solid", borderColor: ORANGE, borderWidth: `${cy ? 0 : 5}px ${cx ? 5 : 0}px ${cy ? 5 : 0}px ${cx ? 0 : 5}px`, borderRadius: 6, filter: "drop-shadow(0 2px 6px rgba(0,0,0,.35))" }} />
      ))}
      <div style={{ position: "absolute", left: SIDE + 4, right: SIDE + 4, bottom: 18, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Mono size={17} color="rgba(48,29,35,.55)">{label}</Mono>
        <div style={{ display: "flex", gap: 8 }}>{ROLES.map((r) => <div key={r.role} style={{ width: 22, height: 22, borderRadius: 99, background: r.hex, boxShadow: "inset 0 1px 0 rgba(255,255,255,.5), 0 0 0 1px rgba(48,29,35,.18)" }} />)}</div>
      </div>
    </div>
  );
};
const Take: React.FC<{ name: string; from?: number; rate?: number }> = ({ name, from = 0, rate = 1 }) => (
  <OffthreadVideo src={staticFile(`rec/real/${name}.mp4`)} trimBefore={from} playbackRate={rate} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
);
/** A glossy card on the table. */
const card = (on: number, dy = 40): React.CSSProperties => ({ position: "relative", borderRadius: 24, background: "linear-gradient(175deg, #FFFFFF, #F6F1E9)", boxShadow: `inset 0 1.5px 0 #fff, inset 0 0 0 1px rgba(120,90,60,.14), ${lift(TINT, 0.55)}`, opacity: Math.min(1, on * 2), transform: `translateY(${(1 - on) * dy}px) scale(${0.94 + 0.06 * on})`, transformOrigin: "left center" });

/* ---------------- 1. the problem ---------------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 120);
  return (
    <Table f={f} at="74% 32%">
      <Push p={p} to={1.06} at="74% 34%">
        <CoinShadow x={1490} y={330} size={250} color="rgba(90,50,20,.32)" />
        <Coin x={1490} y={330} size={250} turn={[0.22 + Math.sin(f / 26) * 0.05, -0.7 + f * 0.012]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 600, opacity: io(f, 2, 12) }}><Mono size={24} color="#C2510C">Lumeo · Snap</Mono></div>
      <div style={{ position: "absolute", left: 96, top: 646 }}><Lines f={f} lines={["Point your camera at a sneaker.", "Get a brand kit."]} size={92} from={4} color={INK} shadow="0 10px 30px rgba(90,50,20,.16)" sun="none" /></div>
    </Table>
  );
};

/* ---------------- 2. the camera, and one snap ---------------- */
const MX = 584, MY = 226;
const c = (k: string, click = CLICK) => Math.round((T.camera[k] + click - CAM_FROM) / CAM_RATE);
const Camera: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 240), m = after(f, 0, 120, 16), snap = c("snap");
  const flash = f >= snap ? Math.max(0, 0.55 - (f - snap) * 0.07) : 0;
  return (
    <Table f={f + 105} at="62% 52%">
      <Push p={p} to={1.045} at="62% 60%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: MX, top: MY + (1 - m) * 120, opacity: Math.min(1, m * 1.6) }}>
            <Mount f={f} label="lumeo.technology/snap · camera" sheen={lin(f, 10, 44)} flash={flash}><Take name="camera" from={CAM_FROM} rate={CAM_RATE} /></Mount>
          </div>
        </Layer>
        <Layer p={p} depth={1.35}>
          {/* what the snap read: four colors, each with its job */}
          <div style={{ position: "absolute", left: 156, top: 330, width: 360 }}>
            {ROLES.map((r, i) => {
              const on = after(f, snap + 10 + i * 5, 190, 13);
              return (
                <div key={r.role} style={{ ...card(on, 30), display: "flex", alignItems: "center", gap: 18, padding: "16px 20px", marginBottom: 14 }}>
                  <div style={{ width: 60, height: 60, borderRadius: 16, background: r.hex, boxShadow: "inset 0 2px 0 rgba(255,255,255,.45), inset 0 -3px 6px rgba(0,0,0,.12), 0 0 0 1px rgba(48,29,35,.14)" }} />
                  <div>
                    <div style={{ fontFamily: TEXT, fontWeight: 700, fontSize: 26, color: INK }}>{r.role}</div>
                    <div style={{ fontFamily: MONO, fontSize: 18, color: MUTED }}>{r.hex}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Open the camera · the page reads it live" lines={["Point it at anything.", "A sneaker will do."]} from={4} out={snap - 8} />
      {f >= snap - 8 && <Head f={f} kicker="One snap" lines={["Four colors,", "each with a job."]} from={snap - 6} />}
    </Table>
  );
};

/* ---------------- 3. the kit: contrast, type, pattern ---------------- */
const KX = 96, KY = 226;
const k = (key: string, click = CLICK) => Math.round((T.kit[key] + click) / KIT_RATE);
const Kit: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 200), typeAt = k("type", 0);
  const checks = ROLES.filter((r) => r.role !== "Background");
  return (
    <Table f={f + 330} at="38% 52%">
      <Push p={p} to={1.04} at="36% 60%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: KX, top: KY }}><Mount f={f} label="lumeo.technology/snap · the kit" sheen={lin(f, 8, 40)}><Take name="kit" rate={KIT_RATE} /></Mount></div>
        </Layer>
        <Layer p={p} depth={1.3} dx={-60}>
          <div style={{ position: "absolute", left: KX + MOUNT.w + 40, top: 300, width: 420 }}>
            {/* the contrast each color is held to, as the page states it */}
            {checks.map((r, i) => {
              const on = after(f, k("colors", 0) + i * 9, 200, 13), [ratio, need] = r.check.split(", needs ");
              return (
                <div key={r.role} style={{ ...card(on), padding: "18px 22px", marginBottom: 16 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{ width: 22, height: 22, borderRadius: 99, background: r.hex, boxShadow: "0 0 0 1px rgba(48,29,35,.2)" }} />
                    <Mono size={17}>{r.role} on background</Mono>
                  </div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 14, marginTop: 6 }}>
                    <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 52, letterSpacing: "-0.03em", color: INK }}>{ratio}</div>
                    <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 21, color: "#1F8A4C" }}>✓ needs {need}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Colors with jobs" lines={["Every color", "passes contrast."]} from={6} out={typeAt - 8} />
      {f >= typeAt - 8 && <Head f={f} kicker="Type · pattern" lines={["A type pairing,", "a pattern from its shapes."]} from={typeAt - 6} />}
    </Table>
  );
};

/* ---------------- 4. the first post, saved; nothing uploaded ---------------- */
const PX = 584, PY = 226;
const q = (key: string, click = CLICK) => Math.round((T.post[key] + click) / POST_RATE);
// the post's download is pressed after an 800 ms scroll and a 300 ms rest that follow its mark
const SAVE_POST = q("save", CLICK + 33), SAVE_PAT = q("pat");
const FILES = [["solvo-first-post.png", "1600 × 900", SAVE_POST], ["solvo-pattern.png", "1080 × 1080", SAVE_PAT]] as const;
const Post: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 160), proof = after(f, 12, 160, 14);
  return (
    <Table f={f + 520} at="64% 50%">
      <Push p={p} to={1.04} at="64% 58%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: PX, top: PY }}><Mount f={f} label="The first post, in the new kit" sheen={lin(f, 8, 40)}><Take name="post" rate={POST_RATE} /></Mount></div>
        </Layer>
        <Layer p={p} depth={1.35}>
          <div style={{ position: "absolute", left: 146, top: 320, width: 380 }}>
            {/* the network, after the snap: the photo never left */}
            <div style={{ position: "relative", padding: "24px 28px", borderRadius: 26, background: `linear-gradient(170deg, #4A2C36, ${INK} 45%, #1C1014)`, boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.22), inset 0 0 0 1px rgba(255,255,255,.07), ${lift(TINT, 0.8)}`, opacity: Math.min(1, proof * 2), transform: `translateY(${(1 - proof) * 40}px)` }}>
              <TopLight strength={0.08} />
              <Mono size={16} color="rgba(255,240,230,.6)">Network, after the snap</Mono>
              <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginTop: 8 }}>
                <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 78, letterSpacing: "-0.04em", color: ORANGE }}>0</div>
                <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, letterSpacing: "-0.03em", color: CREAM }}>bytes</div>
              </div>
              <div style={{ fontFamily: TEXT, fontSize: 22, color: "rgba(255,240,230,.82)" }}>of the photo sent anywhere.</div>
            </div>
            {/* and the two files, made in the browser */}
            {FILES.map(([name, size, at], i) => {
              const on = after(f, at + 4, 210, 13);
              return (
                <div key={name} style={{ ...card(on, 30), display: "flex", alignItems: "center", gap: 16, padding: "14px 20px", marginTop: 16 }}>
                  <div style={{ width: 44, height: 44, borderRadius: 12, background: `linear-gradient(160deg, #FF8A3D, ${ORANGE})`, boxShadow: "inset 0 1.5px 0 rgba(255,255,255,.5)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontFamily: TEXT, fontWeight: 800, fontSize: 24 }}>↓</div>
                  <div>
                    <div style={{ fontFamily: MONO, fontSize: 19, color: INK }}>{name}</div>
                    <div style={{ fontFamily: TEXT, fontSize: 18, color: MUTED }}>PNG · {size}{i === 0 ? " · in the Solvo kit" : ""}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="It all runs in your browser" lines={["A first post,", "and no upload."]} from={6} />
    </Table>
  );
};

/* ---------------- 5. the end card ---------------- */
const SHOTS_END = [["snap-viewfinder.jpg", "The snap"], ["solvo-first-post.png", "First post"], ["solvo-pattern.png", "Pattern"]] as const;
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 85), pill = after(f, 22);
  return (
    <Table f={f + 665} at="72% 34%">
      <Push p={p} to={1.04} at="74% 36%">
        <CoinShadow x={1640} y={300} size={200} color="rgba(90,50,20,.32)" />
        <Coin x={1640} y={300} size={200} turn={[0.2 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.01]} />
      </Push>
      <div style={{ position: "absolute", left: 96, top: 120 }}><Lines f={f} lines={["Snap anything.", "Get a brand."]} size={112} from={6} color={INK} shadow="0 10px 30px rgba(90,50,20,.16)" sun="none" /></div>
      <div style={{ position: "absolute", left: 104, top: 430, opacity: Math.min(1, pill * 2), transform: `translateY(${(1 - pill) * 24}px) scale(${0.96 + 0.04 * pill})`, transformOrigin: "left center", background: `linear-gradient(172deg, #4A2C36, ${INK} 45%, #1C1014)`, boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.25), ${lift(TINT, 0.6)}`, color: "#FFFFFF", fontFamily: DISPLAY, fontWeight: 800, fontSize: 54, letterSpacing: "-0.02em", padding: "22px 46px 26px", borderRadius: 999 }}>lumeo.technology/snap</div>
      <div style={{ position: "absolute", left: 96, top: 600, display: "flex", gap: 30 }}>
        {SHOTS_END.map(([file, name], i) => {
          const on = after(f, 10 + i * 4, 170, 14);
          return (
            <div key={file} style={{ position: "relative", width: 552, height: 400, padding: 16, paddingBottom: 46, borderRadius: 26, background: "linear-gradient(170deg, #FFFFFF, #EFE9DF)", opacity: Math.min(1, on * 2), transform: `translateY(${(1 - on) * 90 - f * 0.12 * (i % 2 ? 1 : 0.6)}px) rotate(${(i - 1) * 1.2}deg)`, boxShadow: `inset 0 2px 0 #fff, inset 0 0 0 1px rgba(120,90,60,.14), ${lift(TINT, 0.7)}` }}>
              <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 12, overflow: "hidden" }}>
                <Img src={staticFile(`rec/real/${file}`)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: i === 1 ? "0% 50%" : "50% 50%" }} />
                <Sheen p={lin(f, 20 + i * 5, 50 + i * 5)} strength={0.12} width={20} />
              </div>
              <div style={{ position: "absolute", left: 22, bottom: 12 }}><Mono size={16} color="rgba(48,29,35,.6)">{name}</Mono></div>
            </div>
          );
        })}
      </div>
    </Table>
  );
};

/** The cut: a camera's iris opens from the centre, its blades turning as it widens, with the next shot inside. */
const IrisCut: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame(), t = lin(f, 0, IRIS), kk = first ? 1 : 1 - (1 - t) ** 3;
  const N = 7, r = 8 + 1260 * kk, rot = -40 * (1 - kk);
  const pts = (rad: number, turn: number) => Array.from({ length: N }, (_, i) => { const a = ((i / N) * 360 + rot + turn) * (Math.PI / 180); return [960 + Math.cos(a) * rad, 540 + Math.sin(a) * rad]; });
  const inner = pts(r, 0), outer = pts(r + 160, 0);
  return (
    <AbsoluteFill style={{ clipPath: kk >= 1 ? undefined : `polygon(${inner.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(", ")})` }}>
      {children}
      {kk < 1 && (
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          {/* the blades' edges, catching the light as they part */}
          {inner.map(([x, y], i) => { const [nx, ny] = inner[(i + 1) % N], [ox, oy] = outer[(i + 1) % N]; return <path key={i} d={`M${x} ${y} L${nx} ${ny} L${ox} ${oy}`} fill="none" stroke={i % 2 ? "rgba(255,255,255,.75)" : ORANGE} strokeWidth={4 * (1 - kk) + 1.5} opacity={1 - kk} />; })}
        </svg>
      )}
    </AbsoluteFill>
  );
};

const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Camera key="c" />, <Kit key="k" />, <Post key="p" />, <End key="e" />];
export const RealSnapFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#EFE8DC", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => {
      const len = (SNAP_CUTS[i + 1] ?? SNAP_FRAMES) - SNAP_CUTS[i] + (i < SHOTS.length - 1 ? IRIS : 0);
      return <Sequence key={i} from={SNAP_CUTS[i]} durationInFrames={len}><IrisCut first={i === 0}>{shot}</IrisCut></Sequence>;
    })}
    <Audio src={staticFile("audio/lumeo-real-snap.wav")} />
  </AbsoluteFill>
);
