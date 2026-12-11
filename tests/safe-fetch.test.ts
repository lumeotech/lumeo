import assert from "node:assert/strict";
import { test } from "node:test";
import { checkUrl, isPrivateIp, LinkError, safeFetch, USER_AGENT, type Resolve } from "../src/lib/safe-fetch.ts";

const publicDns: Resolve = async () => ["93.184.215.14"];
const opts = { maxBytes: 10_000, timeoutMs: 2000, accept: "text/html", resolve: publicDns };
const rejects = (p: Promise<unknown>, re: RegExp) => assert.rejects(p, (e: unknown) => e instanceof LinkError && re.test(e.message));

test("guard: private, loopback, link-local, metadata and reserved addresses are refused", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "198.18.0.1",
    "::1", "::", "fe80::1", "fc00::1", "fd12:3456::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "64:ff9b::a9fe:a9fe", "2002:7f00:1::", "2001:db8::1", "ff02::1", "fec0::1"]) {
    assert.equal(isPrivateIp(ip), true, ip);
  }
  for (const ip of ["93.184.215.14", "1.1.1.1", "172.32.0.1", "2606:4700::1111", "2a00:1450:4001::200e"]) assert.equal(isPrivateIp(ip), false, ip);
  assert.equal(isPrivateIp("not an ip"), true, "anything not understood is refused");
});

test("guard: only public http(s) links on default ports, without credentials", () => {
  assert.equal(checkUrl("example.com").toString(), "https://example.com/");
  assert.equal(checkUrl("http://example.com/a#b").toString(), "http://example.com/a");
  for (const bad of ["file:///etc/passwd", "ftp://example.com", "javascript:alert(1)", "data:text/html,hi", "gopher://example.com"]) assert.throws(() => checkUrl(bad), LinkError, bad);
  for (const bad of ["http://localhost", "http://127.0.0.1", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "http://[::ffff:169.254.169.254]/", "http://169.254.169.254/latest/meta-data",
    "http://metadata.google.internal/", "http://printer.local", "http://intranet", "https://user:pw@example.com", "https://example.com:8080", "http://10.0.0.1", "http://app.localhost"]) {
    assert.throws(() => checkUrl(bad), LinkError, bad);
  }
});

test("guard: a host that resolves to a private address is refused before any request", async () => {
  let fetched = 0;
  const f = (async () => { fetched++; return new Response("x"); }) as typeof fetch;
  await rejects(safeFetch("https://evil.example", { ...opts, fetchImpl: f, resolve: async () => ["93.184.215.14", "10.0.0.5"] }), /private/);
  await rejects(safeFetch("https://nowhere.example", { ...opts, fetchImpl: f, resolve: async () => [] }), /Could not find/);
  assert.equal(fetched, 0);
});

test("guard: every redirect is checked again, and at most three are followed", async () => {
  const hops = (to: string) => (async () => new Response(null, { status: 302, headers: { location: to } })) as unknown as typeof fetch;
  await rejects(safeFetch("https://example.com", { ...opts, fetchImpl: hops("http://169.254.169.254/latest/meta-data") }), /private/);
  await rejects(safeFetch("https://example.com", { ...opts, fetchImpl: hops("http://localhost:3000/") }), /public web|web ports/);
  // A redirect to a name that resolves privately.
  const resolve: Resolve = async (h) => (h === "inside.example" ? ["192.168.0.10"] : ["93.184.215.14"]);
  await rejects(safeFetch("https://example.com", { ...opts, resolve, fetchImpl: hops("https://inside.example/") }), /private/);
  let n = 0;
  const loop = (async () => new Response(null, { status: 301, headers: { location: `/hop${++n}` } })) as unknown as typeof fetch;
  await rejects(safeFetch("https://example.com", { ...opts, fetchImpl: loop }), /redirects too many/);
  assert.equal(n, 4, "the first request plus three redirects");
  let m = 0;
  const three = (async (u: string) => (++m <= 3 ? new Response(null, { status: 302, headers: { location: `/r${m}` } }) : new Response(`ok ${u}`))) as unknown as typeof fetch;
  const r = await safeFetch("https://example.com", { ...opts, fetchImpl: three });
  assert.equal(r.url.toString(), "https://example.com/r3");
});

test("guard: no cookies or credentials go out, and the request is a plain GET with redirects by hand", async () => {
  let seen: RequestInit | undefined;
  const f = (async (_u: string, init?: RequestInit) => { seen = init; return new Response("<html>", { headers: { "set-cookie": "a=b" } }); }) as unknown as typeof fetch;
  await safeFetch("https://example.com", { ...opts, fetchImpl: f });
  assert.equal(seen?.method, "GET");
  assert.equal(seen?.redirect, "manual");
  assert.deepEqual(Object.keys(seen?.headers as Record<string, string>).sort(), ["accept", "user-agent"]);
  assert.equal((seen?.headers as Record<string, string>)["user-agent"], USER_AGENT);
});

test("guard: bodies over the size limit are cut off, declared or streamed", async () => {
  const big = "x".repeat(20_000);
  await rejects(safeFetch("https://example.com", { ...opts, fetchImpl: (async () => new Response(big, { headers: { "content-length": "20000" } })) as unknown as typeof fetch }), /too large/);
  const stream = new ReadableStream({ start(c) { for (let i = 0; i < 30; i++) c.enqueue(new TextEncoder().encode("y".repeat(1000))); c.close(); } });
  await rejects(safeFetch("https://example.com", { ...opts, fetchImpl: (async () => new Response(stream)) as unknown as typeof fetch }), /too large/);
});

test("guard: a site that does not answer in time is given up on", async () => {
  const slow = ((_u: string, init?: RequestInit) => new Promise((_, rej) => init?.signal?.addEventListener("abort", () => rej(Object.assign(new Error("t"), { name: "TimeoutError" }))))) as unknown as typeof fetch;
  await rejects(safeFetch("https://example.com", { ...opts, timeoutMs: 50, fetchImpl: slow }), /too long/);
});
