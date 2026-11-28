// Builds the 1500x500 X banner page: headline left, a five-step denoise strip right (idle GPU render -> verified).
const fs = require("fs");
const [iconPath, out] = process.argv.slice(2);
const lines = fs.readFileSync(iconPath, "utf8").match(/<g stroke[\s\S]*?<\/g>/)[0].replace('stroke="url(#g)"', 'stroke="#F4F1EA"');
const T = 112, GAP = 22;
const steps = [
  { noise: 1, icon: 0, cap: "step 01" },
  { noise: 0.72, icon: 0.2, cap: "step 08" },
  { noise: 0.42, icon: 0.5, cap: "step 16" },
  { noise: 0.14, icon: 0.85, cap: "step 25" },
  { noise: 0, icon: 1, cap: "verified", ok: true },
];
const tiles = steps.map((s, i) => `
  <g transform="translate(${i * (T + GAP)},0)">
    <clipPath id="c${i}"><rect width="${T}" height="${T}" rx="18"/></clipPath>
    <g clip-path="url(#c${i})">
      <rect width="${T}" height="${T}" fill="url(#sun)"/>
      <svg x="${T * 0.2}" y="${T * 0.2}" width="${T * 0.6}" height="${T * 0.6}" viewBox="0 0 1024 1024" opacity="${s.icon}">${lines}</svg>
      <rect width="${T}" height="${T}" filter="url(#n)" opacity="${s.noise}"/>
    </g>
    <rect x="0.5" y="0.5" width="${T - 1}" height="${T - 1}" rx="18" fill="none" stroke="rgba(255,255,255,${s.ok ? 0.5 : 0.1})"/>
    ${s.ok ? `<g transform="translate(${T - 14},-10)"><circle r="15" fill="#0B0A0A"/><circle r="12" fill="#3DDC97"/><path d="M-5 0.5 L-1.5 4 L5.5 -3.5" fill="none" stroke="#0B0A0A" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g>` : ""}
    <text x="${T / 2}" y="${T + 34}" text-anchor="middle" class="cap${s.ok ? " ok" : ""}">${s.cap}</text>
  </g>`).join("");
const stripW = 5 * T + 4 * GAP;
const html = `<!doctype html><html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,800&family=JetBrains+Mono:wght@400;500&display=block" rel="stylesheet">
<style>
html,body{margin:0;width:1500px;height:500px;overflow:hidden}
body{position:relative;background:
  radial-gradient(42% 70% at 88% 18%, rgba(255,107,53,0.20), transparent 70%),
  radial-gradient(40% 70% at 62% 105%, rgba(123,63,228,0.22), transparent 70%),
  #0B0A0A;color:#F4F1EA}
.dots{position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1.4px);background-size:22px 22px;
  -webkit-mask-image:linear-gradient(90deg, transparent 38%, #000 70%);mask-image:linear-gradient(90deg, transparent 38%, #000 70%)}
.copy{position:absolute;left:96px;top:100px}
.label{font:500 17px/1 'JetBrains Mono',monospace;letter-spacing:.14em;text-transform:uppercase;color:#A29D95}
h1{margin:26px 0 0;font:800 92px/0.94 'Bricolage Grotesque',sans-serif;letter-spacing:-0.045em}
h1 span{background:linear-gradient(90deg,#FFB627,#FF6B35 34%,#E0348C 68%,#7B3FE4);-webkit-background-clip:text;background-clip:text;color:transparent}
.strip{position:absolute;right:96px;top:132px}
.cap{font:400 15px 'JetBrains Mono',monospace;fill:#A29D95;letter-spacing:.04em}
.cap.ok{fill:#3DDC97;font-weight:500}
.head{font:500 13px 'JetBrains Mono',monospace;fill:#6F6A63;letter-spacing:.16em}
</style></head><body><div class="dots"></div>
<div class="copy"><div class="label">On-brand visuals, rendered on idle GPUs</div><h1>One brand.<br><span>Every visual.</span></h1></div>
<svg class="strip" width="${stripW + 16}" height="${T + 92}" viewBox="0 -44 ${stripW + 16} ${T + 92}" overflow="visible">
  <defs>
    <linearGradient id="sun" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFB627"/><stop offset=".34" stop-color="#FF6B35"/><stop offset=".68" stop-color="#E0348C"/><stop offset="1" stop-color="#7B3FE4"/></linearGradient>
    <filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="7"/><feColorMatrix values="1.6 0 0 0 -0.3  0 1.6 0 0 -0.3  0 0 1.6 0 -0.3  0 0 0 0 1"/></filter>
  </defs>
  <text x="0" y="-26" class="head">IDLE GPU · DENOISE → BRAND CHECK</text>
  <line x1="${T}" y1="${T / 2}" x2="${stripW - T}" y2="${T / 2}" stroke="rgba(255,255,255,0.08)"/>
  ${tiles}
</svg>
</body></html>`;
fs.writeFileSync(out, html);
console.log("ok", stripW);
