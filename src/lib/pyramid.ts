/**
 * /pyramid: a phone hologram. A small clear pyramid stands upside down on the screen and each of its four faces
 * reflects one copy of the logo, so the logo seems to float inside it. What can be worked out without a screen lives
 * here: where the four copies go, how they turn over the loop, the cut template in millimetres and the share link.
 * Pure, no browser.
 */

/** How long the loop is, in seconds: the logo makes one whole turn. */
export const LOOP_SECONDS = 8;

export type View = { x: number; y: number; angle: number; side: number };

/**
 * The four copies on a W × H screen, in the order bottom, left, top, right. Each sits on the line from the center to
 * one edge, `angle` turned (radians, clockwise) from the bottom one, with its top pointing out, away from the center:
 * the face above it is tilted 45°, so what lies further out shows higher up in the reflection. `side` is the square
 * the logo fits in; the square stays inside its own quarter (between the two diagonals), so no copy shows in the wrong face.
 */
export function viewLayout(W: number, H: number, fill = 0.96): View[] {
  const half = (Math.min(W, H) * fill) / 2;
  // A square of side a at distance d from the center touches both diagonals when a / 2 = d - a / 2, and the edge when d + a / 2 = half.
  const d = (half * 2) / 3, a = (half * 2) / 3, cx = W / 2, cy = H / 2;
  return [0, 1, 2, 3].map((k) => {
    const angle = (k * Math.PI) / 2;
    return { x: cx - d * Math.sin(angle), y: cy + d * Math.cos(angle), angle, side: a };
  });
}

/**
 * The logo's turn about its own upright axis at `t` seconds, for view `k`, in radians. The four faces look at one logo
 * from four sides, so each sees it a quarter turn on from the last. With reduced motion it stands still, face on.
 */
export function turnAt(t: number, k: number, calm = false): number {
  if (calm) return 0;
  return (2 * Math.PI * (((t % LOOP_SECONDS) + LOOP_SECONDS) % LOOP_SECONDS)) / LOOP_SECONDS + (k * Math.PI) / 2;
}

/** A gentle float up and down over the loop, as a share of the logo's size (two rises per loop, so it loops cleanly). */
export const floatAt = (t: number, calm = false) => (calm ? 0 : 0.03 * Math.sin((4 * Math.PI * t) / LOOP_SECONDS));

export type Pt = { x: number; y: number };

/** The two pyramid sizes. A face is a trapezoid: `top` the small end on the screen, `bottom` the open end, `height` between them, all mm. */
export const SIZES = {
  phone: { name: "Phone", top: 10, bottom: 60, height: 35 },
  tablet: { name: "Tablet", top: 18, bottom: 108, height: 63 },
} as const;
export type SizeId = keyof typeof SIZES;

export type Net = {
  /** The outline to cut, one closed polygon, in mm. */
  cut: Pt[];
  /** The three lines to score and fold, each [from, to]. */
  folds: [Pt, Pt][];
  /** The four faces, each four corners: small end first, then the open end. */
  faces: Pt[][];
  w: number;
  h: number;
};

/**
 * The pyramid as one flat piece: four faces side by side around the point where their slanted sides would meet, so
 * neighbours share a fold line and only the last seam needs tape. Turned so it takes the least room, placed with its
 * corner at (margin, margin).
 */
export function pyramidNet(size: SizeId, margin = 0): Net {
  const { top, bottom, height } = SIZES[size];
  // The slanted sides meet `apex` mm above the open end.
  const apex = (height * bottom) / (bottom - top), far = Math.hypot(bottom / 2, apex), near = Math.hypot(top / 2, apex - height);
  const step = 2 * Math.atan2(bottom / 2, apex);
  const ray = (k: number, r: number, turn: number): Pt => ({ x: r * Math.cos(turn + k * step), y: r * Math.sin(turn + k * step) });
  let best: { turn: number; area: number } = { turn: 0, area: Infinity };
  for (let deg = 0; deg < 360; deg++) {
    const turn = (deg * Math.PI) / 180, pts = [0, 1, 2, 3, 4].flatMap((k) => [ray(k, far, turn), ray(k, near, turn)]);
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), h = Math.max(...ys) - Math.min(...ys), area = (Math.max(...xs) - Math.min(...xs)) * h + h * 0.01; // wide rather than tall, to leave room for the steps
    if (area < best.area - 1e-9) best = { turn, area };
  }
  const outer = [0, 1, 2, 3, 4].map((k) => ray(k, far, best.turn)), inner = [0, 1, 2, 3, 4].map((k) => ray(k, near, best.turn));
  const all = [...outer, ...inner], x0 = Math.min(...all.map((p) => p.x)), y0 = Math.min(...all.map((p) => p.y));
  const at = (p: Pt): Pt => ({ x: p.x - x0 + margin, y: p.y - y0 + margin });
  const o = outer.map(at), i = inner.map(at);
  return {
    cut: [...o, ...[...i].reverse()],
    folds: [1, 2, 3].map((k) => [i[k], o[k]] as [Pt, Pt]),
    faces: [0, 1, 2, 3].map((k) => [i[k], i[k + 1], o[k + 1], o[k]]),
    w: Math.max(...all.map((p) => p.x)) - x0 + margin * 2,
    h: Math.max(...all.map((p) => p.y)) - y0 + margin * 2,
  };
}

/** The page the template prints on: A4 fits both sizes and Letter does too, so it is set to A4's 210 × 297 mm. */
export const PAGE = { w: 210, h: 297 } as const;
export const STEPS = [
  "Print at 100% (actual size). The test line should measure 50 mm.",
  "Lay a clear sheet (a CD case or an overhead sheet) on top, trace it, then cut the solid lines.",
  "Score and fold the dashed lines, tape the open seam, and stand the small end on the screen's center.",
] as const;

const mm = (n: number) => +n.toFixed(2);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** The printable template as an SVG page at real size (mm units). */
export function templateSvg(size: SizeId, brand: string): string {
  const s = SIZES[size], net = pyramidNet(size), left = (PAGE.w - net.w) / 2, top = 46;
  const pts = (l: Pt[]) => l.map((p) => `${mm(p.x + left)},${mm(p.y + top)}`).join(" ");
  const text = (x: number, y: number, t: string, px: number, weight = 400) => `<text x="${mm(x)}" y="${mm(y)}" font-size="${px}" font-weight="${weight}" font-family="Helvetica, Arial, sans-serif" fill="#111">${esc(t)}</text>`;
  const below = top + net.h + 14;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE.w}mm" height="${PAGE.h}mm" viewBox="0 0 ${PAGE.w} ${PAGE.h}">`,
    `<rect width="${PAGE.w}" height="${PAGE.h}" fill="#fff"/>`,
    text(15, 22, `Hologram pyramid · ${s.name}`, 7, 700),
    text(15, 31, `${brand} · each face: ${s.top / 10} cm small end, ${s.bottom / 10} cm open end, ${s.height / 10} cm tall`, 3.6),
    `<polygon points="${pts(net.cut)}" fill="none" stroke="#111" stroke-width="0.35" stroke-linejoin="round"/>`,
    ...net.folds.map((f) => `<polyline points="${pts(f)}" fill="none" stroke="#111" stroke-width="0.3" stroke-dasharray="2 1.5"/>`),
    text(15, below, "Solid line: cut.   Dashed line: score and fold.", 3.6, 700),
    ...STEPS.map((t, k) => text(15, below + 9 + k * 7, `${k + 1}. ${t}`, 3.1)),
    `<line x1="15" y1="${mm(below + 36)}" x2="65" y2="${mm(below + 36)}" stroke="#111" stroke-width="0.5"/>`,
    `<line x1="15" y1="${mm(below + 33)}" x2="15" y2="${mm(below + 39)}" stroke="#111" stroke-width="0.5"/><line x1="65" y1="${mm(below + 33)}" x2="65" y2="${mm(below + 39)}" stroke="#111" stroke-width="0.5"/>`,
    text(69, below + 37.2, "Test line: 50 mm", 3.1),
    text(15, PAGE.h - 12, "Made with Lumeo · lumeo.technology/pyramid", 3, 400),
    `</svg>`,
  ].join("\n");
}

/** The share link: a ready-made kit by its id, or an own kit packed after the # in /play's format. */
export function pyramidLink(origin: string, kit: { id: string } | { packed: string }): string {
  return "packed" in kit ? `${origin}/pyramid#${kit.packed}` : `${origin}/pyramid?kit=${encodeURIComponent(kit.id)}`;
}

export function readPyramidLink(search: string, hash: string): { kit: string | null; packed: string | null } {
  const packed = hash.replace(/^#/, "");
  return { kit: new URLSearchParams(search).get("kit") || null, packed: packed.length > 1 ? packed : null };
}
