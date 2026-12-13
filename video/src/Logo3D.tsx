import React, { useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { C } from "./Ad";

/**
 * Lumeo's mark as a solid object: a thick dark coin with a milled sunset rim and the twelve rays raised on both
 * faces. HolderFilm puts Coin3D in its own scene; Logo3D is one full turn in LOGO_STEPS frames, for films that place the
 * mark many times and would rather use images than a WebGL canvas for each.
 */
export const LOGO_STEPS = 120, LOGO_SIZE = 720;

const STOPS = [C.amber, C.ember, C.rose, C.violet].map((c) => new THREE.Color(c));
/** The sunset across the mark, 0 at its left and 1 at its right. */
export const sunsetAt = (t: number) => { const k = Math.min(2.999, Math.max(0, t) * 3), i = Math.floor(k); return STOPS[i].clone().lerp(STOPS[i + 1], k - i); };
export const R = 3.35, D = 0.62, RAYS = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6);

export const Env: React.FC = () => {
  const { gl, scene } = useThree();
  useMemo(() => {
    scene.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.03).texture;
    scene.environmentIntensity = 0.45; // keeps the rays at the brand hexes
  }, [gl, scene]);
  return null;
};

/** A color with its sunset taken out, as bright as it was. */
const faded = (c: THREE.Color, gray: number) => { const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; return c.lerp(new THREE.Color(l, l, l), gray); };
/** `gray`: 0 is the mark in its colors, 1 the same shape without them. */
export const Coin3D: React.FC<{ gray?: number }> = ({ gray = 0 }) => {
  const body = useMemo(() => {
    // half profile of the coin: flat face, raised lip, rounded edge, and the same on the back
    const side = [[0, D - 0.12], [2.86, D - 0.12], [2.94, D], [3.2, D], [R - 0.05, D - 0.06], [R, D - 0.2]];
    return new THREE.LatheGeometry([...side, ...side.map(([x, y]) => [x, -y]).reverse()].map(([x, y]) => new THREE.Vector2(x, y)), 160);
  }, []);
  const ray = useMemo(() => new THREE.CapsuleGeometry(0.235, 1.12, 14, 36), []);
  const ridge = useMemo(() => new THREE.CapsuleGeometry(0.105, 2 * D - 0.62, 6, 14), []);
  return (
    <>
      <mesh geometry={body} rotation={[Math.PI / 2, 0, 0]}><meshPhysicalMaterial color="#1B1614" metalness={0.55} roughness={0.3} clearcoat={1} clearcoatRoughness={0.1} side={THREE.DoubleSide} /></mesh>
      {Array.from({ length: 96 }, (_, i) => {
        const a = (i * Math.PI) / 48, c = faded(sunsetAt((Math.cos(a) + 1) / 2), gray);
        return <mesh key={i} geometry={ridge} position={[Math.cos(a) * R, Math.sin(a) * R, 0]} rotation={[Math.PI / 2, 0, 0]}><meshPhysicalMaterial color={c} metalness={0.3} roughness={0.35} clearcoat={0.6} emissive={c} emissiveIntensity={0.08} /></mesh>;
      })}
      {[1, -1].map((s) => RAYS.map((a) => {
        // the gradient runs left to right as seen from the side the face is on
        const c = faded(sunsetAt((s * Math.cos(a) * 0.95 + 1) / 2), gray);
        return (
          <mesh key={`${s}${a}`} geometry={ray} position={[Math.cos(a) * 1.63, Math.sin(a) * 1.63, s * (D + 0.06)]} rotation={[0, 0, a - Math.PI / 2]}>
            <meshPhysicalMaterial color={c} metalness={0.1} roughness={0.25} clearcoat={1} clearcoatRoughness={0.08} emissive={c} emissiveIntensity={0.1} />
          </mesh>
        );
      }))}
    </>
  );
};

export const Logo3D: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <ThreeCanvas width={LOGO_SIZE} height={LOGO_SIZE} camera={{ fov: 26, position: [0, 0, 17], near: 0.1, far: 100 }} flat gl={{ antialias: true, alpha: true }}>
      <Env />
      <ambientLight intensity={0.2} />
      <directionalLight position={[-5, 7, 9]} intensity={1.3} color="#FFFFFF" />
      <group rotation={[0.16, 0, 0]}><group rotation={[0, (f / LOGO_STEPS) * Math.PI * 2, 0]}><Coin3D /></group></group>
    </ThreeCanvas>
  );
};
