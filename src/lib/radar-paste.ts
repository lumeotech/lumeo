/**
 * What a pasted question on /radar means when it is a contract or a link to a token page on a trading terminal that lists
 * Robinhood Chain (GMGN, Pons, Dexscreener). Pure. The browser extension reads the same addresses with its own copy of these
 * rules (extension/shared.js, parseTerminalUrl); tests/radar-paste.test.ts runs both over one table so they cannot drift.
 */
const CONTRACT = /^0x[0-9a-f]{40}$/i;
const SITES: { host: RegExp; path: RegExp; kind: "token" | "pair" }[] = [
  { host: /^(?:www\.)?gmgn\.ai$/i, path: /^\/robinhood\/token\/(0x[0-9a-f]{40})\/?$/i, kind: "token" },
  { host: /^(?:www\.)?ponsfamily\.com$/i, path: /^\/launchpad\/(0x[0-9a-f]{40})\/?$/i, kind: "token" },
  { host: /^(?:www\.)?dexscreener\.com$/i, path: /^\/robinhood\/(0x(?:[0-9a-f]{40}|[0-9a-f]{64}))\/?$/i, kind: "pair" },
];

export type Pasted = { token: string } | { pair: string };

/**
 * A bare contract, or a token page link from a supported terminal (with or without https://), as { token }. A Dexscreener link
 * only names the pool, so it comes back as { pair }: the contract is not in the address and is not guessed. Anything else is null.
 */
export function pasteOf(input: string): Pasted | null {
  const t = input.trim();
  if (CONTRACT.test(t)) return { token: t.toLowerCase() };
  if (!/^(?:https:\/\/)?[a-z0-9.-]+\.[a-z]{2,}\//i.test(t)) return null;
  let u: URL;
  try { u = new URL(/^https:\/\//i.test(t) ? t : "https://" + t); } catch { return null; }
  for (const s of SITES) {
    const m = s.host.test(u.hostname) && s.path.exec(u.pathname);
    if (m) return { [s.kind]: m[1].toLowerCase() } as Pasted;
  }
  return null;
}

/**
 * The question to ask the radar: the contract when a contract or a token link was pasted, else the text as typed. A pasted
 * Dexscreener link gives its pool address, which the radar finds nothing for, instead of going to the brand check as a link would.
 */
export function radarQuery(q: string): string {
  const p = pasteOf(q);
  return p ? ("token" in p ? p.token : p.pair) : q;
}
