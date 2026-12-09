import { allow } from "@/lib/rate";
import { secretOk } from "@/lib/telegram";
import { readProof } from "@/server/agent/proof";
import type { HubStore } from "@/server/hub/service";
import { chatKits, hubStores } from "@/server/hub/store";
import { handleUpdate } from "@/server/telegram/bot";

/**
 * POST /api/telegram — the Telegram bot's webhook (update 29). Off until the owner sets TELEGRAM_BOT_TOKEN and
 * TELEGRAM_WEBHOOK_SECRET as Worker secrets and points the bot's webhook here with that secret; every request must
 * carry it in Telegram's secret header. Always answers 200 to Telegram once the secret matches, so a failed update is
 * not retried in a loop. Neither the token nor a chat's messages are logged.
 */
export const maxDuration = 20;
const NO_HUBS: HubStore = { bySlug: async () => null, byDomain: async () => null, save: async () => {}, remove: async () => {} };

export async function POST(req: Request) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!token || !secret) return new Response("The bot is not switched on.", { status: 503 });
  if (!secretOk(req.headers.get("x-telegram-bot-api-secret-token"), secret)) return new Response("Forbidden", { status: 401 });
  const raw = await req.text();
  if (raw.length > 64_000) return new Response("ok");
  let update: unknown;
  try { update = JSON.parse(raw); } catch { return new Response("ok"); }
  try {
    await handleUpdate(update, {
      hubs: hubStores()?.hubs ?? NO_HUBS,
      chats: chatKits(),
      events: async (tx) => (await readProof(tx)).proof.events,
      allow: (chat) => allow(`tg:${chat}`, 30, 600_000),
      send: async (method, payload) => {
        const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(8000) });
        if (!r.ok) console.warn(`telegram ${method} failed: ${r.status}`);
      },
    });
  } catch {
    console.warn("telegram update failed");
  }
  return new Response("ok");
}
