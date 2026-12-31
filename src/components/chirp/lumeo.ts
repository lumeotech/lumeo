import { CURVE, SMOOTH, type Shape, type TinyLogo } from "@/lib/tiny";

/** Lumeo's own mark drawn for this format: twelve petals in four flat colors where the file has a gradient. So the page's first logo is there at once and takes half as long to play. */
const petal = (k: number): Shape => {
  const a = (k * Math.PI) / 6, at = (r: number, side: number) => ({ x: Math.round(60 + r * Math.cos(a) - side * Math.sin(a)), y: Math.round(60 + r * Math.sin(a) + side * Math.cos(a)) });
  return [{ ...at(25, 5.4), r: SMOOTH }, { ...at(54.4, 5.4), r: SMOOTH | CURVE }, { ...at(54.4, -5.4), r: SMOOTH }, { ...at(25, -5.4), r: SMOOTH | CURVE }];
};
export const LUMEO: TinyLogo = { w: 120, h: 120, layers: ([["#FF9E2D", [5, 6, 7]], ["#FF6B35", [4, 8]], ["#E8407A", [2, 3, 9, 10]], ["#A03BBE", [11, 0, 1]]] as const).map(([color, ks]) => ({ color, shapes: ks.map(petal) })) };
