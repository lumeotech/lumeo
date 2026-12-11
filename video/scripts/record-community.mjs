// Records the Community designs clips and the two stills of its video on the live site, the same way as
// record-update36.mjs: a real browser, a visible pointer, the DevTools screencast resampled to 30 fps, 1920 x 1080.
// A made-up team ("Orbit", logo orbit-logo.svg) has a kit and one template of its own in this browser only.
// Gallery: filters and the "Shown in" kit switch. Take: "Use this design", then Studio with it. Share: the share page
// with the stripped preview and the sign-in it asks for. Nothing is shared or reported on the live site.
// Usage: node record-community.mjs <chrome exe> <ffmpeg exe> <out dir> <stills dir> <logo svg> [base url]
import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [exe, ffmpeg, out, stills, logo, base = "https://lumeo.technology"] = process.argv.slice(2);
// ONLY=bcom-gallery records just that clip (the take clip presses "Use this design" on live, which counts a use).
const only = process.env.ONLY?.split(",");
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(stills, { recursive: true });
const logoSrc = `data:image/svg+xml;base64,${fs.readFileSync(logo).toString("base64")}`;
const b = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--hide-scrollbars", "--window-size=1600,900"] });
const page = await b.newPage();
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1.2 });

await page.evaluateOnNewDocument(() => {
  const mount = () => {
    if (document.getElementById("__demo_cursor")) return;
    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2.5 L4 19 L8.6 14.6 L11.6 21.2 L14.4 20 L11.4 13.5 L17.8 13.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none", transform: "translate(-100px,-100px)", filter: "drop-shadow(0 2px 4px rgba(0,0,0,.5))" });
    document.documentElement.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 2}px)`; }, true);
    addEventListener("mousedown", (e) => {
      const r = document.createElement("div");
      Object.assign(r.style, { position: "fixed", left: `${e.clientX - 18}px`, top: `${e.clientY - 18}px`, width: "36px", height: "36px", borderRadius: "50%", border: "2px solid rgba(255,138,92,.9)", zIndex: "2147483646", pointerEvents: "none", transition: "transform .45s ease-out, opacity .45s ease-out" });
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
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const glide = (x, y, steps = 24) => page.mouse.move(x, y, { steps });
/** The first visible element matching `sel` whose text starts with `text`. */
async function byText(sel, text) {
  const h = await page.waitForFunction((sel, text) => [...document.querySelectorAll(sel)].find((e) => e.textContent.trim().startsWith(text) && e.getBoundingClientRect().width > 0), { timeout: 30_000 }, sel, text);
  return h.asElement();
}
async function press(h, pause = 300) {
  await h.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "smooth" }));
  await wait(700);
  const bb = await h.boundingBox();
  await glide(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await wait(150);
  await page.mouse.down(); await wait(60); await page.mouse.up();
  await wait(pause);
}
async function scrollTo(sel, offset = 90) {
  await page.evaluate((sel, offset) => {
    const el = document.querySelector(sel);
    window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - offset, behavior: "smooth" });
  }, sel, offset);
  await wait(900);
}
/** A design card in the gallery by its title. */
const cardOf = (title) => page.waitForFunction((t) => [...document.querySelectorAll("main li")].find((li) => li.querySelector("p")?.textContent === t), { timeout: 30_000 }, title).then((h) => h.asElement());

async function record(name, run) {
  if (only && !only.includes(name)) return;
  const cdp = await page.createCDPSession();
  const frames = [];
  cdp.on("Page.screencastFrame", (f) => {
    frames.push({ t: f.metadata.timestamp, data: f.data });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null);
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  const t0 = Date.now() / 1000;
  await wait(400);
  try { await run(); } finally {
    await wait(700);
    await cdp.send("Page.stopScreencast");
    await cdp.detach();
  }
  const t1 = Date.now() / 1000;
  const dir = path.join(out, `${name}-frames`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir);
  const count = Math.round((t1 - t0) * 30);
  let j = 0;
  for (let i = 0; i < count; i++) {
    const t = t0 + i / 30;
    while (j + 1 < frames.length && frames[j + 1].t <= t) j++;
    fs.writeFileSync(path.join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(frames[j].data, "base64"));
  }
  const mp4 = path.join(out, `${name}.mp4`);
  execFileSync(ffmpeg, ["-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-vf", "scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "18", "-preset", "slow", "-movflags", "+faststart", mp4]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("clip", mp4, `${(count / 30).toFixed(1)} s from ${frames.length} painted frames`);
}
const still = async (file) => { await page.screenshot({ path: path.join(stills, file), type: "jpeg", quality: 92 }); console.log("still", file); };

// The made-up team: a kit and one template of its own (Front page, with its own words), in this browser only.
await page.goto(`${base}/community`, { waitUntil: "networkidle2", timeout: 120_000 });
await page.evaluate(async (logoSrc) => {
  localStorage.clear();
  localStorage.setItem("lumeo.kits.v2", JSON.stringify({
    kits: [{ id: "kit_orbit", name: "Orbit", colors: ["#1A1033", "#3DDC97", "#F5F3FF", "#FF8A5C"], useExtra: true, logo: { src: logoSrc, aspect: 1, name: "orbit.svg" }, display: "display", body: "text" }],
    activeId: "kit_orbit", doc: { text: "Orbit 2.0 is live: sync in half the time", formatId: "post-16x9", style: "glow" },
  }));
  const g = await (await fetch("/api/community")).json();
  const t = structuredClone(g.items.find((x) => x.title === "Front page").template);
  for (const n of Object.values(t.nodes)) if (n.type === "text") n.text = { "Headline slot": "Orbit 2.0 is live", "Supporting line slot": "Sync in half the time, on every device.", "Link slot": "orbit.example/2" }[n.name] ?? "{brand}";
  Object.assign(t, { id: "tpl_orbit01", name: "Orbit launch", source: "design", created: Date.now() });
  localStorage.setItem("lumeo.templates.v1", JSON.stringify({ templates: [t] }));
}, logoSrc);
await page.goto(`${base}/community`, { waitUntil: "networkidle2", timeout: 120_000 });
await page.waitForSelector("main li", { visible: true });
await wait(2000);
await glide(1500, 820, 4);
await still("com-open.jpg");

await record("bcom-gallery", async () => {
  await wait(1000);
  const h = await byText("h1", "Other teams");
  const hb = await h.boundingBox();
  await glide(hb.x + 30, hb.y + hb.height - 30);
  await glide(hb.x + hb.width - 40, hb.y + hb.height - 30, 40);
  await wait(1200);
  await scrollTo('[aria-label="Card type"]', 120);
  await wait(800);
  await press(await byText('[aria-label="Format"] button', "Story"), 2000);
  await press(await byText('[aria-label="Format"] button', "All"), 900);
  await press(await byText('[aria-label="Card type"] button', "Big number"), 2000);
  await press(await byText('[aria-label="Card type"] button', "All"), 1200);
  // Shown in: the visitor's kit, then a demo kit, then back.
  const sel = await page.$("select");
  const sb = await sel.boundingBox();
  await glide(sb.x + sb.width / 2, sb.y + sb.height / 2);
  await scrollTo("main ul", 150);
  await wait(1800);
  await page.select("select", "demo-light");
  await wait(2200);
  await page.select("select", "kit_orbit");
  await wait(1400);
  await glide(500, 500, 30);
  await wait(1200);
});

await record("bcom-take", async () => {
  const card = await cardOf("Color field");
  await card.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "smooth" }));
  await wait(1400);
  await press(await card.$("button"), 1800);
  const studio = await card.$('a[href^="/studio?template="]');
  await press(studio, 0);
  await page.waitForSelector("#sentence", { visible: true, timeout: 60_000 });
  await wait(2500);
  await scrollTo("#sentence", 260);
  await wait(1500);
  const chip = await page.waitForSelector('button[aria-pressed="true"]::-p-text(Color field)');
  const cb = await chip.boundingBox();
  await glide(cb.x + cb.width / 2, cb.y + cb.height / 2, 30);
  await wait(1500);
  await glide(700, 420, 30);
  await wait(3000);
});

await page.goto(`${base}/community/share?template=tpl_orbit01`, { waitUntil: "networkidle2", timeout: 120_000 });
await page.waitForSelector("#share-title", { visible: true });
await wait(1500);
await record("bcom-share", async () => {
  await wait(800);
  const fig = await byText("p", "What will be shared");
  const fb = await fig.boundingBox();
  await glide(fb.x + 200, fb.y + 120, 30);
  await wait(1800);
  await press(await page.$("#share-title"), 200);
  await page.keyboard.type("Front page, set like print", { delay: 55 });
  await wait(500);
  await press(await byText("fieldset button", "Launch"), 300);
  await press(await byText("fieldset button", "Update"), 600);
  await press(await page.$('input[type="checkbox"]'), 800);
  await scrollTo("form", 40);
  await wait(800);
  const kept = await byText("li", "Taken out");
  const kb = await kept.boundingBox();
  await glide(kb.x + 60, kb.y + 10, 30);
  await glide(kb.x + kb.width - 60, kb.y + 10, 40);
  await wait(1600);
  await scrollTo('input[type="checkbox"]', 300);
  await wait(2600);
});

await page.goto(`${base}/community`, { waitUntil: "networkidle2", timeout: 120_000 });
await page.waitForSelector("main li", { visible: true });
await scrollTo("main ul", 110);
await glide(1550, 860, 4);
await wait(1500);
await still("com-end.jpg");

await b.close();
