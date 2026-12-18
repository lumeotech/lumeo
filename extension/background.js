// Service worker: the only part that talks to lumeo.technology. It sends one thing, the X account being viewed, with
// no cookies, and keeps the answer for a few minutes so a page that redraws does not ask again.
importScripts("shared.js");
const { API, SITE } = LumeoWidget;
const TTL = 5 * 60_000, FAIL_TTL = 30_000, KEEP = 10;
const cache = new Map(); // handle -> { at, ttl, result }

const toDataUri = async (url) => {
  try {
    const r = await fetch(url, { credentials: "omit" });
    // The server sends the logo as listed (PNG, JPEG, GIF, WebP or AVIF), so the data address carries the real type; never SVG.
    const type = (r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!r.ok || !/^image\/(png|jpeg|jpg|gif|webp|avif)$/.test(type)) return null;
    const b = new Uint8Array(await r.arrayBuffer());
    let s = "";
    for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
    return `data:${type};base64,` + btoa(s);
  } catch { return null; }
};
// X's page policy only lets images in as data addresses, so the logos come inlined.
async function inline(card) {
  if (!card.found) return card;
  const [logo, original] = await Promise.all([card.logo && card.logo.startsWith(SITE + "/") ? toDataUri(card.logo) : null, card.original?.logo && card.original.logo.startsWith(SITE + "/") ? toDataUri(card.original.logo) : null]);
  return { ...card, logo, original: card.original && { ...card.original, logo: original } };
}

async function remember(card) {
  const { recent = [] } = await chrome.storage.local.get("recent");
  const row = { handle: card.handle, found: card.found, ...(card.found ? { call: card.call, label: card.label, name: card.name, symbol: card.symbol, original: card.original?.label ?? null, radarUrl: card.radarUrl } : {}), at: Date.now() };
  await chrome.storage.local.set({ recent: [row, ...recent.filter((r) => r.handle !== card.handle)].slice(0, KEEP) });
}

async function check(handle) {
  if (!/^[a-z0-9_]{1,15}$/.test(handle)) return { ok: false };
  const hit = cache.get(handle);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.result;
  let result = { ok: false };
  try {
    const r = await fetch(`${API}?handle=${encodeURIComponent(handle)}`, { credentials: "omit", signal: AbortSignal.timeout(8000) });
    if (r.ok) {
      const card = await inline(await r.json());
      await remember(card);
      result = { ok: true, card };
    }
  } catch { /* offline or the site is down: the page shows no card */ }
  cache.set(handle, { at: Date.now(), ttl: result.ok ? TTL : FAIL_TTL, result });
  return result;
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || msg?.type !== "check" || typeof msg.handle !== "string") return false;
  check(msg.handle).then(reply);
  return true; // the answer comes later
});
