/**
 * The Telegram bot (update 29), as pure functions: what a message asks for and what the bot answers. The webhook
 * (src/app/api/telegram) only verifies Telegram's secret header, reads the chain and the chat's kit, and sends.
 *
 * On Workers Free the bot does not draw the PNG itself (rasterizing text costs far more than the 10 ms of CPU a
 * request gets): it checks the words against the kit with the six checks (well under 1 ms) and answers with the
 * caption and a link that draws the visual in the browser, ready to download. Sending the image as a photo needs a
 * server-side renderer, which needs Workers Paid.
 */
import { isTxHash } from "./agent.ts";
import { fittingFormat as fitIn } from "./fit.ts";
import type { FormatId } from "./formats.ts";
import type { Kit } from "./kit.ts";
import type { PixelKind } from "./pixels.ts";
import { proofLine, proofUrl, SITE } from "./proof.ts";

export type Ask =
  | { kind: "help" }
  | { kind: "kit"; slug: string | null } // null: show the current kit; "sample": back to the sample kit
  | { kind: "tx"; tx: string }
  | { kind: "text"; text: string }
  | { kind: "pixels"; what: PixelKind }
  | { kind: "check"; q: string }
  | { kind: "points" }
  | { kind: "copied" }
  | { kind: "official"; q: string | null }
  | { kind: "none" };

export type Reply = { text: string; buttons: { text: string; url: string }[] };


/** Reads one message. Commands may carry the bot's name (/kit@SomeBot orbit); /make says it in groups. */
export function parseAsk(raw: string | undefined): Ask {
  const text = (raw ?? "").trim();
  if (!text) return { kind: "none" };
  const cmd = /^\/([a-z]+)(?:@\w+)?(?:\s+([\s\S]*))?$/i.exec(text);
  if (cmd) {
    const name = cmd[1].toLowerCase(), arg = (cmd[2] ?? "").trim();
    if (name === "start" || name === "help") return { kind: "help" };
    if (name === "kit") return { kind: "kit", slug: arg ? arg.toLowerCase().replace(/^.*\/b\//, "").replace(/[^a-z0-9-]/g, "") || null : null };
    if (name === "make") return arg ? parseAsk(arg) : { kind: "help" };
    if (name === "scene") return { kind: "pixels", what: "scene" };
    if (name === "wall" || name === "wallpaper") return { kind: "pixels", what: /phone|mobile|hp/i.test(arg) ? "phone" : "desktop" };
    if (name === "intro") return { kind: "pixels", what: "intro" };
    if (name === "check") return arg ? { kind: "check", q: arg.slice(0, 300) } : { kind: "help" };
    if (name === "points" || name === "top") return { kind: "points" };
    if (name === "copied" || name === "copies") return { kind: "copied" };
    if (name === "official") return { kind: "official", q: arg.trim().split(/\s+/)[0]?.slice(0, 80) || null };
    return { kind: "help" };
  }
  const tx = /0x[0-9a-fA-F]{64}/.exec(text)?.[0];
  // A hash alone, or in a link (an explorer's or a /p page): a transaction. A hash inside a longer sentence: words.
  if (tx && isTxHash(tx) && text.replace(/https?:\/\/\S+/g, "").replace(tx, "").trim().length < 30) return { kind: "tx", tx: tx.toLowerCase() };
  return { kind: "text", text: text.replace(/\s+/g, " ").slice(0, 400) };
}

/** Escapes text for Telegram's HTML parse mode. */
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The address that draws the visual in the browser: the kit (a Hub's or the sample), the words, the format, the tx. */
export function visualUrl(v: { text: string; format: FormatId; hub: string | null; tx?: string | null }): string {
  const q = new URLSearchParams({ text: v.text, format: v.format });
  if (v.hub) q.set("hub", v.hub);
  if (v.tx) q.set("tx", v.tx);
  return `${SITE}/v?${q.toString()}`;
}

/** The first format, of the ones the bot tries, where the words pass all six checks in the kit. */
export function fittingFormat(kit: Kit, text: string, tx: string | null): FormatId | null {
  return fitIn(kit, text, tx ? { line: proofLine(tx), qr: proofUrl(tx) } : null);
}

const FORMAT_NAME: Record<string, string> = { "post-16x9": "a 16:9 post", square: "a square post", "x-banner": "an X banner" };

export function helpReply(kitName: string): Reply {
  return {
    text: [
      "<b>Lumeo</b> turns what happened into an on-brand visual, checked, with proof.",
      "",
      "• Send a sentence, like <i>Limit orders are here: set it once, we fill it</i>",
      "• Or paste a Robinhood Chain transaction hash: the figure comes from the chain, with a proof QR and a /p link.",
      "• <code>/kit orbit</code> uses the kit of the Hub at lumeo.technology/b/orbit; <code>/kit sample</code> goes back to the sample kit.",
      "• In groups, use <code>/make your sentence</code>.",
      "• <code>/scene</code>, <code>/wall</code>, <code>/wall phone</code> or <code>/intro</code>: the kit's scene, a wallpaper or a 3-second logo intro, drawn by a holder's browser and sent here.",
      "• <code>/check @account</code> (or a post, website or contract): whose brand it is, and for a new launch's contract the copycat radar's verdict. <code>/copied</code>: the brands copied most this week. <code>/points</code>: who helps Lumeo most.",
      "• <code>/official $TICKER</code> (or a contract or @account): the contract and links a project's team has proven are theirs.",
      "",
      `Kit now: <b>${esc(kitName)}</b>.`,
    ].join("\n"),
    buttons: [{ text: "Make your Hub", url: `${SITE}/hub` }],
  };
}

/** A sentence: checked against the kit; the answer is the caption and the link to the visual. */
export function textReply(kit: Kit, kitName: string, hub: string | null, text: string): Reply {
  const format = fittingFormat(kit, text, null);
  if (!format) return { text: `That does not pass the six checks in <b>${esc(kitName)}</b>, even as a banner: make it shorter (one line, a short headline before a colon works best).`, buttons: [] };
  return {
    text: [`Ready in <b>${esc(kitName)}</b> as ${FORMAT_NAME[format]}: passes the six checks.`, "", "<b>Caption</b>", esc(text)].join("\n"),
    buttons: [{ text: "Open the visual (download PNG)", url: visualUrl({ text, format, hub }) }],
  };
}

/** A transaction: its exact figure from the chain, the proof QR on the visual and the /p link in the caption. */
export function txReply(kit: Kit, kitName: string, hub: string | null, tx: string, events: { sentence: string; mustRead: string }[]): Reply {
  if (!events.length) return { text: "Lumeo found no mint or burn in that transaction on Robinhood Chain. Send a sentence instead, or another transaction.", buttons: [] };
  const e = events[0];
  const format = fittingFormat(kit, e.sentence, tx);
  if (!format) return { text: `That transaction's line does not fit the six checks in <b>${esc(kitName)}</b>. Try /kit sample.`, buttons: [] };
  const link = proofUrl(tx);
  return {
    text: [
      `Ready in <b>${esc(kitName)}</b> as ${FORMAT_NAME[format]}, with the proof QR. The visual must read <b>${esc(e.mustRead)}</b>.`,
      events.length > 1 ? `(${events.length} events in this transaction: this is the first.)` : "",
      "",
      "<b>Caption</b>",
      `${esc(e.sentence)}`,
      "",
      `Check it on the chain: ${link}`,
    ].filter((l, i, a) => l || a[i - 1] !== "").join("\n"),
    buttons: [{ text: "Open the visual (download PNG)", url: visualUrl({ text: e.sentence, format, hub, tx }) }, { text: "Proof page", url: link }],
  };
}

/** Telegram's secret header, compared in constant time. */
export function secretOk(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header || header.length !== secret.length) return false;
  let diff = 0;
  for (let i = 0; i < secret.length; i++) diff |= header.charCodeAt(i) ^ secret.charCodeAt(i);
  return diff === 0;
}
