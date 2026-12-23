// Records the takes of the Lumeo × Idlex film (IdlexFilm.tsx) on the live /idlex, in a real Chrome. The page's clock is
// stepped by hand (two of its frames for each film frame at 30 fps), so no frame is lost however slow the capture is.
// The pointer is real mouse input through the DevTools protocol, drawn as an arrow because a headless screenshot has
// none. The site's contract chip is hidden. Files go to ../public/idlex/, the frames worth cutting on to
// ../src/idlex-takes.json.
// Usage: node record-idlex.mjs <chrome exe> [takes, comma-separated] [base]
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [exe, only = "", base = "https://lumeo.technology"] = process.argv.slice(2);
const root = fileURLToPath(new URL("../../", import.meta.url)), out = path.join(root, "video/public/idlex"), notes = path.join(root, "video/src/idlex-takes.json");
const ffmpeg = path.join(root, "video/node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe");
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const TAKES = {
  hero: { frames: 360 },
  proof: { frames: 150 },
  phone: { frames: 96, w: 390, h: 844, dpr: 2.5 },
};

async function open({ w = 1920, h = 1080, dpr = 1 }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "idlex-")), port = 9400 + Math.floor(Math.random() * 500), mobile = w < 600;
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
  // Frames wait for clock.step(turns) once clock.hold is set; performance.now follows the same clock. The contract chip stays out of the picture.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
    const real = requestAnimationFrame.bind(window); let now = performance.now(), q = [], id = 0;
    const turn = () => { now += 1000 / 60; const c = q; q = []; for (const [, f] of c) f(now); };
    window.requestAnimationFrame = (f) => { q.push([++id, f]); return id; }; window.cancelAnimationFrame = (i) => { q = q.filter((x) => x[0] !== i); };
    performance.now = () => now;
    window.clock = { hold: false, step: (turns) => { for (let i = 0; i < turns; i++) turn(); return new Promise((ok) => real(() => real(() => ok(1)))); } };
    const go = () => { real(go); if (!clock.hold) turn(); }; real(go);
    // The page reads itself again every minute; a take is one read, so its figures do not change half way.
    const si = setInterval.bind(window); window.setInterval = (f, ms, ...a) => (ms >= 20000 ? 0 : si(f, ms, ...a));
    const hide = () => { for (const b of document.querySelectorAll("header button, header a, header span")) if (/^CA/.test(b.textContent.trim())) (b.closest("header div.rounded-full") ?? b).style.visibility = "hidden"; };
    new MutationObserver(hide).observe(document, { childList: true, subtree: true });
  })()` });
  return { send, run, async until(e, ms = 90000) { const t = Date.now(); while (Date.now() - t < ms) { if (await run(e).catch(() => false)) return; await wait(150); } throw new Error(`timeout: ${e}`); },
    async close() { try { await send("Browser.close"); } catch { /* gone */ } p.kill(); await wait(400); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch { /* the system clears its temp folder */ } } };
}

const ARROW = `<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
/** Centre of an element, in page coordinates (the page is scrolled to place it). */
const centre = (sel, i = 0) => `(() => { const r = document.querySelectorAll(${JSON.stringify(sel)})[${i}].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2 + scrollY]; })()`;
const ease = (t) => t * t * (3 - 2 * t);

async function take(name) {
  const o = TAKES[name], b = await open(o), dir = fs.mkdtempSync(path.join(os.tmpdir(), "takes-")), size = [(o.w ?? 1920) * (o.dpr ?? 1), (o.h ?? 1080) * (o.dpr ?? 1)].map((v) => Math.round(v / 2) * 2);
  let n = 0; const mark = {};
  let scroll = 0;
  const shot = async () => { const r = await b.send("Page.captureScreenshot", { format: "jpeg", quality: 95, optimizeForSpeed: true }); fs.writeFileSync(path.join(dir, `${String(n++).padStart(5, "0")}.jpg`), Buffer.from(r.data, "base64")); };
  // The pointer is given in page coordinates and drawn where the viewport shows them.
  let at = [0, 0];
  const pointer = async (x, y) => { at = [x, y]; await b.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y: y - scroll }); await b.run(`document.getElementById("pointer").style.transform = "translate(${x - 4}px, ${y - scroll - 2}px)"`); };
  const scrollTo = async (y) => { scroll = Math.round(y); await b.run(`document.scrollingElement.scrollTop = ${scroll}; 0`); scroll = await b.run("scrollY"); };
  const frame = async () => { await b.run("clock.step(2)"); await shot(); };
  const glide = async (to, frames, also) => { const from = at; for (let i = 1; i <= frames; i++) { const k = ease(i / frames); if (also) await also(k); await pointer(from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k); await frame(); } };
  const hold = async (frames) => { for (let i = 0; i < frames; i++) { await pointer(at[0] + Math.sin(n / 9) * 2, at[1] + Math.cos(n / 11) * 2); await frame(); } };
  try {
    // Idlex's status read sometimes fails when the page is drawn (its figures are then left out); load again until it is in.
    for (let i = 0; ; i++) {
      await b.send("Page.navigate", { url: `${base}/idlex` }); await b.until("document.readyState === 'complete' && !!document.querySelector('#proof')");
      if (await b.run("document.body.innerText.includes('GPU nodes online')")) break;
      if (i === 5) throw new Error("the Idlex status figures never came in");
      mark.reloads = i + 1; await wait(3000);
    }
    await wait(2500);
    await b.run(`(() => { const c = document.createElement("div"); c.id = "pointer"; c.innerHTML = ${JSON.stringify(ARROW)}; Object.assign(c.style, { position: "fixed", left: 0, top: 0, zIndex: 99999, pointerEvents: "none", display: ${o.w && o.w < 600 ? "'none'" : "'block'"} }); document.body.append(c); document.activeElement?.blur(); clock.hold = true; })()`);
    const W = o.w ?? 1920;
    if (name === "hero") {
      // The hero, the "Visit Idlex" button, then a scroll down to the job flow and the pointer over each step.
      await pointer(W * 0.62, 300); for (let i = 0; i < 4; i++) await frame();
      await glide(await b.run(centre("main a[href='https://www.idlex.network']")), 40); mark.visit = n; await hold(26);
      const flowTop = await b.run("document.querySelector('#flow').getBoundingClientRect().top + scrollY - 110");
      const s0 = scroll; mark.scroll = n;
      await glide([W * 0.5, flowTop + 420], 50, (k) => scrollTo(s0 + (flowTop - s0) * k)); mark.flow = n;
      for (let i = 0; i < 4; i++) { await glide(await b.run(centre("#flow ~ ol li, ol li", i)), 18); mark[`step${i + 1}`] = n; await hold(i === 3 ? 30 : 22); }
      while (n < o.frames) await hold(1);
    } else if (name === "proof") {
      // The live figures: the status line, then the pointer over each figure, which lights its ring.
      await scrollTo(await b.run("document.querySelector('#proof').getBoundingClientRect().top + scrollY - 90"));
      await pointer(W * 0.3, scroll + 300); for (let i = 0; i < 6; i++) await frame();
      const figs = await b.run("document.querySelectorAll('section[aria-labelledby=proof] a[title]').length");
      for (let i = 0; i < figs && n < o.frames - 20; i++) { await glide(await b.run(centre("section[aria-labelledby=proof] a[title]", i)), 12); await hold(5); }
      while (n < o.frames) await hold(1);
    } else {
      // The phone: from the top down to the job flow.
      const flowTop = await b.run("document.querySelector('#flow').getBoundingClientRect().top + scrollY - 70");
      for (let i = 0; i < 18; i++) await frame();
      for (let i = 1; i <= 60; i++) { await scrollTo(flowTop * ease(i / 60)); await frame(); }
      while (n < o.frames) await frame();
    }
  } finally { await b.close(); }
  execFileSync(ffmpeg, ["-y", "-v", "error", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", `scale=${size[0]}:${size[1]}`, "-c:v", "libx264", "-crf", "12", "-preset", "medium", "-g", "15", "-pix_fmt", "yuv420p", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(name, n, "frames", JSON.stringify(mark));
  return [name, { frames: n, ...mark }];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const names = only ? only.split(",") : Object.keys(TAKES), done = {};
  await Promise.all([0, 1, 2].map(async () => { while (names.length) { const [k, v] = await take(names.shift()); done[k] = v; } }));
  fs.writeFileSync(notes, JSON.stringify({ ...(fs.existsSync(notes) ? JSON.parse(fs.readFileSync(notes, "utf8")) : {}), ...done }) + "\n");
}
