/**
 * Brand alarm in Telegram. A team opens a link from its brand page, picks a group, and Telegram hands the bot the code in
 * that link: that is how Lumeo learns which chat to send to. The code is signed, names the page and its owner key, and
 * runs out after an hour. The one secret is TELEGRAM_BOT_TOKEN: the signature and the webhook's own secret come from it.
 */
import { createHmac } from "node:crypto";
import { helloMessage } from "../../lib/brand-alarm.ts";
import { SITE } from "../../lib/proof.ts";
import { secretOk } from "../../lib/telegram.ts";
import type { ChainStore } from "../chain-hub/service.ts";

/** `movedTo`: the group became a supergroup and has a new id. `gone`: the chat is deleted, or the bot may not write there. */
export type Sent = { ok: boolean; result?: unknown; movedTo?: string; gone?: boolean };
export type Telegram = { token: string; call: (method: string, payload?: Record<string, unknown>) => Promise<Sent> };

/** The bot, or null when no token is set. The token is part of the address, so a failed call never says why in a log. */
export function telegram(token = process.env.TELEGRAM_BOT_TOKEN?.trim(), f: typeof fetch = fetch): Telegram | null {
  if (!token) return null;
  return {
    token,
    call: async (method, payload = {}) => {
      try {
        const r = await f(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(8000) });
        const j = (await r.json().catch(() => ({}))) as { ok?: boolean; result?: unknown; description?: string; parameters?: { migrate_to_chat_id?: number } };
        const movedTo = j.parameters?.migrate_to_chat_id;
        return { ok: r.ok && !!j.ok, result: j.result, ...(movedTo ? { movedTo: String(movedTo) } : {}), gone: r.status === 403 || (r.status === 400 && !movedTo && /chat not found|rights|deactivated/i.test(j.description ?? "")) };
      } catch { return { ok: false }; }
    },
  };
}

const sign = (token: string, what: string) => createHmac("sha256", token).update(`lumeo ${what}`).digest();
/** What Telegram must send with every update to /api/telegram. */
export const webhookSecret = (token: string) => sign(token, "webhook").toString("hex");

const HOUR = 3600;
const proof = (t: string, page: { token: string; keyHash: string | null }, until: number) => sign(t, `alarm ${page.token} ${until} ${page.keyHash}`).subarray(0, 12);
/** 20 bytes of contract, 4 of time, 12 of signature: 48 characters, and a Telegram link takes 64. */
export function alarmCode(t: string, page: { token: string; keyHash: string | null }, now: Date): string {
  const until = Math.floor(now.getTime() / 1000) + HOUR, time = Buffer.alloc(4);
  time.writeUInt32BE(until);
  return Buffer.concat([Buffer.from(page.token.slice(2), "hex"), time, proof(t, page, until)]).toString("base64url");
}
/** The code in "/start code", which Telegram writes as "/start@TheBot code" in a group. */
export const startCode = (text: unknown): string | null => /^\/start(?:@\w+)?\s+([\w-]{48})$/.exec(typeof text === "string" ? text.trim() : "")?.[1] ?? null;

let botName: string | null = null;
/** Points the bot at this site, once per server, and gives its name; null when Telegram did not answer. The timed job calls it too, so a new bot answers within half an hour. */
export async function readyBot(t: Telegram): Promise<string | null> {
  if (!botName) {
    const me = await t.call("getMe"), name = (me.result as { username?: string } | undefined)?.username;
    if (!me.ok || !name || !(await t.call("setWebhook", { url: `${SITE}/api/telegram`, secret_token: webhookSecret(t.token), allowed_updates: ["message"] })).ok) return null;
    botName = name;
  }
  return botName;
}
/** The link a team opens, or null when Telegram did not answer. */
export async function alarmLink(t: Telegram, page: { token: string; keyHash: string | null }, now: Date): Promise<string | null> {
  const name = await readyBot(t);
  return name && `https://t.me/${name}?startgroup=${alarmCode(t.token, page, now)}`;
}

/** Sends one alarm message. Link previews off. */
export const say = (t: Telegram, chat: string, text: string) => t.call("sendMessage", { chat_id: chat, text, parse_mode: "HTML", link_preview_options: { is_disabled: true } });

/** Someone opened the link and picked this chat: switch the alarm on and say so there. */
export async function connect(t: Telegram, store: Pick<ChainStore, "project" | "alarmOn" | "setAlarm">, chat: string, code: string, now: Date): Promise<void> {
  const raw = Buffer.from(code, "base64url"), token = "0x" + raw.subarray(0, 20).toString("hex"), until = raw.readUInt32BE(20);
  const page = await store.project(token);
  const ok = !!page && page.status !== "removed" && !!page.keyHash && until * 1000 > now.getTime() && secretOk(raw.subarray(24).toString("hex"), proof(t.token, page, until).toString("hex"));
  if (!ok) { await say(t, chat, "This link has run out. Open your brand page on lumeo.technology and connect Telegram again."); return; }
  // Everyone in the group can read the code, so it can't move an alarm that is on.
  if (await store.alarmOn(token)) { await say(t, chat, "This alarm is already on. To move it, turn it off on your brand page first."); return; }
  await store.setAlarm(token, chat);
  if (!(await say(t, chat, helloMessage(page.team?.name ?? page.name))).ok) await store.setAlarm(token, null);
}
