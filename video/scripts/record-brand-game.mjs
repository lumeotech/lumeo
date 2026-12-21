// Records the takes of the brand game film (BrandGameFilm.tsx) on /play: a real Chrome on the GPU plays the live game.
// The page's clock is stepped by hand, one film frame at a time, so no frame is lost however slow the capture is. A
// small player, which reads the course from the game's own link with the site's own rules, taps when the logo fits.
// Which walls: runs were searched for hits that already fall close to the beat (120 BPM). What is left over, at most
// 7 % between two walls (13 % on the phone), is made up in the frames right after a hit: 3 or 5 game ticks a frame there
// instead of 4. Files go to ../public/brand-game/, the frame of every hit to ../src/brand-game-takes.json.
// Usage: node record-brand-game.mjs <chrome exe> [takes, comma-separated] [base]
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [exe, only = "", base = "https://lumeo.technology"] = process.argv.slice(2);
const root = fileURLToPath(new URL("../../", import.meta.url)), out = path.join(root, "video/public/brand-game"), notes = path.join(root, "video/src/brand-game-takes.json");
const ffmpeg = path.join(root, "video/node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe"), FRAME = 4, BEAT = 30;
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const { buildSync } = createRequire(path.join(root, "x.js"))("esbuild");
const player = buildSync({
  stdin: { resolveDir: root, loader: "ts", contents: `
    import { makePiece, openLogo } from "@/components/play/piece";
    import { decodeGame } from "@/lib/game/link";
    import { lookOf } from "@/lib/game/look";
    import { judge, newRun, step } from "@/lib/game/rules";
    import { wrongShapes } from "@/lib/game/shape";
    import { dominantColors } from "@/lib/palette-extract";
    globalThis.__game = { judge, newRun, step, async course(hash) {
      const { game, logo } = decodeGame(hash), { piece } = makePiece(await openLogo(logo), game.colors[1]);
      return { seed: lookOf(game.name, game.colors, game.scene, dominantColors(logo.rgba)[0]?.hex ?? game.colors[1]).seed, wrong: wrongShapes(piece.field).length };
    } };` },
  bundle: true, write: false, format: "iife", alias: { "@": path.join(root, "src") },
}).outputFiles[0].text;

/** The ready-made kits as the studio keeps them; null is Lumeo's sample. */
const KITS = { Lumeo: null, Signal: ["#FFFFFF", "#0057FF", "#0A0A0A", "#FFC700"], Candy: ["#FFF1F6", "#D6336C", "#2A0B1C", "#7048E8"], Neon: ["#120B2E", "#FF3D9A", "#F5F3FF", "#00E5FF"], Midnight: ["#0D1B2A", "#3DDC97", "#F2F5FA", "#5B8CFF"], Forest: ["#0F2E24", "#F2C14E", "#F4F1E8", "#7FB685"] };
const RUNS = JSON.parse(fs.readFileSync(new URL("./brand-game-runs.json", import.meta.url), "utf8"));
/** `before` and `after`: frames kept before the first hit and after the last. */
const TAKES = {
  lumeo: { kit: "Lumeo", run: "Lumeo", before: 40, after: 46 },
  // the end screen in a small window, so its words are large in the film
  end: { kit: "Lumeo", single: 6, before: 1, after: 1, end: 170, w: 960, h: 540, dpr: 2, words: { title: "Lumeo", message: "Make one from your own logo", url: "lumeo.technology" } },
  signal: { kit: "Signal", run: "Signal", before: 40, after: 46 },
  phone: { kit: "Candy", run: "Candy", before: 60, after: 40, w: 390, h: 844, dpr: 2.5 },
  ...Object.fromEntries(["Neon", "Midnight", "Forest"].map((k) => [`burst-${k.toLowerCase()}`, { kit: k, single: 10, before: 24, after: 40 }])),
  copy: { kit: "Lumeo", page: 210, w: 1280, h: 860, dpr: 2, words: { title: "Lumeo", message: "Make one from your own logo", url: "lumeo.technology" } },
};

async function open({ w = 1920, h = 1080, dpr = 1 }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "brand-game-")), port = 9400 + Math.floor(Math.random() * 500), mobile = w < 600;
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
  // The page's frames wait for clock.step(ticks) once clock.hold is set; until then they run as usual. The site's contract chip stays out of the picture.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
    const real = requestAnimationFrame.bind(window); let now = 0, q = [], id = 0;
    const turn = (ms) => { now += ms; const c = q; q = []; for (const [, f] of c) f(now); };
    window.requestAnimationFrame = (f) => { q.push([++id, f]); return id; }; window.cancelAnimationFrame = (i) => { q = q.filter((x) => x[0] !== i); };
    window.clock = { hold: false, step: (ticks) => { turn(ticks * 1000 / 240); return new Promise((ok) => real(() => real(() => ok(1)))); } };
    // Held, the game keeps drawing the same moment: Chrome takes a second to capture a page where nothing is drawn.
    const go = () => { real(go); turn(clock.hold ? 0 : 1000 / 60); }; real(go);
    const hide = () => { for (const b of document.querySelectorAll("header button, header a, header span")) if (/^CA/.test(b.textContent.trim())) (b.closest("header div.rounded-full") ?? b).style.visibility = "hidden"; };
    new MutationObserver(hide).observe(document, { childList: true, subtree: true });
  })()` });
  return { send, run, async until(e, ms = 60000) { const t = Date.now(); while (Date.now() - t < ms) { if (await run(e).catch(() => false)) return; await wait(100); } throw new Error(`timeout: ${e}`); },
    async close() { try { await send("Browser.close"); } catch { /* gone */ } p.kill(); await wait(400); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch { /* Chrome still holds a file; the system clears its temp folder */ } } };
}

const button = (t) => `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(t)})`;

async function take(name) {
  const o = TAKES[name], b = await open(o), dir = fs.mkdtempSync(path.join(os.tmpdir(), "takes-")), size = [(o.w ?? 1920) * (o.dpr ?? 1), (o.h ?? 1080) * (o.dpr ?? 1)].map((v) => Math.round(v / 2) * 2);
  let n = 0;
  const shot = async () => { const r = await b.send("Page.captureScreenshot", { format: "jpeg", quality: 95, optimizeForSpeed: true }); fs.writeFileSync(path.join(dir, `${String(n++).padStart(5, "0")}.jpg`), Buffer.from(r.data, "base64")); };
  const mark = {};
  try {
    await b.send("Page.navigate", { url: `${base}/privacy` }); await b.until("document.readyState === 'complete'");
    const kit = KITS[o.kit];
    await b.run(`localStorage.clear();${kit ? `localStorage.setItem("lumeo.kits.v2", ${JSON.stringify(JSON.stringify({ activeId: "k1", kits: [{ id: "k1", name: o.kit, colors: kit, useExtra: true, logo: { src: `/kits/${o.kit.toLowerCase()}.svg`, aspect: 1, name: "x.svg" }, display: "display", body: "text" }], doc: { text: "", formatId: "post-16x9", style: "glow" } }))});` : ""}0`);
    await b.send("Page.navigate", { url: `${base}/play` }); await b.until(`!!${button("Play")}`);
    if (o.words) for (const [k, v] of Object.entries(o.words)) { await b.run(`document.querySelector('#play-${k}').focus(); document.querySelector('#play-${k}').select()`); await b.send("Input.insertText", { text: v }); }
    await wait(400);
    if (o.page) {
      // The owner's page: the pointer goes to the button and copies the link.
      await b.run("document.activeElement.blur(); clock.hold = true");
      const p = await b.run(`(() => { const r = ${button("Copy the game's link")}.getBoundingClientRect(); return [r.x + r.width * 0.62, r.y + r.height * 0.6]; })()`);
      await b.run(`(() => { const c = document.createElement("div"); c.id = "pointer"; c.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>'; Object.assign(c.style, { position: "fixed", left: 0, top: 0, zIndex: 99999, pointerEvents: "none" }); document.body.append(c); navigator.clipboard.writeText = async (t) => { window.copied = t; }; })()`);
      const from = [1240, 300], CLICK = 84;
      for (let f = 0; f < o.page; f++) {
        const t = Math.min(1, Math.max(0, (f - 30) / 44)), k = t * t * (3 - 2 * t), x = from[0] + (p[0] - from[0]) * k, y = from[1] + (p[1] - from[1]) * k;
        await b.run(`document.getElementById("pointer").style.transform = "translate(${x}px, ${y}px)"`);
        if (f === CLICK) { await b.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }); await b.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }); }
        await b.run(`clock.step(${FRAME})`); await shot();
      }
      if (!(await b.run("window.copied || ''")).includes("/play#1.")) throw new Error("The link was not copied");
      mark.click = CLICK;
    } else {
      // As a player: the page the copied link opens.
      const link = await b.run(`document.querySelector('a[href*="/play#"]').href`);
      await b.send("Page.navigate", { url: "about:blank" }); await wait(200); await b.send("Page.navigate", { url: link }); await b.until(`!!${button("Play")}`); await wait(600);
      await b.run(player + ";0");
      const course = await b.run("__game.course(location.hash)");
      let hits;
      if (o.run) { hits = RUNS[o.run]; if (hits.seed !== course.seed || hits.wrong !== course.wrong) throw new Error(`${name}: the course is not the one the run was made for`); }
      else hits = await b.run(`(() => { let r = __game.newRun(${course.seed}, ${course.wrong}); const taps = []; while (r.wall <= ${o.single}) { const j = r.mode === "aim" && __game.judge(r), hit = j && j.fit === "perfect" && Math.abs(j.dx) < 0.03; if (hit) taps.push(r.tick); r = __game.step(r, hit); } return { taps, hits: [{ at: taps.at(-1), beat: 0 }] }; })()`);
      await b.run("clock.hold = true"); await b.run(`${button("Play")}.click()`);
      // The game ticks of each film frame. Up to the first kept frame nobody watches, so the steps are long.
      const first = hits.hits[0].at - o.before * FRAME, tapAt = new Set(hits.taps), last = hits.hits.at(-1).at; let tick = 0;
      const tap = () => b.run(`dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true }));0`);
      const go = async (steps, keep) => { if (tapAt.has(tick)) await tap(); await b.run(`clock.step(${steps})`); tick += steps; if (keep) await shot(); };
      const next = () => hits.taps.find((t) => t > tick) ?? Infinity;
      while (tick < first) await go(Math.min(8, first - tick, next() - tick), false);
      mark.hits = [];
      for (let i = 0; i < hits.hits.length; i++) {
        const h = hits.hits[i], after = hits.hits[i + 1];
        while (tick < h.at) await go(FRAME, true);
        if (tick !== h.at) throw new Error(`${name}: tick ${tick} is not the hit at ${h.at}`);
        mark.hits.push({ frame: n, beat: h.beat, miss: !!h.miss });
        if (!after) break;
        const frames = Math.round((after.beat - h.beat) * BEAT), extra = after.at - h.at - frames * FRAME, one = Math.sign(extra);
        if (Math.abs(extra) > frames) throw new Error(`${name}: ${extra} ticks do not fit in ${frames} frames`);
        for (let f = 0; f < frames; f++) await go(FRAME + (f < Math.abs(extra) ? one : 0), true);
      }
      for (let f = 0; f < o.after; f++) await go(FRAME, true);
      if (o.end) {
        // The rest of the run goes by unseen; then the end screen.
        await b.run(`(async () => { let r = __game.newRun(${course.seed}, ${course.wrong}); const at = new Set(${JSON.stringify(hits.taps)}); while (r.tick < ${tick}) r = __game.step(r, at.has(r.tick));
          while (r.mode !== "over") { const j = r.mode === "aim" && __game.judge(r), tap = j && j.fit === "perfect" && Math.abs(j.dx) < 0.05; if (tap) dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true })); await clock.step(2); r = __game.step(__game.step(r, tap), false); } window.final = r; })()`);
        await b.until(`!!${button("Play again")}`); await wait(900); await b.run("document.activeElement.blur()");
        mark.end = n; mark.score = await b.run(`final.score`);
        for (let f = 0; f < o.end; f++) { await b.run(`clock.step(${FRAME})`); await shot(); }
      }
    }
  } finally { await b.close(); }
  execFileSync(ffmpeg, ["-y", "-v", "error", "-framerate", "60", "-i", path.join(dir, "%05d.jpg"), "-vf", `scale=${size[0]}:${size[1]}`, "-c:v", "libx264", "-crf", "12", "-preset", "medium", "-g", "15", "-pix_fmt", "yuv420p", path.join(out, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(name, n, "frames", JSON.stringify(mark));
  return [name, { frames: n, ...mark }];
}

// Three browsers side by side.
const names = only ? only.split(",") : Object.keys(TAKES), done = {};
await Promise.all([0, 1, 2].map(async () => { while (names.length) { const [k, v] = await take(names.shift()); done[k] = v; } }));
fs.writeFileSync(notes, JSON.stringify({ ...(fs.existsSync(notes) ? JSON.parse(fs.readFileSync(notes, "utf8")) : {}), ...done }, null, 1) + "\n");
