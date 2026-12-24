import assert from "node:assert/strict";
import { test } from "node:test";
import { lookAlikes, lookUp, lookUpAll, MAX_NAMES, readDomain, twinsCsv, type Domain, type Found } from "../src/lib/twins.ts";

const dom = (s: string) => readDomain(s) as Domain;
const of = (s: string) => lookAlikes(dom(s));

test("twins: reads the domain out of what people paste", () => {
  for (const s of ["example.com", " Example.COM. ", "https://www.example.com/a?b=c#d", "http://user@example.com:8080/x", "hello@example.com", "app.example.com"]) assert.equal(dom(s).full, "example.com", s);
  assert.deepEqual(dom("shop.example.co.uk"), { name: "example", ending: "co.uk", full: "example.co.uk" });
  assert.equal(dom("bücher.de").full, "xn--bcher-kva.de");
});

test("twins: turns away what is not a domain", () => {
  for (const s of ["", "example", "co.uk", "192.168.1.1", "exa mple", "-bad.com", "a..com", "http://", "under_score.com", `${"a".repeat(64)}.com`]) assert.ok("error" in readDomain(s), s);
});

test("twins: makes the look-alikes people fall for, with no repeats and never the domain itself", () => {
  const all = of("lumeo.technology"), names = new Set(all.map((t) => t.domain));
  for (const n of ["lurneo.technology", "iumeo.technology", "1umeo.technology", "lume0.technology", "lmueo.technology", "lumeoo.technology", "lueo.technology", "lumeo-claim.technology", "lumeoairdrop.technology", "lumeosupport.technology", "lumeo.com", "lumeo.app"]) assert.ok(names.has(n), n);
  assert.equal(names.size, all.length);
  assert.ok(!names.has("lumeo.technology"));
});

test("twins: letters from another alphabet show as people see them and are asked for in their xn-- form", () => {
  const t = of("apple.com").find((x) => x.shown === "\u0430pple.com")!;
  assert.equal(t.domain, "xn--pple-43d.com");
  assert.equal(t.kind, "script");
  // every letter of "cocoa" has a Cyrillic double, so the whole name does
  assert.ok(of("cocoa.com").some((x) => x.shown === "\u0441\u043e\u0441\u043e\u0430.com"));
  for (const x of of("apple.com")) assert.match(x.domain, /^[a-z0-9.-]+$/);
});

test("twins: at most 150, closest first, with every kind still in", () => {
  const all = of("averylongbrandnamewithletters.com");
  assert.ok(all.length <= MAX_NAMES && all.length > 120, String(all.length));
  assert.ok(all.every((t, i) => !i || t.far >= all[i - 1].far));
  assert.deepEqual([...new Set(all.map((t) => t.kind))].sort(), ["doubled", "dropped", "ending", "hyphen", "looks", "plural", "script", "swapped", "typo", "word"]);
  assert.ok(of("x.com").length > 20);
  assert.ok(of("bücher.de").every((t) => t.kind === "ending"));
});

type Zone = Record<string, { NS?: string[]; A?: string[]; MX?: string[]; status?: number }>;
/** A resolver for a made-up zone; `down` names hosts that fail in the given way. */
const dns = (zone: Zone, down: Record<string, number | "throw"> = {}, log: string[] = []) => (async (url: string) => {
  const u = new URL(url), n = u.searchParams.get("name")!, t = u.searchParams.get("type") as "NS";
  log.push(`${u.host} ${n} ${t}`);
  const d = down[u.host];
  if (d === "throw") throw new TypeError("Failed to fetch");
  if (d) return new Response("", { status: d });
  const z = zone[n], id = { NS: 2, A: 1, MX: 15 }[t];
  return Response.json(z ? { Status: z.status ?? 0, Answer: z[t]?.map((data) => ({ type: id, data })) } : { Status: 3 });
}) as unknown as typeof fetch;

test("twins: tells exists, mail and not found apart", async () => {
  const get = dns({ "a.test": { NS: ["ns1."], A: ["192.0.2.1"], MX: ["10 mx.a.test."] }, "b.test": { NS: ["ns1."], MX: ["0 ."] }, "c.test": {} });
  assert.deepEqual(await lookUp("a.test", get), { state: "exists", web: true, mail: true });
  assert.deepEqual(await lookUp("b.test", get), { state: "exists", web: false, mail: false });
  assert.deepEqual(await lookUp("nope.test", get), { state: "none" });
  assert.deepEqual(await lookUp("c.test", get), { state: "unknown" });
});

test("twins: a resolver that fails is never read as not found", async () => {
  const zone: Zone = { "a.test": { NS: ["ns1."], A: ["192.0.2.1"] }, "broken.test": { status: 2 } };
  for (const bad of [429, 500, "throw"] as const) {
    assert.equal((await lookUp("a.test", dns(zone, { "cloudflare-dns.com": bad }), undefined, 0)).state, "exists");
    assert.deepEqual(await lookUp("nope.test", dns(zone, { "cloudflare-dns.com": bad, "dns.google": bad }), undefined, 0), { state: "unknown" });
  }
  assert.deepEqual(await lookUp("broken.test", dns(zone), undefined, 0), { state: "unknown" });
});

test("twins: every name gets one answer, only a few are asked at once, and stopping stops", async () => {
  let open = 0, most = 0;
  const base = dns({}), get = (async (u: string) => { most = Math.max(most, ++open); await new Promise((r) => setTimeout(r, 1)); open--; return base(u); }) as typeof fetch;
  const names = of("example.com").map((t) => t.domain), got = new Map<string, Found>();
  await lookUpAll(names, (n, f) => { assert.ok(!got.has(n)); got.set(n, f); }, { get, atOnce: 6 });
  assert.equal(got.size, names.length);
  assert.ok(most <= 6, String(most));
  const stop = new AbortController();
  let n = 0;
  await lookUpAll(names, () => { if (++n === 5) stop.abort(); }, { get, signal: stop.signal });
  assert.equal(n, 5);
});

test("twins: the CSV has a line per name and says what was not checked", () => {
  const [a, b] = of("example.com"), csv = twinsCsv([{ ...a, state: "exists", mail: true, web: false }, b]).trim().split("\r\n");
  assert.equal(csv.length, 3);
  assert.ok(csv[1].startsWith(a.domain) && csv[1].endsWith("Exists,yes,no"));
  assert.ok(csv[2].endsWith("Not checked,,"));
});
