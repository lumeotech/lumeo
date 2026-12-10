import assert from "node:assert/strict";
import { test } from "node:test";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { createSiweMessage } from "viem/siwe";
import { addRecent, cleanData, mergeData, MESSAGE_TTL_MS, recentOf, SIGN_IN_STATEMENT, type AccountData } from "../src/lib/account.ts";
import { planLayouts } from "../src/lib/layout.ts";
import { formatById } from "../src/lib/formats.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";
import { issueNonce, sessionOf, signIn, signOut, type AccountStore, type SessionRow } from "../src/server/account/service.ts";

/** The store as plain maps (the routes use Neon; this is the same contract). */
function memStore(): AccountStore & { sessions: Map<string, SessionRow & { exp: number }> } {
  const nonces = new Map<string, number>(), accounts = new Map<string, string>(), sessions = new Map<string, SessionRow & { exp: number }>(), data = new Map<string, { data: unknown; updatedAt: number }>();
  return {
    sessions,
    putNonce: async (n, exp) => { nonces.set(n, exp); },
    takeNonce: async (n, now) => { const e = nonces.get(n); nonces.delete(n); return e !== undefined && e > now; },
    accountFor: async (w) => { if (!accounts.has(w)) accounts.set(w, `acc_${accounts.size + 1}`); return accounts.get(w)!; },
    putSession: async (h, id, exp) => { sessions.set(h, { accountId: id, wallet: [...accounts].find(([, v]) => v === id)![0], exp }); },
    session: async (h, now) => { const s = sessions.get(h); return s && s.exp > now ? { accountId: s.accountId, wallet: s.wallet } : null; },
    dropSession: async (h) => { sessions.delete(h); },
    data: async (id) => data.get(id) ?? null,
    putData: async (id, d, now) => { data.set(id, { data: d, updatedAt: now }); },
  };
}

const HOST = "lumeo.technology";
const wallet = privateKeyToAccount(generatePrivateKey());
const T0 = Date.parse("2026-12-11T10:00:00Z");

async function signed(nonce: string, o: Partial<Parameters<typeof createSiweMessage>[0]> = {}, signer = wallet) {
  const message = createSiweMessage({
    address: wallet.address, chainId: 1, domain: HOST, uri: `https://${HOST}/dashboard`, version: "1", nonce, statement: SIGN_IN_STATEMENT,
    issuedAt: new Date(T0), expirationTime: new Date(T0 + MESSAGE_TTL_MS), ...o,
  });
  return { message, signature: await signer.signMessage({ message }) };
}

test("a wallet signs in with a signed message; the session is a cookie token whose hash is all the server keeps", async () => {
  const store = memStore();
  const nonce = await issueNonce(store, T0);
  const r = await signIn(store, await signed(nonce), HOST, T0 + 5_000);
  assert.ok(r.ok);
  assert.equal(r.wallet, wallet.address.toLowerCase());
  assert.equal(r.expiresAt, T0 + 5_000 + 24 * 3_600_000);
  assert.ok(![...store.sessions.keys()].includes(r.token), "the token itself is never stored");
  assert.deepEqual(await sessionOf(store, r.token, T0 + 60_000), { accountId: "acc_1", wallet: wallet.address.toLowerCase() });
  assert.equal(await sessionOf(store, r.token, r.expiresAt + 1), null, "sessions end after a day");
  await signOut(store, r.token);
  assert.equal(await sessionOf(store, r.token, T0 + 60_000), null);
});

test("a nonce works once; a message for another site, other words, an old time or another signer is refused", async () => {
  const store = memStore();
  const n1 = await issueNonce(store, T0);
  const ok = await signed(n1);
  assert.ok((await signIn(store, ok, HOST, T0 + 1000)).ok);
  const again = await signIn(store, ok, HOST, T0 + 2000);
  assert.ok(!again.ok && again.status === 401, "replay");

  const refused = async (o: Parameters<typeof signed>[1], host = HOST, at = T0 + 1000, signer = wallet) => {
    const n = await issueNonce(store, T0);
    const r = await signIn(store, await signed(n, o, signer), host, at);
    assert.ok(!r.ok, JSON.stringify(o));
  };
  await refused({}, "evil.example");
  await refused({ domain: "evil.example" });
  await refused({ uri: "https://evil.example/" });
  await refused({ statement: "Approve unlimited spending" });
  await refused({}, HOST, T0 + MESSAGE_TTL_MS + 1);
  await refused({ expirationTime: new Date(T0 + 3_600_000) });
  await refused({}, HOST, T0 + 1000, privateKeyToAccount(generatePrivateKey()));
  const fake = await signIn(store, await signed("abcdefgh1234"), HOST, T0 + 1000);
  assert.ok(!fake.ok, "a nonce the server never issued");
  assert.ok(!(await signIn(store, { message: "hi", signature: "0x12" }, HOST, T0)).ok);
  assert.equal(await sessionOf(store, "not-a-token"), null);
});

test("account data is checked piece by piece, and two devices merge without duplicates", () => {
  const logo = { src: "/lumeo-icon.svg", aspect: 1, name: "x.svg" };
  const kit = { id: "kit_a", name: "Orbit", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"], useExtra: false, logo, display: "display", body: "text" };
  const d = cleanData({ kits: [kit, { colors: ["red"] }], templates: [{ v: 9 }], recent: [{ at: 5, file: "a.png", sha256: "zz" }], hubs: ["orbit", "Bad Slug!", "orbit"] }, logo);
  assert.equal(d.kits.length, 1);
  assert.equal(d.templates.length, 0);
  assert.equal(d.recent[0].sha256, null);
  assert.deepEqual(d.hubs, ["orbit"]);
  assert.deepEqual(cleanData("junk", logo), { kits: [], templates: [], recent: [], hubs: [] });

  const other: AccountData = { ...d, kits: [{ ...d.kits[0], id: "kit_other_device" }], hubs: ["demo"], recent: [{ ...d.recent[0], at: 9, file: "b.png" }] };
  const m = mergeData(d, other);
  assert.equal(m.kits.length, 1, "the same kit from two devices is one kit");
  assert.deepEqual(m.hubs, ["demo", "orbit"]);
  assert.deepEqual(m.recent.map((r) => r.file), ["b.png", "a.png"]);
});

test("a recent export keeps what identifies it, never the image", () => {
  const l = planLayouts(SAMPLE_KIT, formatById("post-16x9")!, parseAnnouncement("Weekend update: v2 is live"), 1)[0];
  const r = recentOf(l, { kind: "post", file: "update.png", kit: "Lumeo", sha256: "a".repeat(64) }, 1);
  assert.equal(r.text, "Weekend update · v2 is live");
  assert.equal(r.format, "post-16x9");
  assert.equal(Object.keys(r).includes("image"), false);
  const list = addRecent(addRecent([], r), { ...r, at: 2 });
  assert.equal(list.length, 1, "the same file downloaded twice is one entry");
});
