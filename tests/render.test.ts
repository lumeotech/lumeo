import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { planCard } from "../src/lib/cards.ts";
import { formatById } from "../src/lib/formats.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import { manualWords, PNL_EXAMPLE, pnlSpec, type PnlWords } from "../src/lib/pnl-card.ts";

// The canvas renderer imports the Next way ("@/lib/x", extensionless): map those to the .ts files so Node can load it.
const src = pathToFileURL(`${process.cwd()}/src/`).href;
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith("@/")) spec = src + spec.slice(2);
    const fromSrc = ctx.parentURL?.startsWith(src) && (spec.startsWith("./") || spec.startsWith("../") || spec.startsWith(src));
    return next(fromSrc && !/\.\w+$/.test(spec) ? `${spec}.ts` : spec, ctx);
  },
});

/** A 2D context that keeps save/restore state and records the alpha each text, logo and QR module is drawn at. */
function recordingContext() {
  const drawn: { what: string; alpha: number }[] = [];
  let state = { globalAlpha: 1 } as Record<string, unknown>;
  const stack: Record<string, unknown>[] = [];
  const gradient = { addColorStop() {} };
  const methods: Record<string, (...a: unknown[]) => unknown> = {
    save: () => { stack.push({ ...state }); },
    restore: () => { state = stack.pop() ?? state; },
    measureText: () => ({ width: 10 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    getTransform: () => ({ a: 1, b: 0 }),
    fillText: (t) => { drawn.push({ what: `text ${t}`, alpha: state.globalAlpha as number }); },
    drawImage: (img) => { drawn.push({ what: (img as { name: string }).name, alpha: state.globalAlpha as number }); },
    fillRect: () => { if (state.fillStyle === "#000001") drawn.push({ what: "qr", alpha: state.globalAlpha as number }); },
  };
  const ctx = new Proxy({}, {
    get: (_, k: string) => methods[k] ?? (k in state ? state[k] : () => {}),
    set: (_, k: string, v) => { state[k] = v; return true; },
  });
  return { ctx: ctx as CanvasRenderingContext2D, drawn };
}

test("grain on the share card stays a faint layer under the content: text, logo and QR draw at full strength", async () => {
  (globalThis as { Path2D?: unknown }).Path2D ??= class {};
  const { drawLayout } = await import("../src/components/render.ts");
  const words = { ...(manualWords(PNL_EXAMPLE) as PnlWords), proof: { url: "https://lumeo.technology/p/pnl/AAAA", line: "Checked on chain: lumeo.technology/p/pnl/AAAA" } };
  const [share] = planCard(SAMPLE_KIT, formatById("post-16x9")!, pnlSpec(words), 1, { panel: "glass", grain: true, ticker: true, sticker: "On chain" });
  assert.equal(share.variant, "share");
  const grainAt = share.layers.findIndex((x) => x.type === "image" && x.opacity < 0.2);
  const qr = share.layers.find((x) => x.type === "qr");
  assert.ok(grainAt > 0 && qr, "a share card with grain and a proof QR");
  // The grain sits under everything people read.
  assert.ok(share.layers.every((x, i) => !(x.type === "text" || x.type === "qr" || x.type === "logo") || i > grainAt), "grain is under the content");

  const layout = { ...share, layers: share.layers.map((x) => (x.type === "qr" ? { ...x, dark: "#000001" } : x)) };
  const grainSrc = (share.layers[grainAt] as { src: string }).src;
  const { ctx, drawn } = recordingContext();
  const assets = { logo: { name: "logo" }, bgImage: null, family: () => "sans-serif", images: new Map([[grainSrc, { name: "grain", naturalWidth: share.width, naturalHeight: share.height }]]) };
  drawLayout(ctx, layout, assets as never, { imageUrl: null, palette: ["#0D1B2A", "#3DDC97"], seed: 1 });

  assert.deepEqual(drawn.filter((d) => d.what === "grain").map((d) => d.alpha), [0.14]);
  const content = drawn.filter((d) => d.what !== "grain");
  assert.ok(content.some((d) => d.what === "logo") && content.some((d) => d.what === "qr") && content.some((d) => d.what.startsWith("text")));
  assert.deepEqual(content.filter((d) => d.alpha !== 1), [], "nothing after the grain inherits its opacity");
});
