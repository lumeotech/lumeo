import { AGENT_CHAIN, briefFor, cleanSymbol, txUrl, type ChainEvent } from "./agent.ts";

/**
 * Proof links. Every visual made from a Robinhood Chain transaction can carry a short proof line, and its post text
 * ends with a proof link, /p/<tx>. That page reads the transaction from the chain again and shows the figure as Lumeo
 * prints it, so anyone who sees the post can check the number against the chain without trusting the image.
 * Pure (no network); the reads live in src/server/agent/proof.ts.
 */

export const SITE = "https://lumeo.technology";

/**
 * The public past burn Lumeo uses for every demo: /try and Design open with it, /check draws it, and the sample
 * visuals in Lumeo's own posts carry its QR. A visitor who scans or drops one of those lands on this burn, so the
 * pages say it is the example instead of leaving them on a figure that is not theirs.
 */
export const EXAMPLE_TX = "0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13";
export const isExampleTx = (tx: string) => tx.trim().toLowerCase() === EXAMPLE_TX;
export const proofPath = (tx: string) => `/p/${tx.toLowerCase()}`;
export const proofUrl = (tx: string) => `${SITE}${proofPath(tx)}`;
/** A tx hash short enough for an image: 0x8181…bd13. */
export const shortTx = (tx: string) => `${tx.slice(0, 6)}…${tx.slice(-4)}`;
/** The line printed on a visual made from a transaction. It carries no figure of its own. */
export const proofLine = (tx: string) => `Checked on ${AGENT_CHAIN.name}: lumeo.technology/p/${shortTx(tx.toLowerCase())}`;
/** A post text with the proof link at the end, the way Lumeo copies it. */
export const withProofLink = (post: string, tx: string) => `${post.trim()}\n\nChecked on ${AGENT_CHAIN.name}: ${proofUrl(tx)}`;

/** One burn or mint as a proof page shows it. */
export type ProofEvent = {
  id: string;
  kind: ChainEvent["kind"];
  token: ChainEvent["token"];
  tx: string;
  block: number;
  logIndex: number;
  from: string;
  to: string;
  raw: string;
  /** Every decimal, as on chain. */
  exact: string;
  /** What the visual prints: the exact amount cut to two decimals, never rounded up. */
  figure: string;
  /** "91,435,455.49 LUMEO": the words the figure on an honest image must read. */
  mustRead: string;
  /** The studio sentence the agent writes for this event. */
  sentence: string;
  explorer: string;
};

export type Proof = { tx: string; block: number | null; time: number | null; events: ProofEvent[] };

export function proofEvent(e: ChainEvent): ProofEvent {
  const { figure, text } = briefFor(e);
  return {
    id: e.id, kind: e.kind, token: e.token, tx: e.tx, block: e.block, logIndex: e.logIndex, from: e.from, to: e.to, raw: e.raw, exact: e.exact,
    figure, mustRead: `${figure} ${cleanSymbol(e.token.symbol)}`, sentence: text, explorer: txUrl(e.tx),
  };
}

/** Where a figure came from, as a receipt records it. */
export type ChainSource = { chain: typeof AGENT_CHAIN.id; tx: string; block: number; token: string; exact: string };
export const sourceOf = (e: Pick<ProofEvent, "tx" | "block" | "token" | "exact">): ChainSource => ({ chain: AGENT_CHAIN.id, tx: e.tx, block: e.block, token: e.token.address, exact: e.exact });
