// Records the update 40 clips (your own rules as a seventh check) and the two stills of its video on the live site, the
// same way as record-update39.mjs (visible pointer, DevTools screencast resampled to 30 fps, 1920 x 1080), but over the
// DevTools protocol directly, so it needs nothing but Chrome and ffmpeg.
// Studio with the sample kit and the sentence "Weekend update: v2 sends exports to the moon": type the team's rules
// (banned words, the line every post carries), the post fails the seventh check and says why; change the banned word
// yourself, open the editor, Auto-fix adds the line and all seven checks pass.
// Usage: node record-update40.mjs <chrome exe> <ffmpeg exe> <out dir> <stills dir> [base url]
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const [exe, ffmpeg, out, stills, base = "https://lumeo.technology"] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(stills, { recursive: true });
const port = 9349;
const chrome = spawn(exe, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "lumeo-u40-"))}`, "--window-size=1600,900", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let ws;
for (let i = 0; i < 50 && !ws; i++) {
  try { const p = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page"); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch {}
  await wait(200);
}
if (ws.readyState !== WebSocket.OPEN) await new Promise((r) => ws.addEventListener("open", r));
let seq = 0;
const pending = new Map();
const listeners = new Set();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method) for (const f of listeners) f(m);
});
const send = (method, params = {}) => new Promise((r, j) => { const i = ++seq; pending.set(i, (m) => (m.error ? j(new Error(`${method}: ${m.error.message}`)) : r(m.result))); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (expr) => (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.value;

await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1600, height: 900, deviceScaleFactor: 1.2, mobile: false });
await send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
  const mount = () => {
    if (document.getElementById("__demo_cursor")) return;
    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none", transform: "translate(-100px,-100px)", filter: "drop-shadow(0 2px 4px rgba(0,0,0,.5))" });
    document.documentElement.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.transform = "translate(" + (e.clientX - 4) + "px," + (e.clientY - 2) + "px)"; }, true);
    addEventListener("mousedown", (e) => {
      const r = document.createElement("div");
      Object.assign(r.style, { position: "fixed", left: (e.clientX - 18) + "px", top: (e.clientY - 18) + "px", width: "36px", height: "36px", borderRadius: "50%", border: "2px solid rgba(255,138,92,.9)", zIndex: "2147483646", pointerEvents: "none", transition: "transform .45s ease-out, opacity .45s ease-out" });
      document.documentElement.appendChild(r);
      requestAnimationFrame(() => { r.style.transform = "scale(1.8)"; r.style.opacity = "0"; });
      setTimeout(() => r.remove(), 500);
    }, true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount); else mount();
  // The header's contract-address chip is left out of the picture (the CA goes on the end card); nothing else changes.
  const css = 'div:has(> span > [aria-label="Copy contract address"]),div:has(> span > [aria-label="Contract address not published yet"]){display:none !important} nextjs-portal{display:none !important}';
  const add = () => { const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); };
  if (document.head) add(); else addEventListener("DOMContentLoaded", add);
})();` });

let mx = 1500, my = 820;
async function glide(x, y, steps = 24) {
  const [x0, y0] = [mx, my];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    mx = x0 + (x - x0) * e; my = y0 + (y - y0) * e;
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: mx, y: my });
    await wait(16);
  }
}
/** Viewport rect of the first visible element matching `sel` whose text starts with `text` (any, when text is ""). */
async function find(sel, text = "", timeout = 30_000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const r = await js(`(() => { const all = [...document.querySelectorAll(${JSON.stringify(sel)})].filter((e) => e.textContent.trim().startsWith(${JSON.stringify(text)}) && e.getBoundingClientRect().width > 0);
      // Prefer one that is on top where it sits (the editor covers the page under it).
      const top = (e) => { const b = e.getBoundingClientRect(); const h = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!h && (e === h || e.contains(h)); };
      const e = all.find(top) ?? all[0];
      if (!e) return null; window.__el = e; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    if (r) return r;
    await wait(250);
  }
  throw new Error(`not found: ${sel} ${text}`);
}
/** Scroll the page so the found element sits at `at` (0..1 of the viewport height), then return its fresh rect. */
async function bring(sel, text = "", at = 0.5) {
  await find(sel, text);
  await js(`window.scrollBy({ top: window.__el.getBoundingClientRect().top + window.__el.getBoundingClientRect().height / 2 - innerHeight * ${at}, behavior: "smooth" })`);
  await wait(1100);
  return find(sel, text);
}
async function press(sel, text = "", { at = 0.5, dx = 0.5, pause = 300 } = {}) {
  const b = await bring(sel, text, at);
  await glide(b.x + b.w * dx, b.y + b.h / 2);
  await wait(150);
  for (const type of ["mousePressed", "mouseReleased"]) { await send("Input.dispatchMouseEvent", { type, x: mx, y: my, button: "left", clickCount: 1 }); await wait(60); }
  await wait(pause);
}
async function hover(sel, text = "", ms = 1400, at = 0.5) {
  const b = await bring(sel, text, at);
  await glide(b.x + Math.min(b.w / 2, 120), b.y + b.h / 2, 30);
  await wait(ms);
}
async function typeSlow(text) { for (const ch of text) { await send("Input.insertText", { text: ch }); await wait(70); } }
async function backspace(n) {
  for (let i = 0; i < n; i++) {
    for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8 });
    await wait(55);
  }
}

async function record(name, act) {
  const frames = [];
  const on = (m) => {
    if (m.method !== "Page.screencastFrame") return;
    frames.push({ t: m.params.metadata.timestamp, data: m.params.data });
    send("Page.screencastFrameAck", { sessionId: m.params.sessionId }).catch(() => null);
  };
  listeners.add(on);
  await send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  const t0 = Date.now() / 1000;
  await wait(400);
  try { await act(); } finally {
    await wait(700);
    await send("Page.stopScreencast");
    listeners.delete(on);
  }
  const t1 = Date.now() / 1000;
  const dir = path.join(out, `${name}-frames`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const count = Math.round((t1 - t0) * 30);
  let j = 0;
  for (let i = 0; i < count; i++) {
    const t = t0 + i / 30;
    while (j + 1 < frames.length && frames[j + 1].t <= t) j++;
    fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64"));
  }
  const mp4 = path.join(out, `${name}.mp4`);
  execFileSync(ffmpeg, ["-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "18", "-preset", "slow", "-movflags", "+faststart", mp4]);
  console.log("clip", mp4, `${(count / 30).toFixed(1)} s from ${frames.length} painted frames`);
}
let mark = Date.now();
const stamp = (what) => console.log(`  ${((Date.now() - mark) / 1000).toFixed(1)} s  ${what}`);
const still = async (file) => { const s = await send("Page.captureScreenshot", { format: "jpeg", quality: 92 }); fs.writeFileSync(path.join(stills, file), Buffer.from(s.data, "base64")); console.log("still", file); };

// The sample kit with no rules yet, the sentence already written, the 16:9 post.
await send("Page.navigate", { url: `${base}/studio` });
await wait(4000);
const store = {
  kits: [{ id: "kit_sample", name: "Lumeo sample", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"], useExtra: false, logo: { src: "/lumeo-icon.svg", aspect: 1, name: "lumeo-icon.svg" }, display: "display", body: "text" }],
  activeId: "kit_sample",
  doc: { text: "Weekend update: v2 sends exports to the moon", formatId: "post-16x9", style: "glow" },
};
await js(`localStorage.clear(); localStorage.setItem("lumeo.kits.v2", ${JSON.stringify(JSON.stringify(store))}); localStorage.setItem("lumeo.studio.welcome.v1", "done"); localStorage.setItem("lumeo.consent.v1", "no"); true`);
await send("Page.reload");
await wait(7000);
await glide(1500, 820, 4);

const OWN = "li";
await record("b40-rules", async () => {
  mark = Date.now();
  await wait(600);
  // The rules sit under the kit, with the layouts beside them.
  await bring("p", "Your rules", 0.32);
  stamp("rules in view");
  await wait(900);
  await press("#rule-banned", "", { at: 0.4, dx: 0.3 });
  await typeSlow("moon, guaranteed, 100x");
  stamp("banned typed");
  await wait(700);
  await press("#rule-line", "", { at: 0.4, dx: 0.3 });
  await typeSlow("Not financial advice");
  stamp("line typed");
  await wait(1600);
  // The post's checks: six of seven, and the reason.
  await bring('section[aria-label="Export"]', "", 0.25);
  stamp("checks in view");
  await hover(OWN, "Own rules", 2600, 0.42);
  await still("u40-open.jpg");
  // Change the banned word yourself.
  await press("#sentence", "", { at: 0.45, dx: 0.92 });
  await js(`window.__el.setSelectionRange(window.__el.value.length, window.__el.value.length)`); // caret after "moon"
  stamp("sentence clicked");
  await backspace(8);
  await typeSlow("every channel");
  stamp("word changed");
  await wait(1200);
  await hover(OWN, "Own rules", 2400, 0.42);
  stamp("only the line left");
});

await record("b40-fix", async () => {
  mark = Date.now();
  await press("button", "Open in editor", { pause: 2200 });
  stamp("editor open");
  // The editor's Design tab holds the brand checks.
  await press('[role="tab"]', "Design", { pause: 900 });
  await hover("li", "Own rules", 2200, 0.5);
  await press('button[aria-label="Auto-fix failing checks"]', "", { pause: 1600 });
  stamp("auto-fixed");
  await hover("li", "Own rules", 2200, 0.5);
  await glide(760, 470, 40);
  await wait(2200);
  stamp("end");
});
await still("u40-end.jpg");

ws.close();
chrome.kill();
process.exit(0);
