// Builds the "browser" X banner (1500x500): two-line headline, short subline, big sunset mark cropped at the right edge.
// Usage: node banner-browser.cjs <public dir> <out dir>
const fs = require("fs");
const [pub, out] = process.argv.slice(2);
const lines = fs.readFileSync(`${pub}/lumeo-icon.svg`, "utf8").match(/<g stroke[\s\S]*?<\/g>/)[0];
const html = `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700&family=Instrument+Sans:wght@500&display=block" rel="stylesheet">
<style>
html,body{margin:0;width:1500px;height:500px;overflow:hidden}
body{position:relative;background:#0B0A0A;color:#F4F1EA}
.copy{position:absolute;left:392px;top:168px}
h1{margin:0;font:700 77px/1.02 'Bricolage Grotesque',sans-serif;letter-spacing:-0.025em}
h1 span{background:linear-gradient(90deg,#FFB627,#FF6B35 34%,#E0348C 68%,#7B3FE4);-webkit-background-clip:text;background-clip:text;color:transparent}
p{margin:34px 0 0;font:500 27px/1 'Instrument Sans',sans-serif;color:#A29D95}
.mark{position:absolute;left:1125px;top:-75px;width:650px;height:650px}
</style></head><body>
<svg class="mark" viewBox="0 0 1024 1024"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="103.5" y1="0" x2="920.5" y2="0"><stop offset="0" stop-color="#FFB627"/><stop offset="0.34" stop-color="#FF6B35"/><stop offset="0.68" stop-color="#E0348C"/><stop offset="1" stop-color="#7B3FE4"/></linearGradient></defs>${lines}</svg>
<div class="copy"><h1>Brand in the browser.<br><span>Pixels on shared GPUs.</span></h1><p>One brand. Every visual.</p></div>
</body></html>`;
fs.writeFileSync(`${out}/lumeo-banner-browser.html`, html);
console.log("ok");
