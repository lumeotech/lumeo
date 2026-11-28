// Builds three more 1500x500 X banner pages: split, horizon, prompt. Usage: node banner-third.cjs <public dir> <out dir>
const fs = require("fs");
const [pub, out] = process.argv.slice(2);
const iconLines = (stroke, width) => {
  let g = fs.readFileSync(`${pub}/lumeo-icon.svg`, "utf8").match(/<g stroke[\s\S]*?<\/g>/)[0].replace('stroke="url(#g)"', `stroke="${stroke}"`);
  return width ? g.replace(/stroke-width="[^"]*"/, `stroke-width="${width}"`) : g;
};
const icon = (stroke, x, y, s, width) => `<svg x="${x}" y="${y}" width="${s}" height="${s}" viewBox="0 0 1024 1024" overflow="visible">${iconLines(stroke, width)}</svg>`;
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
const tick = (x, y, r = 9) => `<g transform="translate(${x},${y})"><circle r="${r}" fill="#3DDC97"/><path d="M${-r * 0.42} ${r * 0.04} L${-r * 0.12} ${r * 0.34} L${r * 0.45} ${-r * 0.3}" fill="none" stroke="#0B0A0A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>`;

// H. Split: one frame, a comparison slider. Left half is the layout plan, right half the rendered visual.
function split() {
  const W = 600, H = 300, S = W / 2;
  const plan = `
    <rect width="${W}" height="${H}" fill="#100E0D"/>
    <rect x="${W * 0.06}" y="${H * 0.08}" width="${W * 0.88}" height="${H * 0.84}" fill="none" stroke="rgba(255,255,255,.3)" stroke-dasharray="4 5"/>
    <g fill="none" stroke="#A29D95" stroke-width="1.2">
      <rect x="54" y="48" width="64" height="64" rx="12"/><path d="M54 48 L118 112 M118 48 L54 112" stroke-opacity=".45"/>
      <rect x="54" y="144" width="214" height="34" rx="8"/><rect x="54" y="190" width="160" height="34" rx="8"/>
      <rect x="54" y="244" width="120" height="22" rx="11"/>
      <circle cx="470" cy="150" r="96"/><path d="M374 150 H566 M470 54 V246" stroke-opacity=".45"/>
    </g>`;
  const render = `
    <rect width="${W}" height="${H}" fill="url(#sun)"/>
    <rect x="54" y="48" width="64" height="64" rx="12" fill="#0B0A0A"/>${icon("url(#sunu)", 62, 56, 48)}
    <rect x="54" y="144" width="214" height="34" rx="8" fill="#F4F1EA"/><rect x="54" y="190" width="160" height="34" rx="8" fill="#F4F1EA" opacity=".9"/>
    <rect x="54" y="244" width="120" height="22" rx="11" fill="#0B0A0A" opacity=".85"/>
    ${icon("#F4F1EA", 374, 54, 192)}`;
  return page(INK, `<div class="dots" style="-webkit-mask-image:linear-gradient(90deg,transparent 40%,#000 72%)"></div>
  <div style="position:absolute;left:96px;top:100px"><div class="label">Layout first, then pixels</div><h1>Plan it.<br><span class="sun">Render it.</span></h1></div>
  <svg style="position:absolute;left:760px;top:110px" width="${W}" height="${H + 40}" viewBox="0 -34 ${W} ${H + 40}" overflow="visible"><defs>${SUN}${SUNU}
    <clipPath id="fr"><rect width="${W}" height="${H}" rx="18"/></clipPath><clipPath id="l"><rect width="${S}" height="${H}"/></clipPath><clipPath id="r"><rect x="${S}" width="${S}" height="${H}"/></clipPath></defs>
    <text x="0" y="-14" class="mono" font-size="13" fill="#A29D95" letter-spacing=".16em">PLAN</text>
    <text x="${W}" y="-14" text-anchor="end" class="mono" font-size="13" fill="#F4F1EA" letter-spacing=".16em">RENDER</text>
    <g clip-path="url(#fr)"><g clip-path="url(#l)">${plan}</g><g clip-path="url(#r)">${render}</g></g>
    <rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="18" fill="none" stroke="rgba(255,255,255,.12)"/>
    <line x1="${S}" y1="-6" x2="${S}" y2="${H + 6}" stroke="#F4F1EA" stroke-width="2"/>
    <g transform="translate(${S},${H / 2})"><circle r="20" fill="#F4F1EA"/><path d="M-6 -6 L-11 0 L-6 6 M6 -6 L11 0 L6 6" fill="none" stroke="#0B0A0A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g>
  </svg>`);
}

// I. Horizon: the mark rises like a sun over a thin line, with a calm reflection. Wordmark and tagline top left.
function horizon() {
  const cx = 1060, Y = 318, R = 190;
  const reflect = [0, 1, 2, 3, 4, 5].map((i) => {
    const y = Y + 20 + i * 24, w = 300 - i * 42;
    return `<rect x="${cx - w / 2}" y="${y}" width="${w}" height="${5 - i * 0.6}" rx="3" fill="url(#hz)" opacity="${0.55 - i * 0.08}"/>`;
  }).join("");
  return page("#0B0A0A", `
  <div style="position:absolute;inset:0;background:radial-gradient(34% 62% at ${cx / 15}% ${Y / 5}%, rgba(255,107,53,.30), transparent 70%)"></div>
  <svg style="position:absolute;inset:0" width="1500" height="500"><defs>${SUNU}
    <linearGradient id="hz" x1="0" x2="1"><stop offset="0" stop-color="#FFB627"/><stop offset=".34" stop-color="#FF6B35"/><stop offset=".68" stop-color="#E0348C"/><stop offset="1" stop-color="#7B3FE4"/></linearGradient>
    <linearGradient id="line" x1="0" x2="1"><stop offset="0" stop-color="#FF6B35" stop-opacity="0"/><stop offset=".35" stop-color="#FF6B35" stop-opacity=".9"/><stop offset=".65" stop-color="#E0348C" stop-opacity=".9"/><stop offset="1" stop-color="#7B3FE4" stop-opacity="0"/></linearGradient>
    <clipPath id="above"><rect width="1500" height="${Y}"/></clipPath></defs>
    <g clip-path="url(#above)">${icon("url(#sunu)", cx - R, Y - R * 0.62, R * 2)}</g>
    <rect x="460" y="${Y - 1}" width="1040" height="2" fill="url(#line)"/>
    ${reflect}
  </svg>
  <div style="position:absolute;left:92px;top:104px;width:250px;height:89px">${wordmark}</div>
  <div class="mono" style="position:absolute;left:134px;top:198px;font-size:14px;letter-spacing:.14em;color:#A29D95">ON-BRAND VISUALS, RENDERED ON IDLE GPUS</div>`);
}

// J. Prompt: one line in, the job's progress out.
function prompt() {
  const rows = [
    { t: "brand kit loaded", done: true },
    { t: "layout planned · x-banner 3:1", done: true },
    { t: "rendering on an idle GPU · step 16/25", done: false },
  ];
  const list = rows.map((r, i) => `<g transform="translate(28,${150 + i * 34})">
      ${r.done ? tick(9, -5) : `<circle cx="9" cy="-5" r="8" fill="none" stroke="rgba(255,255,255,.2)" stroke-width="2"/><path d="M9 -13 A8 8 0 0 1 17 -5" fill="none" stroke="#FF6B35" stroke-width="2" stroke-linecap="round"/>`}
      <text x="30" y="0" class="mono" font-size="14" fill="${r.done ? "#A29D95" : "#F4F1EA"}">${r.t}</text></g>`).join("");
  return page(INK, `<div class="dots" style="-webkit-mask-image:linear-gradient(90deg,transparent 40%,#000 72%)"></div>
  <div style="position:absolute;left:96px;top:100px"><div class="label">Prompt to post</div><h1>Type a line.<br><span class="sun">Get the post.</span></h1></div>
  <svg style="position:absolute;left:770px;top:110px" width="620" height="280" viewBox="0 0 620 280" overflow="visible"><defs>${SUN}
    <linearGradient id="bar" x1="0" x2="1"><stop offset="0" stop-color="#FFB627"/><stop offset="1" stop-color="#E0348C"/></linearGradient></defs>
    <rect width="620" height="276" rx="20" fill="#141211" stroke="rgba(255,255,255,.1)"/>
    <text x="28" y="40" class="mono" font-size="12" fill="#6F6A63" letter-spacing=".16em">PROMPT</text>
    <text x="28" y="80" font-family="Instrument Sans" font-weight="500" font-size="23" fill="#F4F1EA"><tspan fill="#FF6B35">›</tspan> X banner for $LUMEO, bold, sunset tones</text>
    <rect x="481" y="62" width="2.5" height="24" fill="#F4F1EA"/>
    <line x1="0" y1="110" x2="620" y2="110" stroke="rgba(255,255,255,.08)"/>
    ${list}
    <rect x="58" y="236" width="440" height="6" rx="3" fill="rgba(255,255,255,.08)"/><rect x="58" y="236" width="${440 * 16 / 25}" height="6" rx="3" fill="url(#bar)"/>
    <text x="514" y="243" class="mono" font-size="12" fill="#A29D95">64%</text>
  </svg>`);
}

for (const [n, f] of Object.entries({ split, horizon, prompt })) fs.writeFileSync(`${out}/lumeo-banner-${n}.html`, f());
console.log("ok");
