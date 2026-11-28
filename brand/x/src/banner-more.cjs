// Builds three more 1500x500 X banner pages: blueprint, checks, kit. Usage: node banner-more.cjs <public dir> <out dir>
const fs = require("fs");
const [pub, out] = process.argv.slice(2);
const iconLines = (stroke) => fs.readFileSync(`${pub}/lumeo-icon.svg`, "utf8").match(/<g stroke[\s\S]*?<\/g>/)[0].replace('stroke="url(#g)"', `stroke="${stroke}"`);
const icon = (stroke, x, y, s) => `<svg x="${x}" y="${y}" width="${s}" height="${s}" viewBox="0 0 1024 1024">${iconLines(stroke)}</svg>`;
const wordmark = fs.readFileSync(`${pub}/lumeo-logo-on-dark.svg`, "utf8").replace(/<rect[^>]*\/>/, "").replace(/width="901" height="320"/, 'width="100%" height="100%"');
const SUN = '<linearGradient id="sun" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFB627"/><stop offset=".34" stop-color="#FF6B35"/><stop offset=".68" stop-color="#E0348C"/><stop offset="1" stop-color="#7B3FE4"/></linearGradient>';
const SUNU = '<linearGradient id="sunu" gradientUnits="userSpaceOnUse" x1="103.5" y1="0" x2="920.5" y2="0"><stop offset="0" stop-color="#FFB627"/><stop offset=".34" stop-color="#FF6B35"/><stop offset=".68" stop-color="#E0348C"/><stop offset="1" stop-color="#7B3FE4"/></linearGradient>';
const INK = "radial-gradient(42% 70% at 88% 18%, rgba(255,107,53,0.20), transparent 70%), radial-gradient(40% 70% at 62% 105%, rgba(123,63,228,0.22), transparent 70%), #0B0A0A";
const page = (bg, body) => `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,800&family=Instrument+Sans:wght@500&family=JetBrains+Mono:wght@400;500&display=block" rel="stylesheet">
<style>
html,body{margin:0;width:1500px;height:500px;overflow:hidden}
body{position:relative;background:${bg};color:#F4F1EA}
.label{font:500 17px/1 'JetBrains Mono',monospace;letter-spacing:.14em;text-transform:uppercase;color:#A29D95}
h1{margin:26px 0 0;font:800 88px/0.94 'Bricolage Grotesque',sans-serif;letter-spacing:-0.045em}
.sun{background:linear-gradient(90deg,#FFB627,#FF6B35 34%,#E0348C 68%,#7B3FE4);-webkit-background-clip:text;background-clip:text;color:transparent}
.mono{font-family:'JetBrains Mono',monospace}
.dots{position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1.4px);background-size:22px 22px}
</style></head><body>${body}</body></html>`;
const tick = (x, y, r = 11) => `<g transform="translate(${x},${y})"><circle r="${r}" fill="#3DDC97"/><path d="M${-r * 0.42} ${r * 0.04} L${-r * 0.12} ${r * 0.34} L${r * 0.45} ${-r * 0.3}" fill="none" stroke="#0B0A0A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g>`;

// E. Blueprint: the banner drawn as a Lumeo output. Rulers, crop marks, and the X banner safe area (left 30% stays free for the avatar).
function blueprint() {
  const W = 1500, H = 500, sx = W * 0.3, sy = H * 0.1, sw = W * (1 - 0.3 - 0.06), sh = H * (1 - 0.1 - 0.12);
  const ticks = [];
  for (let x = 0; x <= W; x += 25) ticks.push(`<line x1="${x}" y1="0" x2="${x}" y2="${x % 250 ? 7 : 16}" />`);
  for (let y = 0; y <= H; y += 25) ticks.push(`<line x1="${W}" y1="${y}" x2="${W - (y % 250 ? 7 : 16)}" y2="${y}" />`);
  const crop = (x, y, dx, dy) => `<path d="M${x + dx * 26} ${y} H${x} V${y + dy * 26}" />`;
  return page(INK, `<div class="dots" style="opacity:.6"></div>
  <svg style="position:absolute;inset:0" width="${W}" height="${H}"><defs>${SUN}</defs>
    <g stroke="rgba(255,255,255,.22)" stroke-width="1">${ticks.join("")}</g>
    <text x="1004" y="34" class="mono" font-size="12" fill="#6F6A63" letter-spacing=".1em">1500</text>
    <text x="1452" y="262" class="mono" font-size="12" fill="#6F6A63" letter-spacing=".1em" transform="rotate(90 1452 262)">500</text>
    <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" fill="none" stroke="rgba(255,255,255,.28)" stroke-dasharray="5 6"/>
    <text x="${sx}" y="${sy - 10}" class="mono" font-size="12" fill="#A29D95" letter-spacing=".12em">SAFE AREA</text>
    <g stroke="#F4F1EA" stroke-width="1.5" fill="none">${crop(sx + 40, sy + 40, 1, 1)}${crop(sx + sw - 40, sy + 40, -1, 1)}${crop(sx + 40, sy + sh - 40, 1, -1)}${crop(sx + sw - 40, sy + sh - 40, -1, -1)}</g>
  </svg>
  <div style="position:absolute;left:${sx + (sw - 560) / 2}px;top:132px;width:560px;height:199px">${wordmark}</div>
  <div class="mono" style="position:absolute;left:${sx}px;width:${sw}px;top:336px;text-align:center;font-size:15px;letter-spacing:.16em;color:#A29D95">ON-BRAND VISUALS, RENDERED ON SHARED GPUS</div>
  <div class="mono" style="position:absolute;right:${W - sx - sw}px;top:${sy + sh + 14}px;font-size:12.5px;letter-spacing:.08em;color:#3DDC97">✓ x-banner · 1500×500 · 6/6 checks</div>`);
}

// F. Checks: the six brand checks every visual must pass.
function checks() {
  const list = [
    ["Logo integrity", "kit file, own ratio"],
    ["Clear space", "kept around the logo"],
    ["Color accuracy", "exact kit values"],
    ["Text contrast", "kit minimum met"],
    ["Safe area", "headline and logo inside"],
    ["Text limits", "fits the format"],
  ];
  const CW = 300, CH = 72, GX = 18, GY = 16;
  const cards = list.map(([n, d], i) => {
    const x = (i % 2) * (CW + GX), y = Math.floor(i / 2) * (CH + GY);
    return `<g transform="translate(${x},${y})">
      <rect width="${CW}" height="${CH}" rx="14" fill="#141211" stroke="rgba(255,255,255,.09)"/>
      ${tick(32, CH / 2)}
      <text x="58" y="31" font-family="Instrument Sans" font-weight="500" font-size="19" fill="#F4F1EA">${n}</text>
      <text x="58" y="52" class="mono" font-size="12.5" fill="#A29D95">${d}</text>
    </g>`;
  }).join("");
  return page(INK, `<div class="dots" style="-webkit-mask-image:linear-gradient(90deg,transparent 40%,#000 72%)"></div>
  <div style="position:absolute;left:96px;top:100px"><div class="label">Before any visual ships</div><h1>One brand.<br><span class="sun">Six checks.</span></h1></div>
  <svg style="position:absolute;left:786px;top:108px" width="620" height="290" viewBox="0 -30 620 290" overflow="visible">
    <text x="0" y="-14" class="mono" font-size="13" fill="#6F6A63" letter-spacing=".16em">BRAND CHECKS · 6/6 PASS</text>${cards}</svg>`);
}

// G. Kit: a brand kit card (logo, colors, type) feeding an on-brand output.
function kit() {
  const sw = [["#FFB627", "Amber"], ["#FF6B35", "Ember"], ["#E0348C", "Rose"], ["#7B3FE4", "Violet"], ["#0B0A0A", "Ink"], ["#F4F1EA", "Cream"]];
  const swatches = sw.map(([c, n], i) => `<g transform="translate(${i * 58},0)"><rect width="46" height="46" rx="10" fill="${c}" stroke="rgba(255,255,255,.14)"/><text x="23" y="66" text-anchor="middle" class="mono" font-size="11" fill="#A29D95">${c.slice(1)}</text></g>`).join("");
  return page(INK, `<div class="dots" style="-webkit-mask-image:linear-gradient(90deg,transparent 40%,#000 72%)"></div>
  <div style="position:absolute;left:96px;top:100px"><div class="label">Brand kit</div><h1>Set it once.<br><span class="sun">Every visual.</span></h1></div>
  <svg style="position:absolute;left:700px;top:96px" width="720" height="320" viewBox="0 0 720 320" overflow="visible"><defs>${SUN}${SUNU}</defs>
    <g>
      <rect width="380" height="300" rx="20" fill="#141211" stroke="rgba(255,255,255,.1)"/>
      <text x="26" y="38" class="mono" font-size="12" fill="#6F6A63" letter-spacing=".16em">LUMEO.KIT</text>
      <rect x="26" y="58" width="72" height="72" rx="16" fill="#0B0A0A" stroke="rgba(255,255,255,.1)"/>${icon("url(#sunu)", 36, 68, 52)}
      <text x="118" y="88" font-family="Bricolage Grotesque" font-weight="800" font-size="40" fill="#F4F1EA" letter-spacing="-1.5">Aa</text>
      <text x="184" y="80" class="mono" font-size="11.5" fill="#A29D95">Bricolage Grotesque</text>
      <text x="184" y="98" class="mono" font-size="11.5" fill="#A29D95">Instrument Sans</text>
      <text x="118" y="122" class="mono" font-size="11.5" fill="#6F6A63">clear space · contrast · tone</text>
      <g transform="translate(26,170)">${swatches}</g>
    </g>
    <g transform="translate(396,150)" stroke="rgba(255,255,255,.35)" stroke-width="1.5" fill="none" stroke-linecap="round"><path d="M0 0 H44"/><path d="M36 -7 L44 0 L36 7"/></g>
    <g transform="translate(456,60)">
      <text x="0" y="-12" class="mono" font-size="12" fill="#A29D95" letter-spacing=".04em">X banner · 3:1</text>
      <clipPath id="ob"><rect width="252" height="84" rx="10"/></clipPath>
      <g clip-path="url(#ob)"><rect width="252" height="84" fill="url(#sun)"/></g>
      ${icon("#F4F1EA", 84, 16, 52)}
      <text x="0" y="132" class="mono" font-size="12" fill="#A29D95" letter-spacing=".04em">Post 16:9 · Square 1:1</text>
      <rect y="144" width="146" height="82" rx="10" fill="#0B0A0A" stroke="rgba(255,255,255,.14)"/>${icon("url(#sunu)", 52, 164, 42)}
      <rect x="160" y="144" width="82" height="82" rx="10" fill="url(#sun)"/>${icon("#F4F1EA", 180, 164, 42)}
      ${tick(244, 2, 10)}
    </g>
  </svg>`);
}

for (const [n, f] of Object.entries({ blueprint, checks, kit })) fs.writeFileSync(`${out}/lumeo-banner-${n}.html`, f());
console.log("ok");
