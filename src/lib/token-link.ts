import { linksOf } from "./chain-hub.ts";

/**
 * A kit from a token's contract address, on any chain DEX Screener lists: the token's name, picture, website and X
 * account, read from its pairs. The website or X account is then read like any pasted link (src/server/link-kit.ts).
 * Pure: the fetch lives in the server.
 */

/** DEX Screener chain ids with the names people use. */
export const CHAIN_NAMES: Record<string, string> = {
  robinhood: "Robinhood Chain",
  base: "Base",
  bsc: "BNB Chain",
  solana: "Solana",
  ethereum: "Ethereum",
  arbitrum: "Arbitrum",
};
export const chainName = (id: string) => CHAIN_NAMES[id] ?? id.slice(0, 1).toUpperCase() + id.slice(1, 30);

/** The chains a token kit is counted under (the chain trial: Base, BNB Chain, Solana, and home); the rest is "other". */
export const COUNTED = ["robinhood", "base", "bsc", "solana"] as const;
export const countedChain = (id: string) => ((COUNTED as readonly string[]).includes(id) ? id : "other");

/** An EVM address (0x + 40 hex, lowercased) or a Solana mint (base58, 32 to 44 characters), or null. */
export function contractOf(input: string): string | null {
  const s = input.trim();
  if (/^0x[0-9a-fA-F]{40}$/.test(s)) return s.toLowerCase();
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return s;
  return null;
}

export type TokenFound = {
  chain: string;
  address: string;
  name: string;
  symbol: string;
  /** The token's picture and header on DEX Screener (https, their CDN). */
  image: string | null;
  header: string | null;
  website: string | null;
  x: string | null;
};

type Raw = Record<string, unknown>;
const s = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const https = (v: unknown) => { const u = s(v, 400); return /^https:\/\/[^\s"'<>]+$/.test(u) ? u : null; };
const same = (a: string, b: string) => (b.startsWith("0x") ? a.toLowerCase() === b : a === b);

/**
 * The token at `address` (as contractOf gives it) from DEX Screener's /latest/dex/tokens answer: the chain of its
 * deepest pair where it is the base token, and the picture and links found on any of its pairs on that chain. Null
 * when no pair lists it.
 */
export function tokenFromPairs(answer: unknown, address: string): TokenFound | null {
  const all = Array.isArray((answer as Raw)?.pairs) ? ((answer as Raw).pairs as Raw[]) : [];
  const pairs = all.filter((p) => p && same(s((p.baseToken as Raw)?.address, 60), address) && s(p.chainId, 30));
  if (!pairs.length) return null;
  const liq = (p: Raw) => Number((p.liquidity as Raw)?.usd) || 0;
  const best = pairs.reduce((a, b) => (liq(b) > liq(a) ? b : a));
  const chain = s(best.chainId, 30);
  const mine = pairs.filter((p) => p.chainId === chain);
  const info = (k: string) => mine.map((p) => https((p.info as Raw)?.[k])).find(Boolean) ?? null;
  const links = mine.map((p) => linksOf(p.info));
  const base = best.baseToken as Raw;
  return {
    chain, address: s(base.address, 60), name: s(base.name, 40) || s(base.symbol, 20), symbol: s(base.symbol, 20),
    image: info("imageUrl"), header: info("header"),
    website: links.map((l) => l.website).find(Boolean) ?? null, x: links.map((l) => l.x).find(Boolean) ?? null,
  };
}
