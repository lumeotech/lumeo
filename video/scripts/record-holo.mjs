// Records the takes of the holo card film (HoloFilm.tsx) on the live /holo: a real Chrome on the GPU draws the card.
// The page's clock is stepped by hand (two of its frames for each film frame at 30 fps), so no frame is lost however
// slow the capture is. The pointer is real mouse input through the DevTools protocol, drawn as an arrow because a
// headless screenshot has none. On the phone the tilt readings go to the page's own deviceorientation handler.
// Files go to ../public/holo/, the frames worth cutting on to ../src/holo-takes.json.
// Usage: node record-holo.mjs <chrome exe> [takes, comma-separated] [base]
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [exe, only = "", base = "https://lumeo.technology"] = process.argv.slice(2);
const root = fileURLToPath(new URL("../../", import.meta.url)), out = path.join(root, "video/public/holo"), notes = path.join(root, "video/src/holo-takes.json");
const ffmpeg = path.join(root, "video/node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe");
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const TAU = Math.PI * 2;

/** The phone's readings at film frame f: held up at 55 degrees, rocked side to side and towards you. HoloFilm leans the drawn phone by the same numbers. */
export const phoneAt = (f) => ({ beta: 55 + 13 * Math.sin((TAU * f) / 96 + 0.6), gamma: 17 * Math.sin((TAU * f) / 72) });

/** Ready-made kits open by id; the sample (own) kit goes through the maker's own "Open it full screen" link. */
const TAKES = {
  wide: { kit: null, headline: "Brand in the browser", layout: "Logo first", frames: 210 },
  maker: { kit: null, maker: true, frames: 186, w: 1280, h: 720, dpr: 1.5 },
  phone: { kit: "neon", layout: "badge", headline: "Join the Space tonight", frames: 150, w: 390, h: 844, dpr: 2.5 },
  signal: { kit: "signal", layout: "word", headline: "Mainnet is live", frames: 46, phase: 0.2 },
  midnight: { kit: "midnight", layout: "stack", headline: "Built in public", frames: 46, phase: 0.55 },
  forest: { kit: "forest", layout: "badge", headline: "Season two", frames: 46, phase: 0.85 },
};

async function open({ w = 1920, h = 1080, dpr = 1 }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "holo-")), port = 9400 + Math.floor(Math.random() * 500), mobile = w < 600;
  const p = spawn(exe, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, "--no-first-run", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--hide-scrollbars", "--mute-audio", `--window-size=${w},${h}`, "about:blank"], { stdio: "ignore" });
  let page; for (let i = 0; i < 80 && !page; i++) { await wait(200); try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"); } catch { /* not up yet */ } }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let n = 0; const calls = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data), c = calls.get(d.id); if (c) { calls.delete(d.id); d.error ? c[1](new Error(d.error.message)) : c[0](d.result); } };
  const send = (method, params = {}) => new Promise((a, b) => { calls.set(++n, [a, b]); ws.send(JSON.stringify({ id: n, method, params })); });
  const run = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile });
  if (mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  // Frames wait for clock.step(turns) once clock.hold is set. performance.now follows the same clock. The site's contract chip stays out of the picture.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
    const real = requestAnimationFrame.bind(window); let now = performance.now(), q = [], id = 0;
    const turn = () => { now += 1000 / 60; const c = q; q = []; for (const [, f] of c) f(now); };
    window.requestAnimationFrame = (f) => { q.push([++id, f]); return id; }; window.cancelAnimationFrame = (i) => { q = q.filter((x) => x[0] !== i); };
    performance.now = () => now;
    window.clock = { hold: false, step: (turns) => { for (let i = 0; i < turns; i++) turn(); return new Promise((ok) => real(() => real(() => ok(1)))); } };
    const go = () => { real(go); if (!clock.hold) turn(); }; real(go);
    ${mobile ? `const mm = matchMedia.bind(window); window.matchMedia = (q) => q.includes("pointer: coarse") ? { ...mm(q), matches: true, media: q } : mm(q);` : ""}
    const hide = () => { for (const b of document.querySelectorAll("header button, header a, header span")) if (/^CA/.test(b.textContent.trim())) (b.closest("header div.rounded-full") ?? b).style.visibility = "hidden"; };
    new MutationObserver(hide).observe(document, { childList: true, subtree: true });
  })()` });
  return { send, run, async until(e, ms = 90000) { const t = Date.now(); while (Date.now() - t < ms) { if (await run(e).catch(() => false)) return; await wait(150); } throw new Error(`timeout: ${e}`); },
    async close() { try { await send("Browser.close"); } catch { /* gone */ } p.kill(); await wait(400); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch { /* the system clears its temp folder */ } } };
}

const button = (t) => `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(t)})`;
const cast = "!!document.querySelector('canvas[role=img]') && !document.body.innerText.includes('Casting your logo')";
const ARROW = `<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>`;

async function take(name) {
  const o = TAKES[name], b = await open(o), dir = fs.mkdtempSync(path.join(os.tmpdir(), "takes-")), size = [(o.w ?? 1920) * (o.dpr ?? 1), (o.h ?? 1080) * (o.dpr ?? 1)].map((v) => Math.round(v / 2) * 2);
  let n = 0; const mark = {};
  const shot = async () => { const r = await b.send("Page.captureScreenshot", { format: "jpeg", quality: 95, optimizeForSpeed: true }); fs.writeFileSync(path.join(dir, `${String(n++).padStart(5, "0")}.jpg`), Buffer.from(r.data, "base64")); };
  const pointer = async (x, y) => { await b.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }); await b.run(`document.getElementById("pointer").style.transform = "translate(${x - 4}px, ${y - 2}px)"`); };
  const click = async (x, y) => { for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); };
  const frame = async () => { await b.run("clock.step(2)"); await shot(); };
  try {
    await b.send("Page.navigate", { url: `${base}/privacy` }); await b.until("document.readyState === 'complete'");
    await b.run("localStorage.clear(); 0");
    if (o.kit) await b.send("Page.navigate", { url: `${base}/holo?layout=${o.layout}&kit=starter_${o.kit}&t=${encodeURIComponent(o.headline)}` });
    else {
      await b.send("Page.navigate", { url: `${base}/holo` }); await b.until("!!document.querySelector('#holo-headline')"); await b.until(cast);
      if (!o.maker) {
        await b.run(`document.querySelector('#holo-headline').focus(); document.querySelector('#holo-headline').select()`); await b.send("Input.insertText", { text: o.headline });
        await b.run(`${button(o.layout)}.click(); 0`); await wait(500);
        const link = await b.run(`document.querySelector('a[href*="/holo?"], a[href*="/holo#"]')?.href ?? [...document.querySelectorAll('a')].find((a) => a.textContent.includes('Open it full screen')).href`);
        mark.link = link.length; await b.send("Page.navigate", { url: link });
      }
    }
    await b.until(cast); await wait(1200);
    await b.run(`(() => { const c = document.createElement("div"); c.id = "pointer"; c.innerHTML = ${JSON.stringify(ARROW)}; Object.assign(c.style, { position: "fixed", left: 0, top: 0, zIndex: 99999, pointerEvents: "none", display: ${o.w && o.w < 600 ? "'none'" : "'block'"} }); document.body.append(c); document.activeElement?.blur(); clock.hold = true; })()`);
    const W = o.w ?? 1920, H = o.h ?? 1080;
    if (o.maker) {
      // The card in the maker; the headline is typed, then two layouts are picked.
      const box = await b.run(`(() => { const r = document.querySelector('canvas[role=img]').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })()`);
      const field = await b.run(`(() => { const r = document.querySelector('#holo-headline').getBoundingClientRect(); return [r.x + r.width * 0.8, r.y + r.height / 2]; })()`);
      const pill = (t) => b.run(`(() => { const r = ${button(t)}.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
      const big = await pill("Big words"), badge = await pill("Badge");
      const over = (f) => [box[0] + box[2] * (0.5 + 0.42 * Math.sin((TAU * f) / 70)), box[1] + box[3] * (0.5 + 0.38 * Math.sin((TAU * f) / 53 + 1))];
      const glide = async (from, to, frames) => { for (let i = 1; i <= frames; i++) { const t = i / frames, k = t * t * (3 - 2 * t); await pointer(from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k); await frame(); } };
      let f = 0, at = over(0);
      await pointer(...at);
      for (; f < 26; f++) { at = over(f); await pointer(...at); await frame(); }
      await glide(at, field, 14); await click(...field);
      await b.run(`document.querySelector('#holo-headline').select()`);
      const words = "Season two drops Friday"; mark.type = n;
      for (const ch of words) { await b.send("Input.insertText", { text: ch }); await frame(); }
      mark.typed = n; for (let i = 0; i < 6; i++) await frame();
      await glide(field, big, 14); await click(...big); mark.big = n; await b.run("document.activeElement?.blur(); 0");
      for (let i = 0; i < 4; i++) await frame();
      at = big; f = 30; await glide(at, over(f), 14);
      for (let i = 0; i < 46; i++, f++) { await pointer(...over(f)); await frame(); }
      await glide(over(f), badge, 14); await click(...badge); mark.badge = n;
      for (let i = 0; i < 4; i++) await frame();
      await glide(badge, over(f), 14);
      while (n < o.frames) { await pointer(...over(f++)); await frame(); }
    } else if (W < 600) {
      // The phone: this Chrome asks before it gives readings, as an iPhone does, so the page shows its button; it is tapped
      // with the permission granted, then one reading per film frame goes through the page's own handler.
      await b.send("Browser.grantPermissions", { permissions: ["sensors"] });
      await b.send("Runtime.evaluate", { expression: `${button("Tilt with your phone")}?.click(); 0`, userGesture: true });
      await b.until(`!${button("Tilt with your phone")}`, 15000);
      mark.tilt = [];
      for (let f = 0; f < o.frames; f++) {
        const r = phoneAt(f); mark.tilt.push([+r.beta.toFixed(2), +r.gamma.toFixed(2)]);
        await b.run(`dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: 0, beta: ${r.beta}, gamma: ${r.gamma} })); 0`); await frame();
      }
    } else {
      // The full-screen card: the pointer draws a slow figure of eight across the page.
      const ph = o.phase ?? 0, at = (f) => [W / 2 + W * 0.36 * Math.sin(TAU * (f / 150 + ph)), H * 0.43 + H * 0.3 * Math.sin(TAU * (f / 105 + ph) + 0.8)];
      for (let f = 0; f < 6; f++) { await pointer(...at(0)); await b.run("clock.step(2)"); }
      for (let f = 0; f < o.frames; f++) { await pointer(...at(f)); await frame(); }
    }
  } finally { await b.close(); }
  execFileSync(ffmpeg, ["-y", "-v", "error", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", `scale=${size[0]}:${size[1]}`, "-c:v", "libx264", "-crf", "12", "-preset", "medium", "-g", "15", "-pix_fmt", "yuv420p", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(name, n, "frames", JSON.stringify({ ...mark, tilt: undefined }));
  return [name, { frames: n, ...mark }];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const names = only ? only.split(",") : Object.keys(TAKES), done = {};
  await Promise.all([0, 1, 2].map(async () => { while (names.length) { const [k, v] = await take(names.shift()); done[k] = v; } }));
  fs.writeFileSync(notes, JSON.stringify({ ...(fs.existsSync(notes) ? JSON.parse(fs.readFileSync(notes, "utf8")) : {}), ...done }) + "\n");
}
