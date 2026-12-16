import assert from "node:assert/strict";
import { test } from "node:test";
import { NO_RECORD, type HubKit } from "../src/lib/hub.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import { esc, parseAsk, secretOk, textReply, txReply, visualUrl } from "../src/lib/telegram.ts";
import type { HubStore, StoredHub } from "../src/server/hub/service.ts";
import { handleUpdate, type BotDeps } from "../src/server/telegram/bot.ts";

const TX = "0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13";
const LOGO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const KIT: HubKit = { name: "Orbit", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"], useExtra: false, display: "display", body: "text", logo: { src: LOGO, aspect: 1, name: "o.png" } };

test("messages: commands (with or without the bot's name), transactions alone or in links, and plain words", () => {
  assert.deepEqual(parseAsk("/start"), { kind: "help" });
  assert.deepEqual(parseAsk("/help@LumeoBot"), { kind: "help" });
  assert.deepEqual(parseAsk("/kit orbit"), { kind: "kit", slug: "orbit" });
  assert.deepEqual(parseAsk("/kit@LumeoBot Orbit"), { kind: "kit", slug: "orbit" });
  assert.deepEqual(parseAsk("/kit https://lumeo.technology/b/orbit-labs"), { kind: "kit", slug: "orbit-labs" });
  assert.deepEqual(parseAsk("/kit"), { kind: "kit", slug: null });
  assert.deepEqual(parseAsk("/kit sample"), { kind: "kit", slug: "sample" });
  assert.deepEqual(parseAsk("/make Limit orders are here"), { kind: "text", text: "Limit orders are here" });
  assert.deepEqual(parseAsk("/make"), { kind: "help" });
  assert.deepEqual(parseAsk("/whatever"), { kind: "help" });
  assert.deepEqual(parseAsk(TX.toUpperCase().replace("0X", "0x")), { kind: "tx", tx: TX });
  assert.deepEqual(parseAsk(`https://robin.etherscan.io/tx/${TX}`), { kind: "tx", tx: TX });
  assert.deepEqual(parseAsk(`lumeo.technology/p/${TX}`), { kind: "tx", tx: TX });
  assert.equal(parseAsk(`We moved the treasury today, here is the transaction for everyone: ${TX}`).kind, "text");
  assert.deepEqual(parseAsk("   "), { kind: "none" });
  assert.deepEqual(parseAsk(undefined), { kind: "none" });
});

test("HTML is escaped, the webhook secret must match exactly", () => {
  assert.equal(esc("<b>a & b</b>"), "&lt;b&gt;a &amp; b&lt;/b&gt;");
  assert.ok(secretOk("s3cret-value", "s3cret-value"));
  assert.ok(!secretOk("s3cret-valuf", "s3cret-value"));
  assert.ok(!secretOk("s3cret", "s3cret-value"));
  assert.ok(!secretOk(null, "s3cret-value"));
  assert.ok(!secretOk("anything", undefined));
  assert.ok(!secretOk("", ""));
});

test("a sentence: checked in the kit, answered with the caption and a link that draws the visual", () => {
  const r = textReply(SAMPLE_KIT, "the Lumeo sample kit", null, "Limit orders are here: <set it once>, we fill it");
  assert.match(r.text, /passes the six checks/);
  assert.ok(r.text.includes("&lt;set it once&gt;"), "the words are escaped");
  assert.equal(r.buttons.length, 1);
  const u = new URL(r.buttons[0].url);
  assert.equal(u.origin + u.pathname, "https://lumeo.technology/v");
  assert.equal(u.searchParams.get("text"), "Limit orders are here: <set it once>, we fill it");
  assert.equal(u.searchParams.get("format"), "post-16x9");
  assert.equal(u.searchParams.get("hub"), null);
  const long = textReply(SAMPLE_KIT, "the Lumeo sample kit", null, "word ".repeat(70));
  assert.equal(long.buttons.length, 0);
  assert.match(long.text, /shorter/);
});

test("a transaction: the chain's sentence, the figure the image must read, the proof QR and the /p link", () => {
  const evs = [{ sentence: "1,250,000.75 ORBIT minted: new supply, on-chain on Robinhood Chain", mustRead: "1,250,000.75 ORBIT" }];
  const r = txReply(SAMPLE_KIT, "the Lumeo sample kit", "orbit", TX, evs);
  assert.match(r.text, /must read <b>1,250,000.75 ORBIT<\/b>/);
  assert.ok(r.text.includes(`https://lumeo.technology/p/${TX}`));
  const u = new URL(r.buttons[0].url);
  assert.equal(u.searchParams.get("tx"), TX);
  assert.equal(u.searchParams.get("hub"), "orbit");
  assert.equal(r.buttons[1].url, `https://lumeo.technology/p/${TX}`);
  assert.equal(txReply(SAMPLE_KIT, "k", null, TX, []).buttons.length, 0);
  assert.equal(visualUrl({ text: "a b", format: "square", hub: null }), "https://lumeo.technology/v?text=a+b&format=square");
});

function bot(over: Partial<BotDeps> = {}) {
  const now = new Date().toISOString();
  const orbit: StoredHub = { slug: "orbit", domain: "orbit.xyz", keyHash: "x", verifiedAt: now, updatedAt: now, name: "Orbit", tagline: "", kit: KIT, links: [], posts: [], remix: false, record: NO_RECORD };
  const hubs: HubStore = { bySlug: async (s) => (s === "orbit" ? orbit : null), byDomain: async () => null, save: async () => {}, remove: async () => {} };
  const kits = new Map<string, string>();
  const sent: Record<string, unknown>[] = [];
  const d: BotDeps = {
    hubs,
    chats: { kitOf: async (c) => kits.get(c) ?? null, setKit: async (c, s) => { if (s) kits.set(c, s); else kits.delete(c); } },
    events: async () => [{ sentence: "42 ORBIT minted: new supply, on-chain on Robinhood Chain", mustRead: "42 ORBIT" }],
    send: async (_m, p) => { sent.push(p); },
    ...over,
  };
  const say = (text: string, chat = 7) => handleUpdate({ message: { chat: { id: chat }, text, message_id: 3 } }, d);
  return { d, kits, sent, say };
}

test("a chat: help, /kit switches to a Hub's kit for that chat only, words and transactions use it", async () => {
  const b = bot();
  assert.match((await b.say("/start"))!.text, /sample kit/);
  assert.match((await b.say("/kit nope-nope"))!.text, /no Hub/);
  assert.match((await b.say("/kit orbit"))!.text, /Orbit's kit/);
  assert.equal(b.kits.get("7"), "orbit");
  const words = await b.say("Limit orders are here: set it once, we fill it");
  assert.match(words!.text, /Orbit's kit/);
  assert.equal(new URL(words!.buttons[0].url).searchParams.get("hub"), "orbit");
  assert.match((await b.say("Limit orders are here", 8))!.text, /sample kit/, "another chat keeps the sample kit");
  const tx = await b.say(TX);
  assert.match(tx!.text, /42 ORBIT/);
  assert.match((await b.say("/kit sample"))!.text, /sample kit/);
  assert.equal(b.kits.size, 0);

  const last = b.sent.at(-1)!;
  assert.equal(last.parse_mode, "HTML");
  assert.equal(last.chat_id, 7);
  assert.deepEqual(last.reply_parameters, { message_id: 3, allow_sending_without_reply: true });
  assert.ok(!JSON.stringify(b.sent).match(/bot\d+:/), "no token anywhere in what the bot sends");
});

test("a chat: the chain down, too many messages, and updates without text", async () => {
  const down = bot({ events: async () => { throw new Error("rpc"); } });
  assert.match((await down.say(TX))!.text, /could not be read/);
  const busy = bot({ allow: () => false });
  assert.match((await busy.say("hello there"))!.text, /a lot in a short time/);
  const quiet = bot();
  assert.equal(await handleUpdate({ message: { chat: { id: 1 }, sticker: {} } }, quiet.d), null);
  assert.equal(await handleUpdate({ edited_message: { chat: { id: 1 }, text: "x" } }, quiet.d), null);
  assert.equal(await handleUpdate(null, quiet.d), null);
  assert.equal(quiet.sent.length, 0);
});

test("pixel, check and points commands: queued with the chat's kit, a brand check in words, the top wallets", async () => {
  const asked: { kind: string; scene: string; name: string; chat: string; replyTo: number | null }[] = [];
  const b = bot({
    pixels: async (kind, input, chat, replyTo) => { asked.push({ kind, scene: input.scene, name: input.name, chat, replyTo }); return { queued: 2, sharers: 1 }; },
    check: async (q) => `Checked ${q}. <not html>`,
    top: async () => [{ wallet: "0x" + "a".repeat(40), total: 55, pixel: 5, watch: 50, taste: 0 }],
    copied: async () => [{ name: "Sotto <Market>", token: "0x" + "6".repeat(40), handle: null, copies: 2, last: "2026-12-16T00:00:00Z" }, { name: "@orbit", token: null, handle: "orbit", copies: 1, last: "2026-12-16T00:00:00Z" }],
  });
  await b.say("/kit orbit");
  assert.match((await b.say("/wall phone"))!.text, /Phone wallpaper<\/b> in <b>Orbit's kit/);
  assert.match((await b.say("/scene@LumeoBot"))!.text, /1 holder is drawing now, 2 jobs waiting/);
  assert.deepEqual(asked.map((a) => [a.kind, a.name, a.chat, a.replyTo]), [["phone", "Orbit", "7", 3], ["scene", "Orbit", "7", 3]]);
  assert.match(asked[0].scene, /^shader:/);
  assert.equal((await b.say("/check @orbit"))!.text, "Checked @orbit. &lt;not html&gt;");
  assert.match((await b.say("/points"))!.text, /1\. <code>0xaaaa…aaaa<\/code> 55/);
  const copied = (await b.say("/copied"))!.text;
  assert.match(copied, /1\. Sotto &lt;Market&gt;: 2 copies\n2\. @orbit: 1 copy/);
  const off = bot();
  assert.match((await off.say("/copied"))!.text, /not reachable/);
  assert.match((await off.say("/wall"))!.text, /not switched on/);
});
