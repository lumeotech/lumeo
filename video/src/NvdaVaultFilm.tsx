import React, { useEffect, useMemo, useState } from "react";
import { loadFont } from "@remotion/google-fonts/Archivo";
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Img, Sequence, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { MONO, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { CA } from "./Demo";
import { Coin3D, Env, R, sunsetAt } from "./Logo3D";

/**
 * The NVDA vault of the Lumeo × Idlex collab, with the holder as the hero, 25 s at 30 frames a second and 120 beats a minute (a beat is 15
 * frames). Its idea is plumbing you can see: a cold steel studio, an Idlex GPU node, a glass pipe and a glass vault. A
 * Lumeo job goes into the node, the collab bonus runs down the pipe into the vault as lime tokens, a chrome ring sweeps
 * up and turns them NVDA green, then an epoch ring closes on the floor and part of the vault goes out to $LUMEO holders
 * (more to bigger holdings) and to whitelisted wallets, and the camera comes in on "your wallet" as its NVDA lands. Every
 * cut fills the frame from below like the vault, under a
 * chrome waterline. It shows the mechanism only: no amounts, rates, minimum, dates or addresses. The vault is deployed but
 * pays no one yet, so the film says "first epochs coming".
 */
const { fontFamily: SANS } = loadFont("normal", { weights: ["600", "800"], subsets: ["latin"] });
export const NVDA_FRAMES = 750;
const INK = "#0D1318", GREEN = "#4C9A12", LIME = "#B9E64C", WIPE = 16;
const GREEN_TEXT = "linear-gradient(100deg, #2C7A0E, #4C9A12 50%, #79B32A)";
const GROUND = "linear-gradient(180deg, #EDF1F5 0%, #DCE3EA 66%, #C8D2DC 66%, #D6DEE6 100%)";
const STAGE = 105, END = 660;

/** The studio light for the stage: the room map, brighter than the coin's. */
const Studio: React.FC = () => {
  const { gl, scene } = useThree();
  useMemo(() => {
    scene.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 1;
  }, [gl, scene]);
  return null;
};

/** The cut: the next shot rises from below like the vault filling, under a moving chrome waterline. */
const Fill: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame();
  if (first || f > WIPE) return <AbsoluteFill>{children}</AbsoluteFill>;
  const level = 1110 - 1170 * io(f, 0, WIPE), pts: [number, number][] = [];
  for (let x = 0; x <= 1920; x += 40) pts.push([x, level + Math.sin(x / 150 + f * 0.8) * 18]);
  const clip = `polygon(${pts.map(([x, y]) => `${x}px ${y}px`).join(", ")}, 1920px 1080px, 0px 1080px)`;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: clip, WebkitClipPath: clip }}>{children}</AbsoluteFill>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        <defs>
          <linearGradient id="waterline" x1={0} y1={0} x2={1920} y2={0} gradientUnits="userSpaceOnUse">
            {["#FFFFFF", "#8E9BA8", "#FFFFFF", "#5F6E7C", "#F4F7FA", "#9AA7B4", "#FFFFFF"].map((c, k) => <stop key={k} offset={k / 6} stopColor={c} />)}
          </linearGradient>
        </defs>
        <polyline points={pts.map(([x, y]) => `${x},${y}`).join(" ")} fill="none" stroke="url(#waterline)" strokeWidth={12} />
        <polyline points={pts.map(([x, y]) => `${x},${y + 9}`).join(" ")} fill="none" stroke={GREEN} strokeWidth={3} opacity={0.8} />
      </svg>
    </AbsoluteFill>
  );
};

const Green: React.FC<{ children: React.ReactNode }> = ({ children }) => <span style={{ backgroundImage: GREEN_TEXT, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>{children}</span>;

/** Two lines, the second in green, rising in one after the other. */
const Lines: React.FC<{ lines: [string, string]; x: number; y: number; size: number; from?: number; to?: number }> = ({ lines, x, y, size, from = 0, to = Infinity }) => {
  const f = useCurrentFrame(), out = Number.isFinite(to) ? io(f, to - 8, to) : 0, show = (k: number) => io(f, from + k * 5, from + k * 5 + 13);
  if (f < from || f >= to) return null;
  return (
    <div style={{ position: "absolute", left: x, top: y, fontFamily: SANS, fontWeight: 800, fontSize: size, lineHeight: 1.08, letterSpacing: "-0.035em", color: INK, opacity: 1 - out }}>
      {lines.map((l, k) => (
        <div key={k} style={{ opacity: show(k), transform: `translateY(${(1 - show(k)) * 34 - out * 20}px)` }}>{k ? <Green>{l}</Green> : l}</div>
      ))}
    </div>
  );
};

/** The Lumeo coin in its own canvas, at film pixels x, y with radius `size`. */
const Coin: React.FC<{ x: number; y: number; size: number; turn: [number, number]; children?: React.ReactNode }> = ({ x, y, size, turn, children }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
    <Env /><ambientLight intensity={0.5} /><directionalLight position={[-1300, 1100, 1500]} intensity={1.8} /><directionalLight position={[1400, -500, 900]} intensity={0.6} color="#DDEFC8" />
    <group position={[x - 960, 540 - y, 0]} scale={size / R} rotation={[turn[0], turn[1], 0]}><Coin3D /></group>
    {children}
  </ThreeCanvas>
);

/* ---------------- the stage ---------------- */
const TILT = 0.2, NODE = { x: -1250, y: -140 }, TANK = { r: 230, top: 210, bottom: -250 }, SPOUT = 262, FLOOR = -290;
/** The row of GPU nodes on the network, behind the one that takes the job. */
const RACK = [-2150, -1550, -950, -350];
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
/** The tokens, in the order they come out of the node: when, and where each comes to rest in the vault. */
const TOKENS = Array.from({ length: 36 }, (_, i) => {
  const layer = Math.floor(i / 6), a = rnd() * Math.PI * 2, r = 30 + rnd() * 120;
  return { born: 34 + i * 3, rest: new THREE.Vector3(Math.cos(a) * r, TANK.bottom + 34 + layer * 25 + rnd() * 6, Math.sin(a) * r * 0.8), tilt: new THREE.Euler((rnd() - 0.5) * 0.45, rnd() * 3, (rnd() - 0.5) * 0.45), spin: rnd() * 6 };
});
const PIPE_FRAMES = 30, FALL_FRAMES = 16;
export const LANDINGS = TOKENS.map((t) => STAGE + t.born + PIPE_FRAMES + FALL_FRAMES); // for the music
/** Wallets: six $LUMEO holders (bigger holdings get more) and three whitelisted wallets (the same each). The first is
 * "your wallet", the one the camera comes in on. */
const WALLETS: { x: number; y: number; n: number; white?: boolean; tag: string }[] = [
  { x: 700, y: 150, n: 5, tag: "a3f" }, { x: 940, y: 150, n: 4, tag: "7c1" }, { x: 1180, y: 150, n: 3, tag: "e09" },
  { x: 700, y: -110, n: 3, tag: "4b2" }, { x: 940, y: -110, n: 2, tag: "91d" }, { x: 1180, y: -110, n: 2, tag: "c58" },
  { x: 1470, y: 220, n: 3, white: true, tag: "2fa" }, { x: 1470, y: 40, n: 3, white: true, tag: "d60" }, { x: 1470, y: -140, n: 3, white: true, tag: "8e4" },
];

/** A wallet card's face: dark glass with a crisp sheen band, what kind of wallet it is, a short made-up label and a chip. */
const faceOf = (k: number) => {
  const w = WALLETS[k], c = document.createElement("canvas"), W = 784, H = 464, x = c.getContext("2d")!;
  c.width = W; c.height = H;
  const bg = x.createLinearGradient(0, 0, W, H); bg.addColorStop(0, "#0E1417"); bg.addColorStop(1, "#22302C");
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  x.fillStyle = "rgba(255,255,255,.07)"; x.beginPath(); x.moveTo(W * 0.52, 0); x.lineTo(W * 0.7, 0); x.lineTo(W * 0.42, H); x.lineTo(W * 0.24, H); x.fill();
  const accent = k === 0 ? "#B9E64C" : w.white ? "#D7F26A" : "#9FB2BF";
  x.fillStyle = accent; x.font = `500 34px ${MONO}`; x.fillText(k === 0 ? "YOUR WALLET" : w.white ? "WHITELIST" : "$LUMEO HOLDER", 44, 74);
  x.fillStyle = "#F4F7FA"; x.font = `500 92px ${MONO}`; x.fillText(`0x…${w.tag}`, 44, 250);
  const chip = x.createLinearGradient(W - 170, 40, W - 50, 130); chip.addColorStop(0, "#F2F5F8"); chip.addColorStop(0.5, "#8D9AA6"); chip.addColorStop(1, "#E3E8EE");
  x.fillStyle = chip; x.beginPath(); x.roundRect(W - 170, 40, 120, 90, 16); x.fill();
  x.strokeStyle = "rgba(14,20,23,.45)"; x.lineWidth = 3; [70, 100].forEach((y) => { x.beginPath(); x.moveTo(W - 170, y); x.lineTo(W - 50, y); x.stroke(); });
  x.fillStyle = accent; x.beginPath(); x.roundRect(44, H - 84, 300, 14, 7); x.fill();
  x.fillStyle = "rgba(244,247,250,.25)"; [0, 1, 2].forEach((i) => { x.beginPath(); x.roundRect(380 + i * 110, H - 84, 90, 14, 7); x.fill(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};
/** The floor: light steel tiles with crisp seams. */
const floorTexture = () => {
  const c = document.createElement("canvas"), x = c.getContext("2d")!;
  c.width = c.height = 512;
  x.fillStyle = "#C4CED8"; x.fillRect(0, 0, 512, 512);
  x.fillStyle = "#A3B1BF"; x.fillRect(0, 0, 512, 4); x.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(24, 16); t.anisotropy = 16;
  return t;
};
/** Who each paid token goes to: the other wallets round by round so they fill at once, then your wallet last, slowly,
 * while the camera is on it. The rest stays in the vault. */
const OTHERS = (() => {
  const left = WALLETS.map((w) => w.n), out: { wallet: number; slot: number }[] = [];
  for (let round = 0; out.length < WALLETS.slice(1).reduce((s, w) => s + w.n, 0); round++) WALLETS.forEach((_, w) => { if (w > 0 && left[w] > 0) { left[w]--; out.push({ wallet: w, slot: round }); } });
  return out;
})();
const PAID = [...OTHERS, ...Array.from({ length: WALLETS[0].n }, (_, slot) => ({ wallet: 0, slot }))];
const leaveAt = (j: number) => (j < OTHERS.length ? 350 + j * 2.5 : 448 + (j - OTHERS.length) * 9), flightOf = (j: number) => (j < OTHERS.length ? 22 : 28);
export const PAYOUTS = PAID.map((_, j) => STAGE + leaveAt(j) + flightOf(j)); // for the music
const SWAP = [190, 240], EPOCH = [300, 345];

/** Where the stage sits: on the node, then the vault, then the wallets, then up close on your wallet. */
const HERO = [-536, -209, 1100], NEAR = 260; // NEAR: the stage sits this much closer than the coin, to fill the frame
const view = (s: number): [number, number, number] => {
  const p = 850 - 850 * io(s, 70, 110) - 720 * io(s, 262, 300), v = io(s, 405, 450);
  return [p + (HERO[0] - p) * v, HERO[1] * v, NEAR + (HERO[2] - NEAR) * v];
};
/** A point on the stage to film pixels, for the labels. */
const toScreen = (x: number, y: number, z: number, [ox, oy, oz]: [number, number, number]) => {
  const yy = y * Math.cos(TILT) - z * Math.sin(TILT), zz = y * Math.sin(TILT) + z * Math.cos(TILT), k = CAMERA.position[2] / (CAMERA.position[2] - zz - oz);
  return [960 + (x + ox) * k, 540 - (yy + oy) * k];
};

const Stage3D: React.FC<{ s: number; faces: THREE.Texture[]; floor: THREE.Texture }> = ({ s, faces, floor }) => {
  const g = useMemo(() => {
    const pipe = new THREE.CatmullRomCurve3([[-995, -40], [-880, 130], [-600, 245], [-270, 290], [-50, 290], [0, SPOUT]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    return {
      pipe, tube: new THREE.TubeGeometry(pipe, 160, 52, 32, false),
      token: new THREE.CylinderGeometry(42, 42, 12, 56), node: new RoundedBoxGeometry(500, 300, 170, 6, 26),
      tile: new RoundedBoxGeometry(170, 170, 22, 4, 16), wallet: new RoundedBoxGeometry(212, 132, 30, 5, 16), face: new THREE.PlaneGeometry(198, 117),
      glass: new THREE.CylinderGeometry(TANK.r, TANK.r, TANK.top - TANK.bottom, 96, 1, true), rim: new THREE.TorusGeometry(TANK.r, 9, 20, 96),
    };
  }, []);
  const mat = useMemo(() => ({
    lime: new THREE.MeshPhysicalMaterial({ color: "#A6DA2C", metalness: 0.3, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, emissive: "#5E8F0A", emissiveIntensity: 0.15 }),
    nvda: new THREE.MeshPhysicalMaterial({ color: "#48B014", metalness: 0.85, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, emissive: "#2A7408", emissiveIntensity: 0.3 }),
    faces: faces.map((map) => new THREE.MeshPhysicalMaterial({ map, metalness: 0.1, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.04 })),
    floor: new THREE.MeshBasicMaterial({ map: floor }), // unlit, so the seams stay crisp under the key light
    chrome: new THREE.MeshPhysicalMaterial({ color: "#E8EDF2", metalness: 1, roughness: 0.1, clearcoat: 1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: "#E4EEF5", metalness: 0, roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false }),
    graphite: new THREE.MeshPhysicalMaterial({ color: "#1C2320", metalness: 0.6, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.08 }),
    tile: new THREE.MeshPhysicalMaterial({ color: sunsetAt(0.45), metalness: 0.2, roughness: 0.2, clearcoat: 1 }),
    strip: new THREE.MeshBasicMaterial({ color: LIME }),
  }), [faces, floor]);
  const ringY = TANK.bottom + (TANK.top - TANK.bottom) * io(s, SWAP[0], SWAP[1]), arc = Math.PI * 2 * Math.min(1, Math.max(0, (s - EPOCH[0]) / (EPOCH[1] - EPOCH[0])));
  const epochRing = useMemo(() => (arc > 0.01 ? new THREE.TorusGeometry(300, 8, 14, 120, arc) : null), [arc]);
  const jobIn = io(s, 6, 30), jobGone = io(s, 30, 40), pulse = 0.5 + 0.5 * Math.sin(s / 3);
  return (
    <group position={view(s)} rotation={[TILT, 0, 0]}>
      <mesh material={mat.floor} position={[0, FLOOR, -2400]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[12000, 8000]} /></mesh>
      {/* the other GPU nodes on the network, each light on its own beat */}
      {RACK.map((x, k) => (
        <group key={x} position={[x, NODE.y, -1150]}>
          <mesh geometry={g.node} material={mat.graphite} />
          {[-100, 100].map((dx) => <mesh key={dx} material={mat.chrome} position={[dx, -10, 88]}><torusGeometry args={[82, 8, 16, 64]} /></mesh>)}
          <mesh material={mat.strip} position={[0, 118, 87]}><boxGeometry args={[400, 8, 3]} /></mesh>
          <mesh position={[0, 118, 88]}><boxGeometry args={[400, 8, 3]} /><meshBasicMaterial color="#FFFFFF" transparent opacity={0.5 * Math.max(0, Math.sin(s / 7 + k * 1.9))} /></mesh>
        </group>
      ))}
      {/* the GPU node, its two fans, its light and the job going in */}
      <mesh geometry={g.node} material={mat.graphite} position={[NODE.x, NODE.y, 0]} />
      {[-100, 100].map((dx) => (
        <group key={dx} position={[NODE.x + dx, NODE.y - 10, 88]}>
          <mesh material={mat.chrome}><torusGeometry args={[82, 8, 16, 64]} /></mesh>
          {Array.from({ length: 7 }, (_, k) => <mesh key={k} material={mat.chrome} rotation={[0, 0, (k * Math.PI * 2) / 7 + s * 0.35]} position={[0, 0, -4]}><boxGeometry args={[70, 16, 4]} /></mesh>)}
        </group>
      ))}
      <mesh material={mat.strip} position={[NODE.x, NODE.y + 118, 87]} scale={[1, 1, 1]}><boxGeometry args={[400, 8, 3]} /></mesh>
      <mesh position={[NODE.x, NODE.y + 118, 88]}><boxGeometry args={[400 * (0.3 + 0.7 * io(s, 30, 55)), 8, 3]} /><meshBasicMaterial color="#FFFFFF" transparent opacity={0.55 * pulse * io(s, 30, 55)} /></mesh>
      {jobGone < 1 && <mesh geometry={g.tile} material={mat.tile} position={[NODE.x - 720 + 470 * jobIn, NODE.y + 20, 60]} rotation={[0, 0.5 * (1 - jobIn), 0]} scale={1 - jobGone} />}
      {/* the glass pipe from the node to the vault */}
      <mesh geometry={g.tube} material={mat.glass} />
      <mesh material={mat.chrome} position={[-995, -40, 0]} rotation={[0, 0, -0.85]}><cylinderGeometry args={[62, 62, 30, 48]} /></mesh>
      <mesh material={mat.chrome} position={[0, SPOUT, 0]}><cylinderGeometry args={[62, 62, 30, 48]} /></mesh>
      {/* the vault: a glass tank on a chrome plinth, open at the top under the spout */}
      <mesh geometry={g.glass} material={mat.glass} position={[0, (TANK.top + TANK.bottom) / 2, 0]} />
      {[TANK.top, TANK.bottom].map((y) => <mesh key={y} geometry={g.rim} material={mat.chrome} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} />)}
      <mesh material={mat.chrome} position={[0, TANK.bottom - 22, 0]}><cylinderGeometry args={[TANK.r + 40, TANK.r + 50, 36, 96]} /></mesh>
      {s >= SWAP[0] - 4 && s <= SWAP[1] + 6 && <mesh position={[0, ringY, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[TANK.r + 14, 7, 16, 96]} /><meshBasicMaterial color="#F6FFE6" /></mesh>}
      {epochRing && <mesh geometry={epochRing} position={[0, FLOOR + 3, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]}><meshBasicMaterial color={GREEN} /></mesh>}
      {/* the wallets */}
      {WALLETS.map((w, k) => (
        <group key={k} position={[w.x, w.y, 0]} scale={io(s, 266 + k * 3, 282 + k * 3)}>
          <mesh geometry={g.wallet} material={mat.chrome} />
          <mesh geometry={g.face} material={mat.faces[k]} position={[0, 0, 15.5]} />
        </group>
      ))}
      {/* the tokens */}
      {TOKENS.map((t, i) => {
        const age = s - t.born;
        if (age < 0) return null;
        const j = TOKENS.length - 1 - i, leave = j < PAID.length ? leaveAt(j) : Infinity; // the top of the heap leaves first
        let p: THREE.Vector3, rot: [number, number, number] = [t.tilt.x, t.tilt.y, t.tilt.z];
        if (age < PIPE_FRAMES) { p = g.pipe.getPointAt(age / PIPE_FRAMES); rot = [age * 0.3 + t.spin, age * 0.2, 1.2]; }
        else if (age < PIPE_FRAMES + FALL_FRAMES) { const u = (age - PIPE_FRAMES) / FALL_FRAMES; p = new THREE.Vector3(t.rest.x * u, SPOUT - (SPOUT - t.rest.y) * u * u, t.rest.z * u); rot = [t.tilt.x + (1 - u) * 1.4, t.tilt.y, t.tilt.z]; }
        else if (s < leave) p = t.rest.clone();
        else {
          const pay = PAID[j], w = WALLETS[pay.wallet], u = Math.min(1, (s - leave) / flightOf(j)), e = 1 - (1 - u) ** 3;
          const to = new THREE.Vector3(w.x, w.y + 70 + pay.slot * 14, 0);
          p = t.rest.clone().lerp(to, e); p.y += Math.sin(Math.PI * u) * 110; rot = [t.tilt.x * (1 - e), t.tilt.y + u * 4, t.tilt.z * (1 - e)];
        }
        const swapped = s >= SWAP[0] && (age >= PIPE_FRAMES + FALL_FRAMES ? t.rest.y <= ringY || s > SWAP[1] : false);
        return <mesh key={i} geometry={g.token} material={swapped ? mat.nvda : mat.lime} position={p} rotation={rot} scale={age < PIPE_FRAMES ? 0.82 : 1} />;
      })}
    </group>
  );
};

/** A small ink label at a point on the stage. */
const Tag: React.FC<{ s: number; at: [number, number, number]; from: number; to: number; dy?: number; children: React.ReactNode; accent?: boolean }> = ({ s, at, from, to, dy = 0, children, accent }) => {
  if (s < from || s >= to) return null;
  const [x, y] = toScreen(at[0], at[1], at[2], view(s)), a = io(s, from, from + 10) * (1 - io(s, to - 8, to));
  return (
    <div style={{ position: "absolute", left: x, top: y + dy, transform: `translate(-50%, ${(1 - a) * 12}px)`, opacity: a, whiteSpace: "nowrap", fontFamily: MONO, fontWeight: 500, fontSize: 22, letterSpacing: "0.04em", textTransform: "uppercase", color: accent ? "#FFFFFF" : INK, background: accent ? GREEN : "rgba(255,255,255,.82)", padding: "9px 16px", borderRadius: 10, boxShadow: "0 0 0 1px rgba(13,19,24,.12), 0 10px 24px rgba(13,19,24,.12)", display: "flex", alignItems: "center", gap: 10 }}>
      {children}
    </div>
  );
};

const SKY = "linear-gradient(180deg, #EEF2F6 0%, #DFE6ED 100%)";
const Stage: React.FC = () => {
  const s = useCurrentFrame();
  // the wallet faces are drawn once the mono font is in, so the labels never fall back to another face
  const [art, setArt] = useState<{ faces: THREE.Texture[]; floor: THREE.Texture } | null>(null);
  const [wait] = useState(() => delayRender("wallet faces"));
  useEffect(() => {
    document.fonts.load(`500 92px ${MONO}`).then(() => { setArt({ faces: WALLETS.map((_, k) => faceOf(k)), floor: floorTexture() }); continueRender(wait); });
  }, [wait]);
  return (
    <AbsoluteFill style={{ background: SKY }}>
      <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
        <Studio /><ambientLight intensity={0.45} /><directionalLight position={[-1200, 1400, 1600]} intensity={2} /><directionalLight position={[1500, 300, 900]} intensity={0.8} color="#E6F4D2" />
        <fog attach="fog" args={["#E2E8EE", 3400, 9000]} />
        {art && <Stage3D s={s} faces={art.faces} floor={art.floor} />}
      </ThreeCanvas>
      <Tag s={s} at={[NODE.x - 250, NODE.y + 20, 60]} from={8} to={42} dy={-150}>Lumeo job</Tag>
      <Tag s={s} at={[NODE.x, NODE.y - 150, 0]} from={14} to={110} dy={26}><Img src={staticFile("idlex-mark.svg")} style={{ width: 26, height: 26 }} />Idlex GPU node</Tag>
      <Tag s={s} at={[-560, 270, 0]} from={50} to={170} dy={70}>Collab bonus</Tag>
      <Tag s={s} at={[0, TANK.bottom - 40, 0]} from={100} to={298} dy={40}>Vault</Tag>
      <Tag s={s} at={[TANK.r + 40, 40, 0]} from={SWAP[0] + 22} to={402} dy={-20} accent>NVDA</Tag>
      <Tag s={s} at={[0, TANK.bottom - 44, 300]} from={EPOCH[0]} to={402} dy={34}>Every 6 hours</Tag>
      <Tag s={s} at={[940, 250, 0]} from={290} to={402} dy={-30}>$LUMEO holders above a minimum</Tag>
      <Tag s={s} at={[1470, 320, 0]} from={295} to={402} dy={-30}>Whitelisted</Tag>
      <Tag s={s} at={[700, 90, 0]} from={440} to={556} dy={16} accent>Your wallet</Tag>
      <div style={{ position: "absolute", right: 64, bottom: 56, fontFamily: SANS, fontWeight: 600, fontSize: 26, color: INK, background: "rgba(255,255,255,.78)", padding: "12px 22px", borderRadius: 999, boxShadow: `inset 0 0 0 2px ${GREEN}`, opacity: io(s, 6, 18) }}>Live on Robinhood Chain · first epochs coming</div>
      <Lines lines={["Where it comes from:", "a Lumeo job on an Idlex GPU node."]} x={90} y={70} size={64} from={4} to={72} />
      <Lines lines={["Part of each job is a collab bonus.", "It flows into the vault."]} x={90} y={70} size={64} from={78} to={186} />
      <Lines lines={["The vault swaps", "the bonus to NVDA."]} x={90} y={70} size={64} from={192} to={296} />
      <Lines lines={["Each 6-hour epoch, distribute() sends NVDA", "to holders above a minimum, plus the whitelist."]} x={90} y={70} size={52} from={302} to={404} />
      <Lines lines={["Hold $LUMEO above the minimum all epoch,", "and NVDA comes to your wallet."]} x={90} y={70} size={54} from={410} to={560} />
    </AbsoluteFill>
  );
};

/** 1. The coin and the problem. */
const Opening: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: GROUND }}>
      <Coin x={1620} y={500} size={250} turn={[0.16 + Math.sin(f / 26) * 0.05, -0.55 + f * 0.012]} />
      <Lines lines={["Most holder rewards are a black box.", "This one you can follow."]} x={110} y={380} size={72} from={6} />
    </AbsoluteFill>
  );
};

/** 3. The end card: the coin, a short stack of NVDA tokens, where the vault stands, the link and the contract. */
const End: React.FC = () => {
  const f = useCurrentFrame(), show = (k: number) => io(f, 8 + k * 6, 22 + k * 6);
  const nvda = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#48B014", metalness: 0.85, roughness: 0.16, clearcoat: 1, emissive: "#2A7408", emissiveIntensity: 0.3 }), []);
  return (
    <AbsoluteFill style={{ background: GROUND }}>
      <Coin x={1440} y={470} size={230} turn={[0.14 + Math.sin(f / 24) * 0.05, -0.45 + f * 0.007]}>
        <Studio />
        <group position={[1770 - 960, 540 - 720, 0]} rotation={[0.35, 0, 0]}>
          {Array.from({ length: 6 }, (_, k) => <mesh key={k} material={nvda} position={[(k % 2) * 6 - 3, k * 18 + (1 - io(f, 10 + k * 3, 22 + k * 3)) * 160, 0]} rotation={[0, k * 0.7, 0]}><cylinderGeometry args={[88, 88, 16, 64]} /></mesh>)}
        </group>
      </Coin>
      <div style={{ position: "absolute", left: 1770, top: 830, transform: "translateX(-50%)", fontFamily: MONO, fontWeight: 500, fontSize: 24, letterSpacing: "0.06em", color: "#FFFFFF", background: GREEN, padding: "8px 16px", borderRadius: 10, opacity: show(1) }}>NVDA</div>
      <div style={{ position: "absolute", left: 110, top: 250, fontFamily: SANS, fontWeight: 800, fontSize: 80, lineHeight: 1.06, letterSpacing: "-0.04em", color: INK }}>
        <div style={{ opacity: show(0), transform: `translateY(${(1 - show(0)) * 30}px)` }}>The NVDA vault is live</div>
        <div style={{ opacity: show(0), transform: `translateY(${(1 - show(0)) * 30}px)` }}><Green>on Robinhood Chain.</Green></div>
      </div>
      <div style={{ position: "absolute", left: 114, top: 470, fontFamily: SANS, fontWeight: 600, fontSize: 40, color: "rgba(13,19,24,.72)", opacity: show(1) }}>First epochs coming.</div>
      <div style={{ position: "absolute", left: 110, top: 570, opacity: show(2), transform: `translateY(${(1 - show(2)) * 24}px)`, background: INK, color: "#FFFFFF", fontFamily: SANS, fontWeight: 800, fontSize: 46, letterSpacing: "-0.02em", padding: "18px 38px 22px", borderRadius: 999 }}>lumeo.technology/idlex</div>
      <div style={{ position: "absolute", left: 110, top: 708, opacity: show(3), transform: `translateY(${(1 - show(3)) * 24}px)`, background: "rgba(255,255,255,.8)", color: INK, fontFamily: MONO, fontWeight: 500, fontSize: 25, padding: "14px 26px", borderRadius: 12, boxShadow: "0 0 0 1px rgba(13,19,24,.18)" }}>CA {CA}</div>
    </AbsoluteFill>
  );
};

export const CUTS = [0, STAGE, END];
const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Stage key="s" />, <End key="e" />];

export const NvdaVaultFilm: React.FC = () => (
  <AbsoluteFill style={{ background: GROUND, overflow: "hidden" }}>
    {SHOTS.map((shot, i) => (
      <Sequence key={i} from={CUTS[i]} durationInFrames={(CUTS[i + 1] ?? NVDA_FRAMES) - CUTS[i] + (i < SHOTS.length - 1 ? WIPE + 1 : 0)}><Fill first={i === 0}>{shot}</Fill></Sequence>
    ))}
    <Audio src={staticFile("audio/lumeo-nvda-vault.wav")} />
  </AbsoluteFill>
);
