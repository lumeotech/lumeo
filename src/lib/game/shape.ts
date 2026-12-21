import { blur, boxOf, logoShape, outlineField, puffField } from "../cast.ts";

/** The logo as a game piece, computed from its pixels: its outline as a distance field, the shapes that look like it but do not fit, and its solid. */

/** Cells a side of the distance field, and how much of it the logo's longer side fills. */
export const N = 512, FILL = 0.8;

export type Piece = { field: Float32Array; /** Puffed-up height, squared, M × M. */ film: Float32Array; /** The square of the source picture that the field covers. */ crop: { x: number; y: number; side: number } };
/** Cells a side of the height film. */
export const M = 256;

/** The piece from a logo's pixels (RGBA, n × n, with empty room around it). Null when there is no shape in it. */
export function pieceOf(rgba: ArrayLike<number>, n: number): Piece | null {
  const mask = logoShape(rgba, n);
  if (!mask) return null;
  const box = boxOf(mask, n), side = box.side / FILL, fine = outlineField(mask, n), x0 = box.cx - side / 2, y0 = box.cy - side / 2;
  const read = (x: number, y: number) => fine[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))];
  const raw = Float32Array.from({ length: N * N }, (_, i) => {
    const x = x0 + (((i % N) + 0.5) / N) * side - 0.5, y = y0 + ((((i / N) | 0) + 0.5) / N) * side - 0.5, a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b;
    return ((read(a, b) * (1 - u) + read(a + 1, b) * u) * (1 - v) + (read(a, b + 1) * (1 - u) + read(a + 1, b + 1) * u) * v) * (n / side);
  });
  // The outline was read pixel by pixel; without this its steps show in the light. A thin mark gets less of it.
  const thick = -raw.reduce((a, b) => Math.min(a, b), 0) * N, field = blur(raw, N, N, Math.max(1, Math.min(3, Math.round(thick / 8))));
  const small = Float32Array.from({ length: M * M }, (_, i) => field[((i / M) | 0) * 2 * N + (i % M) * 2]);
  return { field, film: blur(puffField(small, M), M, M, 1), crop: { x: x0, y: y0, side } };
}

export type Turn = [number, number, number, number];
const turn = (deg: number): Turn => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [c, s, -s, c]; };
/** Ways to get a logo wrong, each as the matrix from a point of the wall to the point of the logo cut there: turned or mirrored, then squeezed or too small. */
export const TURNED: Turn[] = [turn(180), [-1, 0, 0, 1], turn(90), turn(-90), turn(45)], SQUEEZED: Turn[] = [[1 / 0.55, 0, 0, 1], [1, 0, 0, 1 / 0.55], [1 / 0.58, 0, 0, 1 / 0.58]];
export const RIGHT: Turn = [1, 0, 0, 1];
/** A wrong shape shares at most this much with the logo, so nobody is asked to spot a hair's difference. */
export const ALIKE = 0.74;

/** How much of the logo and the logo turned this way are the same area (1: all of it). */
export function overlap(field: Float32Array, m: Turn): number {
  const S = 96, inside = (x: number, y: number) => { const a = Math.floor((x + 0.5) * N), b = Math.floor((y + 0.5) * N); return a >= 0 && b >= 0 && a < N && b < N && field[b * N + a] < 0; };
  let both = 0, any = 0;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = ((i + 0.5) / S - 0.5) * 1.2, y = ((j + 0.5) / S - 0.5) * 1.2, a = inside(x, y), b = inside(m[0] * x + m[1] * y, m[2] * x + m[3] * y);
    if (a && b) both++;
    if (a || b) any++;
  }
  return any ? both / any : 1;
}

/** The wrong shapes for this logo. A disc, a sun or a star with many points looks the same however it is turned, so it only gets the squeezed and small ones. */
export function wrongShapes(field: Float32Array): Turn[] {
  const round = [72, 60, 45, 40, 36, 30, 22.5].some((deg) => overlap(field, turn(deg)) > 0.8);
  return [...(round ? [] : TURNED), ...SQUEEZED].filter((m) => overlap(field, m) <= ALIKE);
}

/** The line where the field is `level`, as pieces [x0, y0, x1, y1] with the inside on the left; x and y from -0.5 to 0.5, y up. */
export function outline(field: Float32Array, level = 0, cells = 128): Float32Array {
  const out: number[] = [];
  cellsOf(field, level, cells, (poly) => { for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if (a[2] && b[2]) out.push(a[0], a[1], b[0], b[1]); } });
  return new Float32Array(out);
}

/** The logo's face in triangles: x, y per corner. Its height comes from the film. */
export function face(field: Float32Array, cells = 128): Float32Array {
  const out: number[] = [];
  cellsOf(field, 0, cells, (poly) => { for (let i = 2; i < poly.length; i++) for (const p of [poly[0], poly[i - 1], poly[i]]) out.push(p[0], p[1]); });
  return new Float32Array(out);
}

/** Marching squares: each cell's part inside the line, counter-clockwise, as [x, y, on the line]. */
function cellsOf(field: Float32Array, level: number, cells: number, emit: (poly: [number, number, boolean][]) => void) {
  const k = N / cells, at = (i: number, j: number) => field[Math.min(N - 1, j * k) * N + Math.min(N - 1, i * k)] - level;
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    // Counter-clockwise with y up; the field's rows go down.
    const corners = [[i, j + 1], [i + 1, j + 1], [i + 1, j], [i, j]] as const, v = corners.map(([a, b]) => at(a, b));
    if (v.every((x) => x >= 0)) continue;
    const poly: [number, number, boolean][] = [], put = (a: number, b: number, line: boolean) => poly.push([(a * k + 0.5) / N - 0.5, 0.5 - (b * k + 0.5) / N, line]);
    for (let c = 0; c < 4; c++) {
      const d = (c + 1) % 4, a = v[c], b = v[d];
      if (a < 0) put(corners[c][0], corners[c][1], false);
      if (a < 0 !== b < 0) { const t = a / (a - b); put(corners[c][0] + (corners[d][0] - corners[c][0]) * t, corners[c][1] + (corners[d][1] - corners[c][1]) * t, true); }
    }
    emit(poly);
  }
}
