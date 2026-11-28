// Builds three more 1500x500 X banner pages: formats, pipeline, sunset. Usage: node banner-variants.cjs <public dir> <out dir>
const fs = require("fs");
const [pub, out] = process.argv.slice(2);
const iconLines = (stroke) => fs.readFileSync(`${pub}/lumeo-icon.svg`, "utf8").match(/<g stroke[\s\S]*?<\/g>/)[0].replace('stroke="url(#g)"', `stroke="${stroke}"`);
const icon = (stroke, x, y, s, op = 1) => `<svg x="${x}" y="${y}" width="${s}" height="${s}" viewBox="0 0 1024 1024" opacity="${op}">${iconLines(stroke)}</svg>`;
const wordmark = fs.readFileSync(`${pub}/lumeo-logo-on-dark.svg`, "utf8").replace(/<rect[^>]*\/>/, "").replace(/width="901" height="320"/, 'width="100%" height="100%"');
const SUN = '<linearGradient id="sun" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFB627"/><stop offset=".34" stop-color="#FF6B35"/><stop offset=".68" stop-color="#E0348C"/><stop offset="1" stop-color="#7B3FE4"/></linearGradient>';
const page = (bg, body, extraCss = "") => `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,800&family=JetBrains+Mono:wght@400;500&display=block" rel="stylesheet">
<style>
html,body{margin:0;width:1500px;height:500px;overflow:hidden}
body{position:relative;background:${bg};color:#F4F1EA}
.label{font:500 17px/1 'JetBrains Mono',monospace;letter-spacing:.14em;text-transform:uppercase;color:#A29D95}
h1{margin:26px 0 0;font:800 92px/0.94 'Bricolage Grotesque',sans-serif;letter-spacing:-0.045em}
.sun{background:linear-gradient(90deg,#FFB627,#FF6B35 34%,#E0348C 68%,#7B3FE4);-webkit-background-clip:text;background-clip:text;color:transparent}
.mono{font-family:'JetBrains Mono',monospace}
.dots{position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1.4px);background-size:22px 22px}
${extraCss}
</style></head><body>${body}</body></html>`;
const INK = "radial-gradient(42% 70% at 88% 18%, rgba(255,107,53,0.20), transparent 70%), radial-gradient(40% 70% at 62% 105%, rgba(123,63,228,0.22), transparent 70%), #0B0A0A";
const check = (x, y, w, text) => `<g transform="translate(${x},${y})"><rect width="${w}" height="28" rx="14" fill="#3DDC97" fill-opacity=".14"/><text x="${w / 2}" y="18.5" text-anchor="middle" class="mono" font-size="13" fill="#3DDC97">${text}</text></g>`;

// A. Formats: one kit, five frames at their real ratios, safe-area guides, one frame selected.
function formats() {
  const frames = [
    { name: "X banner", size: "3:1", x: 0, y: 0, w: 300, h: 100, safe: [0.1, 0.06, 0.12, 0.3] },
    { name: "DEX header", size: "3:1", x: 0, y: 132, w: 300, h: 100, safe: [0.12, 0.08, 0.12, 0.08] },
    { name: "Post image", size: "16:9", x: 330, y: 0, w: 410, h: 231, safe: [0.08, 0.06, 0.08, 0.06], sel: true },
    { name: "Square", size: "1:1", x: 772, y: 0, w: 100, h: 100, safe: [0.08, 0.08, 0.08, 0.08] },
    { name: "Token logo", size: "1:1", x: 772, y: 132, w: 100, h: 100, safe: [0.16, 0.16, 0.16, 0.16], logo: true },
  ];
  const f = frames.map((fr, i) => {
    const { x, y, w, h } = fr, [t, r, b, l] = fr.safe;
    const s = Math.min(w, h) * (fr.logo ? 0.62 : 0.52);
    const ix = fr.logo || w === h ? x + (w - s) / 2 : x + w * l + 6, iy = y + (h - s) / 2;
    const handles = [[x - 7, y - 7], [x + w + 7, y - 7], [x - 7, y + h + 7], [x + w + 7, y + h + 7]]
      .map(([cx, cy]) => `<rect x="${cx - 5}" y="${cy - 5}" width="10" height="10" rx="2" fill="#0B0A0A" stroke="#F4F1EA" stroke-width="1.5"/>`).join("");
    return `<g>
      <clipPath id="f${i}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/></clipPath>
      <g clip-path="url(#f${i})"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#sun)"/></g>
      ${icon("#F4F1EA", ix, iy, s)}
      ${!fr.sel ? "" : `<rect x="${x + w * l}" y="${y + h * t}" width="${w * (1 - l - r)}" height="${h * (1 - t - b)}" fill="none" stroke="rgba(255,255,255,.6)" stroke-dasharray="4 4"/>`}
      ${fr.sel ? `<rect x="${x - 7}" y="${y - 7}" width="${w + 14}" height="${h + 14}" rx="15" fill="none" stroke="#F4F1EA" stroke-width="1.5"/>${handles}` : ""}
      <text x="${x}" y="${y - (fr.sel ? 20 : 11)}" class="mono" font-size="14.5" fill="${fr.sel ? "#F4F1EA" : "#A29D95"}" letter-spacing=".04em">${fr.name} · ${fr.size}</text>
    </g>`;
  }).join("");
  return page(INK, `<div class="dots" style="-webkit-mask-image:linear-gradient(90deg,transparent 40%,#000 72%)"></div>
  <div style="position:absolute;left:96px;top:100px"><div class="label">Set your brand once</div><h1 style="font-size:78px">One brand.<br><span class="sun">Every format.</span></h1></div>
  <svg style="position:absolute;left:640px;top:150px" width="760" height="260" viewBox="0 0 760 260" overflow="visible"><defs>${SUN}</defs>
    <g transform="scale(.86)">${f}${check(330, 256, 180, "✓ fits safe area")}</g></svg>`);
}

// B. Pipeline: wordmark, then the five-stage job with a packet on the line and 6/6 checks.
function pipeline() {
  const stages = ["Parse", "Plan", "Render", "Verify", "Compose"], X0 = 30, STEP = 172, Y = 96;
  const nodes = stages.map((s, i) => {
    const x = X0 + i * STEP, hot = s === "Render", done = i < 2;
    return `<g transform="translate(${x},${Y})">
      ${hot ? `<circle r="52" fill="url(#halo)"/>` : ""}
      <circle r="${hot ? 27 : 20}" fill="${hot ? "url(#sun)" : "#141211"}" stroke="${hot ? "none" : done ? "rgba(255,255,255,.4)" : "rgba(255,255,255,.14)"}" stroke-width="1.5"/>
      ${hot ? icon("#F4F1EA", -16, -16, 32) : done ? `<path d="M-6 0.5 L-2 4.5 L6.5 -4" fill="none" stroke="#F4F1EA" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` : `<circle r="4" fill="rgba(255,255,255,.3)"/>`}
      <text y="${hot ? 62 : 54}" text-anchor="middle" class="mono" font-size="15" fill="${hot ? "#F4F1EA" : "#A29D95"}" letter-spacing=".06em">${s}</text>
      ${hot ? `<text y="84" text-anchor="middle" class="mono" font-size="12" fill="#FF8A5C">idle GPU · step 16/25</text>` : ""}
    </g>`;
  }).join("");
  const xr = X0 + 2 * STEP;
  return page(INK, `<div class="dots" style="-webkit-mask-image:radial-gradient(55% 90% at 66% 50%,#000,transparent)"></div>
  <div style="position:absolute;left:84px;top:118px;width:330px;height:117px">${wordmark}</div>
  <div class="mono" style="position:absolute;left:142px;top:238px;font-size:15px;letter-spacing:.12em;text-transform:uppercase;color:#A29D95">On-brand visuals, rendered on idle GPUs</div>
  <svg style="position:absolute;left:640px;top:132px" width="760" height="240" viewBox="0 0 860 240" overflow="visible"><defs>${SUN}
    <radialGradient id="halo"><stop offset="0" stop-color="#FF6B35" stop-opacity=".45"/><stop offset="1" stop-color="#FF6B35" stop-opacity="0"/></radialGradient>
    <linearGradient id="done" x1="0" x2="1"><stop offset="0" stop-color="#FFB627"/><stop offset="1" stop-color="#FF6B35"/></linearGradient></defs>
    <text x="${X0 - 20}" y="4" class="mono" font-size="13" fill="#6F6A63" letter-spacing=".16em">ONE JOB · BRAND KIT → ON-BRAND VISUAL</text>
    <line x1="${X0}" y1="${Y}" x2="${X0 + 4 * STEP}" y2="${Y}" stroke="rgba(255,255,255,.16)" stroke-width="2" stroke-dasharray="2 8" stroke-linecap="round"/>
    <line x1="${X0}" y1="${Y}" x2="${xr}" y2="${Y}" stroke="url(#done)" stroke-width="2.5"/>
    <g transform="translate(${xr + 100},${Y - 32})"><rect x="-64" y="-14" width="128" height="28" rx="14" fill="#141211" stroke="rgba(255,255,255,.18)"/><text y="4.5" text-anchor="middle" class="mono" font-size="12.5" fill="#F4F1EA">job · 1500×500</text></g>
    ${nodes}
  </svg>`);
}

// C. Sunset: full gradient, grain that clears from left to right (denoise), big white mark cropped right.
function sunset() {
  return page("linear-gradient(120deg,#FFB627 0%,#FF6B35 30%,#E0348C 66%,#7B3FE4 100%)", `
  <svg style="position:absolute;inset:0" width="1500" height="500"><defs>
    <filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.05" numOctaves="2" seed="3"/><feColorMatrix values="1.6 0 0 0 -0.3  0 1.6 0 0 -0.3  0 0 1.6 0 -0.3  0 0 0 0 1"/></filter>
    <linearGradient id="fade" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".5" stop-color="#fff" stop-opacity=".07"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <mask id="m"><rect width="1500" height="500" fill="url(#fade)"/></mask></defs>
    <pattern id="np" width="180" height="180" patternUnits="userSpaceOnUse"><rect width="180" height="180" filter="url(#n)"/></pattern>
    <rect width="1500" height="500" fill="url(#np)" mask="url(#m)"/>
    ${icon("#F4F1EA", 1000, -70, 640, 0.95)}
  </svg>
  <div style="position:absolute;left:96px;top:100px"><div class="label" style="color:rgba(255,255,255,.88)">On-brand visuals, rendered on idle GPUs</div><h1 style="color:#fff">One brand.<br>Every visual.</h1></div>`,
  "h1{text-shadow:0 2px 30px rgba(80,20,60,.18)}");
}

for (const [n, f] of Object.entries({ formats, pipeline, sunset })) fs.writeFileSync(`${out}/lumeo-banner-${n}.html`, f());
console.log("ok");
