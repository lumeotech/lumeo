// Five drawn sample people for the crew film (CrewFilm.tsx). Nobody real: each is drawn here from a few shapes, in a
// room and a light of their own, so their selfies do not match. Runs in a page (the recorder injects it) and draws
// one person on a canvas; `t` (seconds) makes the camera ones breathe a little.
// eslint-disable-next-line no-unused-vars
function crewFaces() {
  const PEOPLE = [
    { name: "Ava Moreno", role: "Founder", skin: "#C98E6B", hair: "#2B1A12", style: "long", shirt: "#E9E4DA", wall: "#BFD3E6", room: "window", light: 1.3, cast: "#DCE9FF", scale: 0.92, dx: -30 },
    { name: "Kenji Sato", role: "Engineering", skin: "#E7C3A2", hair: "#121014", style: "short", glasses: true, shirt: "#2F3A48", wall: "#2E4A3A", room: "lamp", light: 0.42, cast: "#FFC27A", scale: 1, dx: 18 },
    { name: "Zara Okafor", role: "Design", skin: "#6E4330", hair: "#16100D", style: "curly", shirt: "#F2B33D", wall: "#B4532F", room: "brick", light: 0.9, cast: "#FFE0B8", scale: 1.06, dx: 10 },
    { name: "Tom Becker", role: "Community", skin: "#F0CBB0", hair: "#C9A15A", style: "side", shirt: "#4B6E5A", wall: "#D9CBB0", room: "shelf", light: 0.7, cast: "#D8F2C8", scale: 0.88, dx: -12 },
    { name: "Priya Nair", role: "Growth", skin: "#A86F50", hair: "#1E1210", style: "bun", shirt: "#7A2E5A", wall: "#6B4C8A", room: "plain", light: 1.05, cast: "#FFD6EC", scale: 1.02, dx: 24 },
  ];
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))))); return `rgb(${c})`; };
  const ell = (x, cx, cy, rx, ry, fill) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.fillStyle = fill; x.fill(); };

  function room(x, W, H, p, u) {
    x.fillStyle = p.wall; x.fillRect(0, 0, W, H);
    if (p.room === "window") {
      const wx = W * 0.62, wy = H * 0.08, ww = W * 0.3, wh = H * 0.55;
      x.fillStyle = "#F7FBFF"; x.fillRect(wx, wy, ww, wh);
      x.fillStyle = shade(p.wall, -0.15); x.fillRect(wx + ww / 2 - 6 * u, wy, 12 * u, wh); x.fillRect(wx, wy + wh / 2 - 6 * u, ww, 12 * u);
      x.strokeStyle = shade(p.wall, -0.2); x.lineWidth = 16 * u; x.strokeRect(wx, wy, ww, wh);
    } else if (p.room === "lamp") {
      const g = x.createRadialGradient(W * 0.18, H * 0.3, 10, W * 0.18, H * 0.3, W * 0.4); g.addColorStop(0, shade(p.wall, 0.45)); g.addColorStop(1, p.wall);
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.fillStyle = "#1B1A18"; x.beginPath(); x.moveTo(W * 0.12, H * 0.2); x.lineTo(W * 0.24, H * 0.2); x.lineTo(W * 0.21, H * 0.1); x.lineTo(W * 0.15, H * 0.1); x.closePath(); x.fill();
      x.fillStyle = "#FFE2A8"; x.fillRect(W * 0.13, H * 0.2, W * 0.1, 6 * u);
    } else if (p.room === "brick") {
      x.strokeStyle = shade(p.wall, -0.25); x.lineWidth = 5 * u;
      for (let r = 0, y = 0; y < H; r++, y += 46 * u) { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); for (let bx = (r % 2) * 55 * u; bx < W; bx += 110 * u) { x.beginPath(); x.moveTo(bx, y); x.lineTo(bx, y + 46 * u); x.stroke(); } }
    } else if (p.room === "shelf") {
      for (const sy of [0.22, 0.5]) {
        x.fillStyle = shade(p.wall, -0.35); x.fillRect(W * 0.04, H * sy, W * 0.3, 14 * u);
        const books = ["#8C3B2E", "#2F5D7C", "#D6A44A", "#3E6B4F", "#6A4C7D", "#C7663A"];
        let bx = W * 0.05;
        books.forEach((c, i) => { const bw = (24 + (i * 7) % 18) * u, bh = (90 + (i * 13) % 40) * u; x.fillStyle = c; x.fillRect(bx, H * sy - bh, bw, bh); bx += bw + 4 * u; });
      }
    } else {
      x.fillStyle = shade(p.wall, -0.12); x.fillRect(0, H * 0.78, W, H * 0.22);
    }
  }

  function draw(x, W, H, p, t = 0) {
    const u = Math.min(W, H) / 960, s = p.scale * u, cx = W / 2 + p.dx * u + Math.sin(t * 1.3) * 5 * u, cy = H * 0.44 + Math.sin(t * 0.9) * 3 * u;
    room(x, W, H, p, u);
    // shoulders and neck
    ell(x, cx, cy + 520 * s, 330 * s, 230 * s, p.shirt);
    x.fillStyle = shade(p.skin, -0.18); x.fillRect(cx - 62 * s, cy + 120 * s, 124 * s, 140 * s);
    ell(x, cx, cy + 262 * s, 62 * s, 28 * s, shade(p.skin, -0.18));
    // hair behind the head
    if (p.style === "long") { x.fillStyle = p.hair; x.beginPath(); x.roundRect(cx - 190 * s, cy - 150 * s, 380 * s, 470 * s, 120 * s); x.fill(); }
    if (p.style === "curly") for (let a = 0; a < 26; a++) { const ang = Math.PI * (0.9 + (a / 25) * 1.2), r = 165 * s; ell(x, cx + Math.cos(ang) * r, cy - 30 * s + Math.sin(ang) * r * 1.05, 62 * s, 62 * s, p.hair); }
    if (p.style === "bun") ell(x, cx, cy - 250 * s, 78 * s, 70 * s, p.hair);
    // ears and head, lit from the upper left
    ell(x, cx - 150 * s, cy + 10 * s, 26 * s, 40 * s, shade(p.skin, -0.12));
    ell(x, cx + 150 * s, cy + 10 * s, 26 * s, 40 * s, shade(p.skin, -0.12));
    const g = x.createRadialGradient(cx - 50 * s, cy - 60 * s, 20 * s, cx, cy, 230 * s); g.addColorStop(0, shade(p.skin, 0.12)); g.addColorStop(0.7, p.skin); g.addColorStop(1, shade(p.skin, -0.22));
    ell(x, cx, cy, 150 * s, 190 * s, g);
    // hair on top
    x.fillStyle = p.hair;
    x.beginPath();
    if (p.style === "short") { x.ellipse(cx, cy - 110 * s, 160 * s, 105 * s, 0, Math.PI, 0); x.lineTo(cx + 150 * s, cy - 60 * s); x.quadraticCurveTo(cx, cy - 120 * s, cx - 150 * s, cy - 60 * s); }
    else if (p.style === "side") { x.ellipse(cx, cy - 105 * s, 158 * s, 100 * s, -0.15, Math.PI, 0); x.lineTo(cx + 150 * s, cy - 50 * s); x.quadraticCurveTo(cx + 40 * s, cy - 150 * s, cx - 140 * s, cy - 40 * s); }
    else if (p.style === "curly") { x.ellipse(cx, cy - 105 * s, 168 * s, 110 * s, 0, Math.PI, 0); x.lineTo(cx + 160 * s, cy - 70 * s); x.quadraticCurveTo(cx, cy - 115 * s, cx - 160 * s, cy - 70 * s); }
    else { x.ellipse(cx, cy - 95 * s, 158 * s, 112 * s, 0, Math.PI, 0); x.lineTo(cx + 152 * s, cy - 40 * s); x.quadraticCurveTo(cx + 20 * s, cy - 140 * s, cx - 30 * s, cy - 120 * s); x.quadraticCurveTo(cx - 120 * s, cy - 90 * s, cx - 152 * s, cy - 20 * s); }
    x.closePath(); x.fill();
    // brows, eyes, nose, mouth
    x.strokeStyle = p.hair; x.lineCap = "round"; x.lineWidth = 13 * s;
    for (const k of [-1, 1]) { x.beginPath(); x.moveTo(cx + k * 30 * s, cy - 42 * s); x.quadraticCurveTo(cx + k * 62 * s, cy - 58 * s, cx + k * 94 * s, cy - 44 * s); x.stroke(); }
    for (const k of [-1, 1]) { ell(x, cx + k * 62 * s, cy - 4 * s, 15 * s, 18 * s, "#1A1410"); ell(x, cx + k * 62 * s - 5 * s, cy - 10 * s, 5 * s, 5 * s, "rgba(255,255,255,.85)"); }
    x.strokeStyle = shade(p.skin, -0.3); x.lineWidth = 7 * s; x.beginPath(); x.moveTo(cx - 4 * s, cy + 10 * s); x.quadraticCurveTo(cx + 18 * s, cy + 52 * s, cx - 10 * s, cy + 62 * s); x.stroke();
    x.fillStyle = shade(p.skin, -0.45); x.beginPath(); x.moveTo(cx - 52 * s, cy + 96 * s); x.quadraticCurveTo(cx, cy + 142 * s, cx + 52 * s, cy + 96 * s); x.quadraticCurveTo(cx, cy + 112 * s, cx - 52 * s, cy + 96 * s); x.fill();
    if (p.glasses) { x.strokeStyle = "#141414"; x.lineWidth = 8 * s; for (const k of [-1, 1]) { x.beginPath(); x.roundRect(cx + k * 62 * s - 46 * s, cy - 36 * s, 92 * s, 66 * s, 20 * s); x.stroke(); } x.beginPath(); x.moveTo(cx - 16 * s, cy - 8 * s); x.lineTo(cx + 16 * s, cy - 8 * s); x.stroke(); }
    // the room's light: its color, then how bright the camera saw it
    x.globalCompositeOperation = "multiply"; x.fillStyle = p.cast; x.fillRect(0, 0, W, H);
    if (p.light < 1) { const v = Math.round(255 * p.light); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(0, 0, W, H); }
    x.globalCompositeOperation = p.light > 1 ? "screen" : "source-over";
    if (p.light > 1) { const v = Math.round(255 * (p.light - 1)); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(0, 0, W, H); }
    x.globalCompositeOperation = "source-over";
  }
  return { PEOPLE, draw };
}
