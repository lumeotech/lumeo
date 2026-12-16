import assert from "node:assert/strict";
import { test } from "node:test";
import type { ChainProject } from "../src/lib/chain-hub.ts";
import { officialReply, reportTime, verdict, weekKey, weekText } from "../src/lib/guard.ts";
import { parseAsk } from "../src/lib/telegram.ts";
import type { Telegram } from "../src/server/telegram/alarm.ts";
import { guard, guardKey, official, sendWeek } from "../src/server/telegram/guard.ts";

const TOKEN = "0x" + "a".repeat(40), COPY = "0x" + "b".repeat(40), OTHER = "0x" + "c".repeat(40);
const brand = { token: TOKEN, name: "Orbit", website: "https://orbit.xyz" };
const project = (claimed: boolean): ChainProject => ({
  token: TOKEN, status: "listed", name: "Orbit", symbol: "ORB", market: null, links: { website: "https://orbit.xyz", x: "orbitxyz" }, launch: null, draft: null,
  claim: claimed ? { method: "dns", subject: "orbit.xyz", at: "2026-12-01T00:00:00Z" } : null, team: null, belowSince: null, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z",
});

test("the guard removes a copycat's contract and look-alike sites, nothing else", () => {
  const alikes = new Set([COPY]);
  assert.deepEqual(verdict(`new CA ${COPY} buy now`, brand, alikes), { why: "token", what: COPY });
  assert.equal(verdict(`CA ${TOKEN}`, brand, alikes), null, "the brand's own contract");
  assert.equal(verdict(`USDC is ${OTHER}`, brand, alikes), null, "a contract that copies nobody");
  assert.deepEqual(verdict("claim at https://orbit-airdrop.com/now", brand, alikes), { why: "link", what: "orbit-airdrop.com" });
  assert.deepEqual(verdict("go to 0rbit-claim.io", brand, alikes), { why: "link", what: "0rbit-claim.io" }, "a 0 for an o");
  assert.equal(verdict("docs at https://docs.orbit.xyz and orbit.xyz", brand, alikes), null, "its own site and subdomains");
  assert.equal(verdict("see x.com/orbitxyz and dexscreener.com/robinhood/orbit", brand, alikes), null, "platform pages");
  assert.equal(verdict("gm, google.com is down", brand, alikes), null);
  assert.equal(verdict("orbit-fake.com", { ...brand, name: "Orb" }, alikes), null, "names under 4 letters match too much");
});

test("/official names links only for a claimed page", () => {
  assert.deepEqual(parseAsk("/official $ORB"), { kind: "official", q: "$ORB" });
  assert.deepEqual(parseAsk("/official@LumeoBot"), { kind: "official", q: null });
  const yes = officialReply(project(true), 2, "$ORB");
  assert.match(yes.text, new RegExp(`<code>${TOKEN}</code>`));
  assert.match(yes.text, /a DNS record on orbit\.xyz/);
  assert.match(yes.text, /2 other tokens use this name or ticker\. None of them is official\./);
  const no = officialReply(project(false), 0, "$ORB");
  assert.doesNotMatch(no.text, /0x/);
  assert.match(no.text, /can't say which links are official/);
  assert.match(officialReply(null, 0, "<b>").text, /&lt;b&gt;/);
});

function fakes() {
  const state = new Map<string, string>(), calls: { method: string; payload: Record<string, unknown> }[] = [];
  let member = "member";
  const store = {
    brandOfChat: async (c: string) => (c === "-100" ? TOKEN : null),
    alarmChats: async () => [{ token: TOKEN, name: "Orbit", chat: "-100" }],
    project: async (t: string) => (t === TOKEN ? { ...project(true), keyHash: null } : null),
    projects: async (ts: string[]) => ts.filter((t) => t === TOKEN).map(() => ({ ...project(true), keyHash: null })),
    alikesOf: async () => [{ token: COPY, name: "Orbit Inu", symbol: "ORB", why: [], openedAt: null, foundAt: new Date().toISOString(), live: null }],
    tokensOfX: async (x: string) => (x === "orbitxyz" ? [TOKEN] : []),
    tokensOfSymbol: async (y: string) => (y === "ORB" ? [TOKEN] : []),
    getState: async (k: string) => state.get(k) ?? null,
    setState: async (k: string, v: string) => { state.set(k, v); },
  };
  const bot: Telegram = { token: "t", call: async (method, payload = {}) => { calls.push({ method, payload }); return { ok: true, result: method === "getChatMember" ? { status: member } : true }; } };
  return { store, bot, calls, state, admin: () => { member = "administrator"; } };
}

test("the guard deletes, says why and counts; admins and other groups are left alone", async () => {
  const f = fakes(), now = new Date("2026-12-15T10:00:00Z");
  assert.equal(await guard(f.bot, f.store, { chat: "-100", id: 7, from: 1, text: `CA ${COPY}` }, now), true);
  assert.deepEqual(f.calls.map((c) => c.method), ["getChatMember", "deleteMessage", "sendMessage"]);
  assert.match(String(f.calls[2].payload.text), new RegExp(TOKEN));
  assert.equal(f.state.get(guardKey("-100", now)), "1");
  assert.equal(await guard(f.bot, f.store, { chat: "-200", id: 8, from: 1, text: `CA ${COPY}` }, now), false, "no Brand alarm in that group");
  f.admin();
  assert.equal(await guard(f.bot, f.store, { chat: "-100", id: 9, from: 2, text: `CA ${COPY}` }, now), false, "an admin's message stays");
});

test("/official finds the page by ticker, account, contract or the group itself", async () => {
  const f = fakes();
  for (const q of ["$ORB", "ORB", "@orbitxyz", TOKEN, null]) assert.match((await official(f.store, q, "-100")).text, /Official links|official links/, String(q));
  assert.match((await official(f.store, "$NOPE", "-100")).text, /knows no Robinhood Chain project/);
  assert.match((await official(f.store, null, "-300")).text, /Send it with a contract/);
});

test("the Monday message goes once a week to each group", async () => {
  const f = fakes(), now = new Date("2026-12-14T14:05:00Z");
  assert.equal(reportTime(now), true);
  assert.equal(reportTime(new Date("2026-12-14T13:00:00Z")), false);
  assert.equal(weekKey(now), "2026-W51");
  assert.equal(weekKey(new Date("2027-01-01T00:00:00Z")), "2026-W53");
  const d = { store: f.store, bot: f.bot, drawn: async () => 12, top: async () => [{ wallet: "0x" + "d".repeat(40), total: 40, pixel: 40, watch: 0, taste: 0 }] };
  assert.equal(await sendWeek(d, now), 1);
  assert.equal(await sendWeek(d, now), 0, "already sent this week");
  const text = String(f.calls.at(-1)!.payload.text);
  assert.match(text, /Orbit's week on Lumeo/);
  assert.match(text, /New tokens using the name: <b>1<\/b>/);
  assert.match(text, /Pictures holders drew for brands: <b>12<\/b>/);
  assert.match(weekText({ name: "X", alikes: [], removed: 0, drawn: 0, top: [] }), /No new token used the name this week/);
  const withRadar = weekText({ name: "X", alikes: [], removed: 0, drawn: 0, top: [], radar: { official: 4, lifted: 2, copycat: 3, unclear: 40 } });
  assert.match(withRadar, /Launches flagged: <b>5<\/b> \(2 borrowed logo, 3 copycat\)/);
  assert.match(withRadar, /Marked Official: <b>4<\/b>/);
  assert.doesNotMatch(weekText({ name: "X", alikes: [], removed: 0, drawn: 0, top: [] }), /Copycat radar/);
});
