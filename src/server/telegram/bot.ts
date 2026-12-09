/**
 * One Telegram update in, one message out (update 29). Storage, the chain and sending are passed in, so it is tested
 * without them; the webhook route wires the real ones.
 */
import { kitFromStored } from "../../lib/design/kits.ts";
import { SAMPLE_KIT } from "../../lib/kit.ts";
import { esc, helpReply, parseAsk, textReply, txReply, type Reply } from "../../lib/telegram.ts";
import type { HubStore } from "../hub/service.ts";

export type ChatStore = { kitOf(chat: string): Promise<string | null>; setKit(chat: string, slug: string | null): Promise<void> };
export type BotDeps = {
  hubs: HubStore;
  chats: ChatStore;
  events: (tx: string) => Promise<{ sentence: string; mustRead: string }[]>;
  send: (method: "sendMessage", payload: Record<string, unknown>) => Promise<void>;
  allow?: (chat: string) => boolean;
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
