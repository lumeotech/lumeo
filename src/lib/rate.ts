/**
 * A small per-client limiter for the public routes. It lives in the function's memory, so it is best-effort (each warm
 * instance counts on its own); the model calls also have one daily budget for the whole deployment (ai-budget.ts),
 * which is what bounds the bill.
 *
 * A client is its IPv4 address or its IPv6 /64: one line or server holds a whole /64, so counting full IPv6 addresses
 * would never refuse anyone. When the table is full the least recently seen clients are dropped, never all of them,
 * so a sender who is being refused stays refused.
 */
const hits = new Map<string, number[]>();
export const MAX_CLIENTS = 20_000;

export function allow(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  hits.delete(key); // re-inserted below, so the Map's order is least recently seen first
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  for (const k of hits.keys()) {
    if (hits.size <= MAX_CLIENTS) break;
    hits.delete(k);
  }
  return true;
}

/** "2001:db8:1:2:a:b:c:d" → "2001:db8:1:2::/64"; IPv4 (also IPv4-mapped IPv6) as it is; null for anything else. */
export function clientKey(ip: string): string | null {
  const a = ip.trim().toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  const v4 = a.match(/^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (v4) return v4[1];
  if (!/^[0-9a-f:.]+$/.test(a) || !a.includes(":")) return null;
  const halves = a.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  if (tail.length && tail[tail.length - 1].includes(".")) tail.splice(-1, 1, "0", "0"); // embedded IPv4 = two groups
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...new Array(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  if (groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

export const clientIp = (h: Headers) => {
  const ip = h.get("cf-connecting-ip") || h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "";
  return clientKey(ip) ?? (ip ? ip.slice(0, 64) : "unknown");
};
