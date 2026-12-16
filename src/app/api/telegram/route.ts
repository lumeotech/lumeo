import { allow } from "@/lib/rate";
import { answerText } from "@/lib/brand-check";
import { parseAsk, secretOk } from "@/lib/telegram";
import { checkBrand } from "@/server/chain-hub/brand-check";
import { pixelStore } from "@/server/pixels/store";
import { queue } from "@/server/pixels/service";
import { pointStore } from "@/server/points/store";
import { readProof } from "@/server/agent/proof";
import { chainStore } from "@/server/chain-hub/store";
import type { HubStore } from "@/server/hub/service";
import { chatKits, hubStores } from "@/server/hub/store";
import { connect, say, startCode, telegram, webhookSecret } from "@/server/telegram/alarm";
import { handleUpdate } from "@/server/telegram/bot";
import { guard, official } from "@/server/telegram/guard";
import { mayNeedGuard } from "@/lib/guard";
import { mostCopied, radarLine } from "@/lib/radar";
import { radarStore } from "@/server/radar/store";

/**
 * POST /api/telegram: the Telegram bot's webhook. On once TELEGRAM_BOT_TOKEN is a Worker secret. It connects a group to
 * Brand alarm (src/server/telegram/alarm.ts). Posts from a sentence or a transaction (update 29) stay off until
 * TELEGRAM_POSTS is "1". Every request must carry the secret in Telegram's header; once it matches the answer is always
 * 200, so a failed update is not retried in a loop. Neither the token nor a chat's messages are logged.
 */
export const maxDuration = 20;
const NO_HUBS: HubStore = { bySlug: async () => null, byDomain: async () => null, save: async () => {}, remove: async () => {} };

export async function POST(req: Request) {
  const bot = telegram();
  if (!bot) return new Response("The bot is not switched on.", { status: 503 });
  if (!secretOk(req.headers.get("x-telegram-bot-api-secret-token"), webhookSecret(bot.token))) return new Response("Forbidden", { status: 401 });
  const raw = await req.text();
  if (raw.length > 64_000) return new Response("ok");
  let update: { message?: { chat?: { id?: number | string; type?: string }; text?: unknown; caption?: unknown; message_id?: number; from?: { id?: number } } } | null;
  try { update = JSON.parse(raw); } catch { return new Response("ok"); }
  try {
    const m = update?.message, chat = m?.chat?.id == null ? null : String(m.chat.id), code = startCode(m?.text), store = chainStore();
    if (chat && code && store) {
      if (allow(`tg:${chat}`, 30, 600_000)) await connect(bot, store, chat, code, new Date());
      return new Response("ok");
    }
    // The guard reads every message in a group whose team connected Brand alarm and made the bot an admin.
    const group = m?.chat?.type === "group" || m?.chat?.type === "supergroup", said = typeof m?.text === "string" ? m.text : typeof m?.caption === "string" ? m.caption : "";
    if (chat && group && store && m?.message_id && mayNeedGuard(said) && !said.startsWith("/")) {
      if (await guard(bot, store, { chat, id: m.message_id, from: m.from?.id ?? null, text: said.slice(0, 4000) }, new Date())) return new Response("ok");
    }
    // In a group only commands get an answer: an admin bot sees every message.
    if (group && !said.startsWith("/")) return new Response("ok");
    // Scenes, wallpapers, intros, brand checks and points are on with the bot; posts from a sentence wait for TELEGRAM_POSTS.
    const kind = typeof m?.text === "string" ? parseAsk(m.text).kind : "none";
    if (process.env.TELEGRAM_POSTS !== "1" && !["pixels", "check", "points", "copied", "official"].includes(kind)) {
      if (chat && m?.chat?.type === "private" && allow(`tg:${chat}`, 5, 600_000)) await say(bot, chat, "I tell brands on Robinhood Chain when another token uses their name. Claim your brand page at lumeo.technology/hub/robinhood, then connect your Telegram group there.");
      return new Response("ok");
    }
    await handleUpdate(update, {
      hubs: hubStores()?.hubs ?? NO_HUBS,
      chats: chatKits(),
      events: async (tx) => (await readProof(tx)).proof.events,
      allow: (chat) => allow(`tg:${chat}`, 30, 600_000) && (kind !== "pixels" || allow(`tg-pixels:${chat}`, 6, 3_600_000)),
      pixels: pixelStore() ? (k, input, chat, replyTo) => queue(k, input, chat, replyTo, { store: pixelStore()! }) : undefined,
      check: async (q) => {
        // A contract the radar checked gets its verdict first: a group usually asks right after a launch shows up.
        const t = q.trim().toLowerCase(), seen = /^0x[0-9a-f]{40}$/.test(t) ? (await radarStore()?.find(t, 1).catch(() => []))?.[0] : undefined;
        const brand = answerText(await checkBrand(q, { store, fetch }));
        return seen ? `${radarLine(seen)}\n\n${brand}` : brand;
      },
      top: async () => (await pointStore()?.board(10)) ?? [],
      copied: async () => { const r = radarStore(); if (!r) throw new Error("no radar"); return mostCopied(await r.recent(1000, ["copycat", "lifted"]), new Date(Date.now() - 7 * 86_400_000).toISOString()); },
      official: store ? (q, c) => official(store, q, c) : undefined,
      send: async (method, payload) => {
        if (!(await bot.call(method, payload)).ok) console.warn(`telegram ${method} failed`);
      },
    });
  } catch {
    console.warn("telegram update failed");
  }
  return new Response("ok");
}
