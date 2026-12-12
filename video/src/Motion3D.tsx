import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { C, MONO, TEXT, io } from "./Ad";

/**
 * The dark 3D motion kit shared by update videos (first made for update 46, now used by Update40Motion): a pixel grid on
 * near-black, a three.js stage with the sunset lights, dark glass, particle streams, dark cards tilted in perspective,
 * mono labels and subtitles that resolve out of noise. Update46Motion went white on the owner's request on 12 Dec and
 * keeps its own light pieces; it re-exports these so older imports keep working.
 */

const W = 1920, H = 1080;
export const CREAM = C.cream, MUTED = "#8F8A83";
export const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
export const HUES = [C.amber, C.ember, C.rose, C.violet, "#5B8CFF"];
export const hash = (a: number, b = 0) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

/* ---------- background: a dark pixel grid with a few cells glowing ---------- */
export const CELL = 48;
export const Grid: React.FC = () => {
  const f = useCurrentFrame();
  const cols = Math.ceil(W / CELL), rows = Math.ceil(H / CELL);
  const cells: React.ReactNode[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const k = r * cols + c, h = hash(k);
    const lit = h > 0.93 ? Math.max(0, Math.sin(f / 26 + h * 40)) : 0;
    cells.push(<rect key={k} x={c * CELL + 2} y={r * CELL + 2} width={CELL - 4} height={CELL - 4} rx={3} fill={lit > 0 ? HUES[k % HUES.length] : "#FFFFFF"} opacity={lit > 0 ? 0.05 + lit * 0.13 : 0.022} />);
  }
  return (
    <AbsoluteFill style={{ background: "#0B0A0A" }}>
      <svg width={W} height={H}>{cells}</svg>
      <AbsoluteFill style={{ background: "radial-gradient(70% 70% at 50% 45%, transparent 40%, rgba(11,10,10,.85) 100%)" }} />
    </AbsoluteFill>
  );
};

/* ---------- three.js ---------- */
// camera at z 16, fov 30: one unit at z 0 is 126 px, so HTML can sit next to a 3D object
export const U = 1080 / (2 * 16 * Math.tan(Math.PI / 12));
export const sx = (x: number) => 960 + x * U, sy = (y: number) => 540 - y * U;
export type V3 = [number, number, number];
export const bez = (a: V3, c: V3, b: V3, t: number): V3 => a.map((v, i) => (1 - t) * (1 - t) * v + 2 * (1 - t) * t * c[i] + t * t * b[i]) as V3;
export const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

export const Env: React.FC = () => {
  const { gl, scene } = useThree();
  useMemo(() => {
    scene.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.03).texture;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
  }, [gl, scene]);
  return null;
};
export const Stage: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ThreeCanvas width={W} height={H} camera={{ fov: 30, position: [0, 0, 16], near: 0.1, far: 100 }} gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
    <Env />
    <ambientLight intensity={0.35} />
    <directionalLight position={[4, 6, 8]} intensity={1.4} color="#FFE2CC" />
    <pointLight position={[-7, 3, 5]} intensity={110} distance={40} color={C.ember} />
    <pointLight position={[7, -3, 4]} intensity={100} distance={40} color={C.rose} />
    <pointLight position={[0, 5, -6]} intensity={80} distance={40} color={C.violet} />
    {children}
  </ThreeCanvas>
);

export const GLASS = { color: "#1E1A19", metalness: 0.6, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 } as const;
export const useBox = (w: number, h: number, d: number, r: number) => useMemo(() => new RoundedBoxGeometry(w, h, d, 6, r), [w, h, d, r]);

/** Lights travelling along an arc: the sentence on its way, or images coming back. */
export const Stream: React.FC<{ f: number; a: V3; c: V3; b: V3; p: number; color: string; flat?: boolean }> = ({ f, a, c, b, p, color, flat }) => {
  const chip = useBox(0.5, 0.5, 0.08, 0.06);
  const N = flat ? 4 : 9;
  return (
    <>
      {Array.from({ length: N }, (_, k) => {
        const t = (f * 0.014 + k / N) % 1;
        const pos = bez(a, c, b, t);
        const s = Math.min(1, t * 6, (1 - t) * 6) * p;
        return flat ? (
          <mesh key={k} geometry={chip} position={pos} rotation={[0.3, f / 25 + k, 0.2]} scale={s}>
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.7} />
          </mesh>
        ) : (
          <mesh key={k} position={pos} scale={s}>
            <sphereGeometry args={[0.09, 16, 16]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2.4} />
          </mesh>
        );
      })}
    </>
  );
};


/* ---------- HTML ---------- */
export const Label: React.FC<{ x: number; y: number; text: string; o: number; color?: string }> = ({ x, y, text, o, color = MUTED }) => (
  <div style={{ position: "absolute", left: x - 300, top: y, width: 600, textAlign: "center", fontFamily: MONO, fontSize: 17, letterSpacing: "0.2em", color, opacity: o }}>{text}</div>
);
export const GLYPHS = "▖▗▘▝▚▞█▓▒░";
/** One subtitle line that resolves out of noise, left to right, then fades. */
export const Subtitle: React.FC<{ text: string; from: number; to: number }> = ({ text, from, to }) => {
  const f = useCurrentFrame();
  if (f < from || f > to) return null;
  const shown = [...text].map((ch, i) => {
    const at = from + 4 + i * 0.7;
    if (f >= at + 5 || ch === " ") return ch;
    if (f < at) return "";
    return GLYPHS[Math.floor(hash(i, Math.floor(f / 2)) * GLYPHS.length)];
  }).join("");
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 922, textAlign: "center", fontFamily: TEXT, fontWeight: 600, fontSize: 44, letterSpacing: "-0.01em", color: CREAM, opacity: io(f, to - 10, to, 1, 0), whiteSpace: "pre" }}>{shown}</div>
  );
};
export const Pill: React.FC<{ text: string; o?: number }> = ({ text, o = 1 }) => (
  <span style={{ display: "inline-block", padding: "6px 14px", borderRadius: 999, background: SUNSET, fontFamily: MONO, fontSize: 15, fontWeight: 500, letterSpacing: "0.16em", color: "#fff", opacity: o }}>{text}</span>
);
/** A dark card turned slightly in perspective, swaying. */
export const Card: React.FC<{ x: number; y: number; w: number; h: number; o: number; tilt: number; head: [string, string]; children: React.ReactNode }> = ({ x, y, w, h, o, tilt, head, children }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, opacity: o, transform: `perspective(2200px) rotateY(${tilt + Math.sin(f / 55) * 1.5}deg) rotateX(${2 + (1 - o) * 14}deg) translateY(${(1 - o) * 40}px)`, borderRadius: 18, background: "rgba(20,18,17,.9)", boxShadow: "0 0 0 1px rgba(244,241,234,.12), 0 50px 110px rgba(0,0,0,.6)", padding: "26px 30px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 15, letterSpacing: "0.18em", color: MUTED }}><span>{head[0]}</span><span>{head[1]}</span></div>
      {children}
    </div>
  );
};
export const typed = (s: string, f: number, at: number, cps = 1.4) => s.slice(0, Math.max(0, Math.floor((f - at) * cps)));
export const Tick: React.FC<{ ok: boolean }> = ({ ok }) => (
  <span style={{ width: 26, height: 26, flexShrink: 0, borderRadius: 99, background: ok ? C.green : "rgba(244,241,234,.1)", display: "inline-flex", alignItems: "center", justifyContent: "center", boxShadow: ok ? "0 0 14px rgba(61,220,151,.5)" : "none" }}>
    {ok ? <svg width={15} height={15} viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#0B0A0A" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" /></svg> : null}
  </span>
);

