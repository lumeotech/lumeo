/**
 * One Telegram update in, one message out (update 29). Storage, the chain and sending are passed in, so it is tested
 * without them; the webhook route wires the real ones.
 */
import { kitFromStored } from "../../lib/design/kits.ts";
import { palette, SAMPLE_KIT } from "../../lib/kit.ts";
import { PIXEL_LABEL, type PixelInput, type PixelKind } from "../../lib/pixels.ts";
import type { Standing } from "../../lib/points.ts";
import type { Copied } from "../../lib/radar.ts";
import { shaderScene } from "../../lib/shader-scene.ts";
import { esc, helpReply, parseAsk, textReply, txReply, type Reply } from "../../lib/telegram.ts";
import type { HubStore } from "../hub/service.ts";

export type ChatStore = { kitOf(chat: string): Promise<string | null>; setKit(chat: string, slug: string | null): Promise<void> };
export type BotDeps = {
  hubs: HubStore;
  chats: ChatStore;
  events: (tx: string) => Promise<{ sentence: string; mustRead: string }[]>;
  send: (method: "sendMessage", payload: Record<string, unknown>) => Promise<void>;
  allow?: (chat: string) => boolean;
  /** Puts a drawing in the Pixel share queue; says how many jobs wait and how many holders draw. */
  pixels?: (kind: PixelKind, input: PixelInput, chat: string, replyTo: number | null) => Promise<{ queued: number; sharers: number }>;
  /** The brand check, as one paragraph of text. */
  check?: (q: string) => Promise<string>;
  top?: () => Promise<Standing[]>;
  /** The brands the radar saw copied most in the last 7 days. */
  copied?: () => Promise<Copied[]>;
  /** The official contract and links, from claimed Robinhood Chain pages; q null asks for the group's own brand. */
  official?: (q: string | null, chat: string) => Promise<Reply>;
};
type Update = { message?: { chat?: { id?: number | string }; text?: string; message_id?: number } };

const SAMPLE_NAME = "the Lumeo sample kit";

export async function handleUpdate(update: unknown, d: BotDeps): Promise<Reply | null> {
  const m = (update as Update)?.message;
  const chatId = m?.chat?.id;
  if (chatId == null || typeof m?.text !== "string") return null;
  const ask = parseAsk(m.text);
  if (ask.kind === "none") return null;
  const chat = String(chatId);
  let reply: Reply;
  if (d.allow && !d.allow(chat)) reply = { text: "That is a lot in a short time. Wait a few minutes, then send it again.", buttons: [] };
  else {
    const slug = await d.chats.kitOf(chat);
    const hub = slug ? await d.hubs.bySlug(slug) : null;
    const kit = hub ? kitFromStored(hub.kit) : SAMPLE_KIT;
    const kitName = hub ? `${hub.name}'s kit` : SAMPLE_NAME;
    const hubSlug = hub?.slug ?? null;
    if (ask.kind === "help") reply = helpReply(kitName);
    else if (ask.kind === "pixels") reply = await pixelsReply(ask.what, kit, hub?.name ?? "Lumeo", kitName, chat, m.message_id ?? null, d);
    else if (ask.kind === "check") {
      let text: string | null = null;
      try { text = d.check ? await d.check(ask.q) : null; } catch (e) { text = e instanceof Error && "status" in e && (e as { status: number }).status === 400 ? e.message : null; }
      reply = { text: text ? esc(text) : "The brand check is not reachable right now. Try again in a minute.", buttons: [{ text: "Report a copycat", url: "https://lumeo.technology/watch" }] };
    } else if (ask.kind === "points") {
      const top = d.top ? await d.top().catch(() => null) : null;
      reply = { text: top?.length ? ["<b>Who helps Lumeo most</b>", "", ...top.slice(0, 10).map((s, i) => `${i + 1}. <code>${s.wallet.slice(0, 6)}…${s.wallet.slice(-4)}</code> ${s.total.toLocaleString("en-US")}`)].join("\n") : "No points yet. Be first: lumeo.technology/points", buttons: [{ text: "How to help", url: "https://lumeo.technology/points" }] };
    }
    else if (ask.kind === "copied") {
      const top = d.copied ? await d.copied().catch(() => null) : null;
      reply = !top ? { text: "The radar is not reachable right now. Try again in a minute.", buttons: [] }
        : { text: top.length ? ["<b>Copied most this week</b>", "", ...top.map((c, i) => `${i + 1}. ${esc(c.name)}: ${c.copies} ${c.copies === 1 ? "copy" : "copies"}`), "", "Copies used the brand's name or wore its X picture. Check any contract with /check."].join("\n") : "No brand was copied this week.", buttons: [{ text: "See the radar", url: "https://lumeo.technology/radar" }] };
    }
    else if (ask.kind === "official") reply = (d.official ? await d.official(ask.q, chat).catch(() => null) : null) ?? { text: "Official links are not reachable right now. Try again in a minute.", buttons: [] };
    else if (ask.kind === "kit") {
      if (!ask.slug) reply = { text: `Kit now: <b>${esc(kitName)}</b>.${hub ? ` From the official Hub of ${esc(hub.domain)}.` : ""} Change it with <code>/kit name</code>, where name is the Hub at lumeo.technology/b/name.`, buttons: [] };
      else if (ask.slug === "sample") { await d.chats.setKit(chat, null); reply = { text: `Back to <b>${SAMPLE_NAME}</b>.`, buttons: [] }; }
      else {
        const h = await d.hubs.bySlug(ask.slug);
        if (!h) reply = { text: `There is no Hub at lumeo.technology/b/${esc(ask.slug)}. A project makes one at lumeo.technology/hub.`, buttons: [] };
        else { await d.chats.setKit(chat, h.slug); reply = { text: `Now using <b>${esc(h.name)}'s kit</b>, from the official Hub of ${esc(h.domain)}.`, buttons: [{ text: `${h.name}'s Hub`, url: `https://lumeo.technology/b/${h.slug}` }] }; }
      }
    } else if (ask.kind === "tx") {
      let evs: { sentence: string; mustRead: string }[] | null = null;
      try { evs = await d.events(ask.tx); } catch { /* answered below */ }
      reply = evs ? txReply(kit, kitName, hubSlug, ask.tx, evs) : { text: "Robinhood Chain could not be read right now. Send the transaction again in a minute.", buttons: [] };
    } else reply = textReply(kit, kitName, hubSlug, ask.text);
  }
  await d.send("sendMessage", {
    chat_id: chatId, text: reply.text, parse_mode: "HTML", link_preview_options: { is_disabled: true },
    ...(m.message_id ? { reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } } : {}),
    ...(reply.buttons.length ? { reply_markup: { inline_keyboard: reply.buttons.map((b) => [b]) } } : {}),
  });
  return reply;
}

async function pixelsReply(what: PixelKind, kit: ReturnType<typeof kitFromStored>, name: string, kitName: string, chat: string, replyTo: number | null, d: BotDeps): Promise<Reply> {
  if (!d.pixels) return { text: "Pixel share is not switched on yet.", buttons: [] };
  if (what === "intro" && !kit.logo.src) return { text: `<b>${esc(kitName)}</b> has no logo to make an intro of.`, buttons: [] };
  const colors = palette(kit), input: PixelInput = { kind: what, scene: shaderScene(colors, 0, kit.scene).src, colors, name, logo: what === "intro" ? kit.logo.src : null };
  const q = await d.pixels(what, input, chat, replyTo);
  return {
    text: [`Queued: <b>${PIXEL_LABEL[what]}</b> in <b>${esc(kitName)}</b>. A holder's browser draws it and the file comes here as a reply.`,
      q.sharers ? `${q.sharers} ${q.sharers === 1 ? "holder is" : "holders are"} drawing now, ${q.queued} ${q.queued === 1 ? "job" : "jobs"} waiting.` : "Nobody is drawing right now. If no holder picks it up in 4 minutes, a GPU node draws it instead (a logo intro gets a link to make it yourself)."].join("\n"),
    buttons: [{ text: "Lend your browser", url: "https://lumeo.technology/pixels" }],
  };
}
