// Service worker: the only part that talks to lumeo.technology. It sends one thing per page, the X account being viewed or
// the token contract on a trading page, with no cookies, and keeps the answer for a few minutes so a page that redraws
// does not ask again.
importScripts("shared.js");
const { API, SITE, CHECK, LOGO, TOKEN } = LumeoWidget;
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

// The popup's list: the last few results, kept on this device. `key` is the account or the contract.
async function remember(row) {
  const { recent = [] } = await chrome.storage.local.get("recent");
  await chrome.storage.local.set({ recent: [{ ...row, at: Date.now() }, ...recent.filter((r) => r.key !== row.key && r.handle !== row.key)].slice(0, KEEP) });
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
      await remember({ key: handle, handle, found: card.found, ...(card.found ? { call: card.call, label: card.label, name: card.name, symbol: card.symbol, original: card.original?.label ?? null, radarUrl: card.radarUrl } : {}) });
      result = { ok: true, card };
    }
  } catch { /* offline or the site is down: the page shows no card */ }
  cache.set(handle, { at: Date.now(), ttl: result.ok ? TTL : FAIL_TTL, result });
  return result;
}

// A token contract from a trading page: one request to /api/radar/check, then the logos (only for a checked launch).
async function checkToken(token) {
  if (!TOKEN.test(token)) return { ok: false };
  token = token.toLowerCase();
  const hit = cache.get(token);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.result;
  let result = { ok: false };
  try {
    const r = await fetch(`${CHECK}?token=${token}`, { credentials: "omit", signal: AbortSignal.timeout(8000) });
    const res = r.ok ? (await r.json()).results?.[0] : null;
    if (res && res.token === token) {
      const o = res.original;
      const [logo, originalLogo] = res.status === "checked"
        ? await Promise.all([toDataUri(`${LOGO}?t=${token}`), o?.kind === "launch" && TOKEN.test(o.token || "") ? toDataUri(`${LOGO}?t=${o.token.toLowerCase()}`) : null])
        : [null, null];
      await remember({ key: token, found: res.status === "checked", status: res.status, call: res.call, label: res.label, original: o ? (o.ticker ? "$" + o.ticker : o.name || (o.x ? "@" + o.x : null)) : null, radarUrl: res.radarUrl });
      result = { ok: true, result: { ...res, logo, originalLogo } };
    }
  } catch { /* offline or the site is down: the page shows no card */ }
  cache.set(token, { at: Date.now(), ttl: result.ok ? TTL : FAIL_TTL, result });
  return result;
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return false;
  if (msg?.type === "check" && typeof msg.handle === "string") check(msg.handle).then(reply);
  else if (msg?.type === "token" && typeof msg.token === "string") checkToken(msg.token).then(reply);
  else return false;
  return true; // the answer comes later
});
