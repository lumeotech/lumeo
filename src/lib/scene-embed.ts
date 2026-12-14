import { openShader, parseShader } from "./shader-scene.ts";

/**
 * A kit's scene as a moving background on the team's own website: lumeo.technology/scene in an iframe. This file becomes
 * /scene.js (scripts/scene-embed.mjs); it loads nothing else, sets no cookie and reports nothing.
 * The address: /scene?s=silk:27&c=0B0A0A-FF6B35-F4F1EA-D83791 (the scene, then the kit's colors in role order).
 */
const q = new URLSearchParams(location.search), src = `shader:${q.get("s")}`, colors = (q.get("c") ?? "").split("-");
const TURN = 26_000, FRAME = 1000 / 30;

/** Milliseconds a frame really takes: reading one pixel back waits for the GPU. */
function cost(s: ReturnType<typeof openShader>) {
  const gl = s.canvas.getContext("webgl2")!, px = new Uint8Array(4), ms: number[] = [];
  for (let i = 0; i < 4; i++) { const t = performance.now(); s.draw(0.5 + i / 50, false); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t); }
  return Math.min(...ms.slice(1)); // the first frame also compiles
}

function start() {
  if (!parseShader(src) || colors.length < 2 || colors.length > 4 || !colors.every((c) => /^[0-9a-f]{6}$/i.test(c))) return void (document.body.textContent = "This scene's address is not complete. Copy it again from Lumeo Studio.");
  const palette = colors.map((c) => `#${c}`);
  document.body.style.background = palette[0];
  const want = Math.min(1100, Math.max(innerWidth, innerHeight) * Math.min(devicePixelRatio, 2));
  let scene = openShader(src, palette, Math.round(want)), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!still && cost(scene) > 14) { scene.close(); scene = openShader(src, palette, Math.round(want / 2)); still = cost(scene) > 24; }
  if (still) { scene.close(); scene = openShader(src, palette, 1600); }
  document.body.replaceChildren(scene.canvas);
  if (still) return scene.draw(1);
  let seen = true, at = 0, last = 0;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(scene.canvas);
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    if (!seen || now - last < FRAME - 4) return;
    at += Math.min(now - last, 100) / TURN; last = now;
    scene.draw(at, false);
  };
  requestAnimationFrame(tick);
}
try { start(); } catch { /* No WebGL 2: the kit's ground color stays. */ }
