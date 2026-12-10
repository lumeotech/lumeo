import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { getContractAddress } from "viem";
import { commitsFromApi, commitsFromAtom, contractShip, figuresIn, releasesFromApi, releasesFromAtom, SHIP_ID, shipId, shipPost, type Ship } from "../src/lib/build-record.ts";
import { kitFromStored } from "../src/lib/design/kits.ts";
import { cleanContent, cleanRecord, hashKey, heyProblem, newOwnerKey, NO_RECORD, ownerRecord, repoName, txtMatches, type HubKit, type HubRecord } from "../src/lib/hub.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import { decideDraft, draftShip, listDrafts, publicRenders, refreshRecord, type Draft, type Gpu, type RecordDeps, type RecordState, type RecordStore } from "../src/server/hub/record.ts";
import { publish, update, type HubStore, type StoredHub } from "../src/server/hub/service.ts";

const LOGO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const KIT: HubKit = { name: "Orbit", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"], useExtra: false, display: "display", body: "text", logo: { src: LOGO, aspect: 1, name: "o.png" } };
const DEPLOYER = "0x1111111111111111111111111111111111111111";
const NOW = "2026-12-09T12:00:00.000Z";
const SHA = "a".repeat(40), SHA2 = "b".repeat(40);

test("record settings: repos as owner/name or GitHub links, a deployer address, a HEY page link only", () => {
  assert.equal(repoName("orbit-labs/app"), "orbit-labs/app");
  assert.equal(repoName("https://github.com/orbit-labs/app.git"), "orbit-labs/app");
  assert.equal(repoName("https://github.com/orbit-labs/app/"), "orbit-labs/app");
  for (const bad of ["orbit", "https://gitlab.com/a/b", "a/b/c", "-x/y", "a/.."]) assert.equal(repoName(bad), null, bad);
  assert.equal(heyProblem("https://heyresearch.xyz/projects/orbit"), null);
  assert.ok(heyProblem("http://heyresearch.xyz/p"));
  assert.ok(heyProblem("https://heyresearch.xyz.evil.example/p"));
  const r = cleanRecord({ repos: ["orbit-labs/app", "https://github.com/Orbit-Labs/App"], deployer: DEPLOYER.toUpperCase().replace("0X", "0x"), hey: "https://heyresearch.xyz/p/orbit", autopilot: true }) as HubRecord;
  assert.deepEqual(r, { repos: ["orbit-labs/app"], deployer: DEPLOYER, hey: "https://heyresearch.xyz/p/orbit", autopilot: true });
  assert.match(cleanRecord({ repos: ["a/b", "c/d", "e/f", "g/h", "i/j"] }) as string, /at most 4/);
  assert.match(cleanRecord({ deployer: "0x12" }) as string, /deployer/);
  assert.deepEqual(cleanRecord(undefined), NO_RECORD);
});

test("the owner record can name the deployer, and then must", async () => {
  const h = await hashKey(newOwnerKey());
  assert.equal(ownerRecord("orbit", h, DEPLOYER), `lumeo-hub=orbit;key=${h};deployer=${DEPLOYER}`);
  assert.ok(txtMatches([`"${ownerRecord("orbit", h, DEPLOYER)}"`], "orbit", h, DEPLOYER));
  assert.ok(!txtMatches([`"${ownerRecord("orbit", h)}"`], "orbit", h, DEPLOYER), "a record without the deployer does not vouch for it");
});

test("sources: GitHub API and Atom feeds become ships with stable ids and links", () => {
  assert.equal(shipId("orbit", "commit", SHA), shipId("orbit", "commit", SHA.toUpperCase()));
  assert.notEqual(shipId("orbit", "commit", SHA), shipId("orbit2", "commit", SHA));
  assert.match(shipId("orbit", "release", "x"), SHIP_ID);
  const rel = releasesFromApi([{ tag_name: "v1.4.0", name: "Limit orders", html_url: "https://github.com/o/app/releases/tag/v1.4.0", published_at: NOW }, { tag_name: "v2", draft: true, html_url: "x" }], "o/app", "orbit", NOW);
  assert.equal(rel.length, 1);
  assert.deepEqual({ ...rel[0], id: "" }, { id: "", slug: "orbit", kind: "release", repo: "o/app", ref: "v1.4.0", title: "Limit orders", url: "https://github.com/o/app/releases/tag/v1.4.0", at: NOW });
  const com = commitsFromApi([{ sha: SHA, commit: { message: "Add limit orders\n\nlong body", committer: { date: NOW } } }, { sha: "nope" }], "o/app", "orbit", NOW);
  assert.equal(com.length, 1);
  assert.equal(com[0].title, "Add limit orders");
  assert.equal(com[0].url, `https://github.com/o/app/commit/${SHA}`);
  const relAtom = releasesFromAtom(`<feed><entry><id>tag:github.com,2008:Repository/1/v1.4.0</id><updated>${NOW}</updated><link rel="alternate" type="text/html" href="https://github.com/o/app/releases/tag/v1.4.0"/><title>Limit orders &amp; more</title></entry><entry><link href="https://github.com/evil/x/releases/tag/v9"/><title>x</title></entry></feed>`, "o/app", "orbit", NOW);
  assert.equal(relAtom.length, 1);
  assert.equal(relAtom[0].title, "Limit orders & more");
  assert.equal(relAtom[0].id, rel[0].id, "the same release has the same id from either source");
  const comAtom = commitsFromAtom(`<feed><entry><id>tag:github.com,2008:Grit::Commit/${SHA}</id><link href="https://github.com/o/app/commit/${SHA}"/><title>Add limit orders</title><updated>${NOW}</updated></entry></feed>`, "o/app", "orbit", NOW);
  assert.equal(comAtom[0].id, com[0].id);
});

test("posts for ships: pass the six checks in the kit, and carry only the source's own figures", () => {
  const kit = kitFromStored(KIT);
  const ships: Ship[] = [
    releasesFromApi([{ tag_name: "v1.4.0", name: "Limit orders", html_url: "https://github.com/o/app/releases/tag/v1.4.0" }], "o/app", "orbit", NOW)[0],
    commitsFromApi([{ sha: SHA, commit: { message: "Cut swap gas by 18%" } }], "o/app", "orbit", NOW)[0],
    contractShip("orbit", "0x2222222222222222222222222222222222222222", NOW),
  ];
  for (const s of ships) {
    const p = shipPost("Orbit", s, kit);
    assert.ok(p, s.kind);
    const source = ["Orbit", s.ref, s.title, s.url, s.repo ?? ""].join(" ");
    for (const n of figuresIn(p!.caption)) assert.ok(source.includes(n), `${s.kind}: ${n} is not from the source`);
    for (const n of figuresIn(p!.headline)) assert.ok(source.includes(n), `${s.kind}: ${n} in the headline is not from the source`);
  }
  assert.match(shipPost("Orbit", ships[0], SAMPLE_KIT)!.caption, /^Orbit v1\.4\.0 is out: Limit orders\.\n\nRelease notes: https:\/\/github\.com/);
});

function world(record: Partial<HubRecord> = {}, gpuMode: "mock" | "live" = "mock") {
  const key = newOwnerKey();
  const hubs = new Map<string, StoredHub>();
  const hubStore: HubStore = { bySlug: async (s) => hubs.get(s) ?? null, byDomain: async () => null, save: async (h) => { hubs.set(h.slug, h); }, remove: async () => {} };
  const states = new Map<string, RecordState>(), claims = new Map<string, number>();
  const ships = new Map<string, Ship>(), drafts = new Map<string, Draft>();
  let gpuJobs = 0;
  const store: RecordStore = {
    state: async (s) => states.get(s) ?? null,
    claim: async (s, now, ttl) => { const c = claims.get(s); if (c && now.getTime() - c < ttl) return false; claims.set(s, now.getTime()); return true; },
    setState: async (s, v) => { states.set(s, v); },
    addShips: async (list) => list.filter((x) => !ships.has(x.id) && ships.set(x.id, x)),
    ships: async (s, n) => [...ships.values()].filter((x) => x.slug === s).slice(0, n),
    addDraft: async (dr) => { drafts.set(dr.id, structuredClone(dr)); if (dr.gpu.mode === "live") gpuJobs++; },
    drafts: async (s, n) => [...drafts.values()].filter((x) => x.slug === s).slice(0, n).map((x) => structuredClone(x)),
    updateDraft: async (id, p) => { const x = drafts.get(id)!; Object.assign(x, p); },
    removeDraft: async (id) => { drafts.delete(id); },
    gpuToday: async () => gpuJobs,
  };
  const gh = { releases: [] as unknown[], commits: [] as unknown[], limited: false, calls: [] as string[] };
  const fakeFetch = (async (url: string | URL) => {
    const u = String(url);
    gh.calls.push(u);
    if (u.startsWith("https://api.github.com/")) {
      if (gh.limited) return new Response("{}", { status: 403 });
      return new Response(JSON.stringify(u.includes("/releases") ? gh.releases : gh.commits), { status: 200 });
    }
    if (u.endsWith("/releases.atom")) return new Response(`<feed><entry><link href="https://github.com/o/app/releases/tag/v0.9.0"/><title>Beta</title><updated>${NOW}</updated></entry></feed>`, { status: 200 });
    if (u.endsWith("/commits.atom")) return new Response("<feed></feed>", { status: 200 });
    return new Response("no", { status: 404 });
  }) as typeof fetch;
  const chain = { nonce: 0, code: new Set<string>() };
  const rpc: RecordDeps["rpc"] = async (calls) => calls.map((c) => c.method === "eth_getTransactionCount" ? "0x" + chain.nonce.toString(16) : chain.code.has(String(c.params[0]).toLowerCase()) ? "0x6080" : "0x");
  const out = new Uint8Array([1, 2, 3, 4]);
  const jobs = new Map<string, string>();
  const gpu: Gpu = {
    mode: gpuMode,
    submit: async () => { const job = "0x" + String(jobs.size + 1).padStart(64, "0"); jobs.set(job, "queued"); return { job, status: "queued" }; },
    job: async (id) => ({ status: jobs.get(id) ?? "failed", outputUrl: jobs.get(id) === "verified" ? "https://gpu.invalid/api/network/outputs/x.png" : null }),
    output: async () => out,
  };
  let clock = Date.parse(NOW);
  const d: RecordDeps = { hubs: hubStore, store, fetch: fakeFetch, rpc, gpu, now: () => new Date(clock) };
  const hub: StoredHub = { slug: "orbit", domain: "orbit.xyz", keyHash: "", verifiedAt: NOW, updatedAt: NOW, name: "Orbit", tagline: "", kit: KIT, links: [], posts: [], remix: false, record: { ...NO_RECORD, repos: ["o/app"], autopilot: true, ...record } };
  hubs.set("orbit", hub);
  return { key, hub, d, gh, chain, jobs, ships, drafts, out, tick: (ms: number) => { clock += ms; }, setKey: async () => { hub.keyHash = await hashKey(key); } };
}

test("refresh: the first read fills the record without drafts; later releases and contracts become drafts", async () => {
  const w = world({ deployer: DEPLOYER });
  w.gh.releases = [{ tag_name: "v1.3.0", name: "Swaps", html_url: "https://github.com/o/app/releases/tag/v1.3.0" }];
  w.gh.commits = [{ sha: SHA, commit: { message: "Fix the chart" } }];
  const c0 = getContractAddress({ from: DEPLOYER, nonce: 0n }), c2 = getContractAddress({ from: DEPLOYER, nonce: 2n });
  w.chain.nonce = 3;
  w.chain.code.add(c0.toLowerCase()).add(c2.toLowerCase());
  const first = await refreshRecord(w.hub, w.d);
  assert.equal(first.refreshed, true);
  assert.deepEqual(first.added.map((s) => s.kind).sort(), ["commit", "contract", "contract", "release"]);
  assert.ok(first.added.some((s) => s.ref === c2.toLowerCase()));
  assert.equal(first.drafted, 0, "history is not news");

  assert.equal((await refreshRecord(w.hub, w.d)).refreshed, false, "not again within 15 minutes");
  w.tick(16 * 60_000);
  w.gh.releases = [{ tag_name: "v1.4.0", name: "Limit orders", html_url: "https://github.com/o/app/releases/tag/v1.4.0" }, ...w.gh.releases];
  w.gh.commits = [{ sha: SHA2, commit: { message: "Tidy" } }, ...w.gh.commits];
  const c3 = getContractAddress({ from: DEPLOYER, nonce: 3n });
  w.chain.nonce = 4;
  w.chain.code.add(c3.toLowerCase());
  const second = await refreshRecord(w.hub, w.d);
  assert.deepEqual(second.added.map((s) => s.kind).sort(), ["commit", "contract", "release"]);
  assert.equal(second.drafted, 2, "the release and the contract, not the commit");
  const drafts = [...w.drafts.values()];
  assert.ok(drafts.every((x) => x.gpu.mode === "mock" && x.status === "new"));
  assert.ok(drafts.some((x) => x.sourceUrl === "https://github.com/o/app/releases/tag/v1.4.0"));
  assert.ok(!w.d.rpc.toString().includes("eth_getLogs"));
});

test("refresh: GitHub's hourly limit falls back to the public feeds; Autopilot off makes no drafts", async () => {
  const w = world({ autopilot: false });
  w.gh.limited = true;
  const r = await refreshRecord(w.hub, w.d);
  assert.equal(r.added[0]?.ref, "v0.9.0");
  assert.ok(w.gh.calls.some((u) => u.endsWith("/releases.atom")));
  w.tick(16 * 60_000);
  w.gh.limited = false;
  w.gh.releases = [{ tag_name: "v1.0.0", html_url: "https://github.com/o/app/releases/tag/v1.0.0" }];
  assert.equal((await refreshRecord(w.hub, w.d)).drafted, 0);
  const none = world({ repos: [] });
  assert.equal((await refreshRecord(none.hub, none.d)).refreshed, false, "no sources, nothing to read");
});

test("drafts: GPU nodes when live (a few a day), the verified output's hash, owner-only actions", async () => {
  const w = world({}, "live");
  await w.setKey();
  await refreshRecord(w.hub, w.d);
  w.tick(16 * 60_000);
  w.gh.releases = [1, 2, 3, 4, 5].map((i) => ({ tag_name: `v1.${i}.0`, html_url: `https://github.com/o/app/releases/tag/v1.${i}.0` }));
  assert.equal((await refreshRecord(w.hub, w.d)).drafted, 3);
  const live = [...w.drafts.values()].filter((x) => x.gpu.mode === "live");
  assert.equal(live.length, 3);

  assert.equal((await listDrafts("orbit", newOwnerKey(), w.d) as { status: number }).status, 403);
  w.jobs.set(live[0].gpu.job!, "verified");
  const listed = await listDrafts("orbit", w.key, w.d);
  assert.ok(listed.ok);
  const done = listed.ok ? listed.drafts.find((x) => x.id === live[0].id)! : null;
  assert.equal(done!.gpu.outputHash, createHash("sha256").update(w.out).digest("hex"));
  const renders = publicRenders(listed.ok ? listed.drafts : []);
  assert.deepEqual(Object.keys(renders), [live[0].shipId]);

  const commit = [...w.ships.values()].find((s) => s.kind === "commit") ?? null;
  assert.equal(commit, null, "no commits in this world");
  const rest = [...w.ships.values()].filter((s) => !live.some((x) => x.shipId === s.id));
  assert.equal(rest.length, 2, "three drafts per refresh at most");
  const fourth = await draftShip("orbit", w.key, rest[0].id, w.d);
  assert.equal(fourth.ok && fourth.draft.gpu.mode, "live");
  const fifth = await draftShip("orbit", w.key, rest[1].id, w.d);
  assert.equal(fifth.ok && fifth.draft.gpu.mode, "mock", "past the daily GPU allowance the background is drawn");
  assert.equal((await draftShip("orbit", w.key, rest[0].id, w.d) as { status: number }).status, 409);

  assert.ok((await decideDraft("orbit", w.key, live[1].id, "done", w.d)).ok);
  assert.equal(w.drafts.get(live[1].id)!.status, "done");
  assert.ok((await decideDraft("orbit", w.key, live[2].id, "delete", w.d)).ok);
  assert.ok(!w.drafts.has(live[2].id));
  assert.equal((await decideDraft("orbit", newOwnerKey(), live[1].id, "delete", w.d) as { status: number }).status, 403);
});

test("publish and update: a deployer comes only with a domain record that names it", async () => {
  const rows = new Map<string, StoredHub>();
  const store: HubStore = { bySlug: async (s) => rows.get(s) ?? null, byDomain: async (site) => [...rows.values()].find((h) => h.domain === site || h.domain.endsWith(`.${site}`)) ?? null, save: async (h) => { rows.set(h.slug, structuredClone(h)); }, remove: async () => {} };
  const txt = new Map<string, string>();
  const f = (async (url: string | URL) => {
    const u = new URL(String(url));
    const v = txt.get(u.searchParams.get("name") ?? "");
    return u.hostname === "cloudflare-dns.com" ? new Response(JSON.stringify({ Answer: v ? [{ type: 16, data: `"${v}"` }] : [] })) : new Response("", { status: 404 });
  }) as typeof fetch;
  const deps = { store, fetch: f, events: async () => [] };
  const key = newOwnerKey(), h = await hashKey(key);
  const content = (record: Partial<HubRecord>) => ({ name: "Orbit", kit: KIT, links: [], posts: [], record: { repos: ["o/app"], ...record } });
  assert.equal(typeof cleanContent(content({})), "object");
  txt.set("_lumeo.orbit.xyz", ownerRecord("orbit", h));
  assert.equal((await publish({ slug: "orbit", domain: "orbit.xyz", key, content: content({ deployer: DEPLOYER }) }, deps) as { status: number }).status, 403);
  assert.ok((await publish({ slug: "orbit", domain: "orbit.xyz", key, content: content({}) }, deps)).ok);
  assert.equal((await update({ slug: "orbit", key, content: content({ deployer: DEPLOYER }) }, deps) as { status: number }).status, 403, "the key alone cannot add a deployer");
  txt.set("_lumeo.orbit.xyz", ownerRecord("orbit", h, DEPLOYER));
  assert.ok((await publish({ slug: "orbit", domain: "orbit.xyz", key, content: content({ deployer: DEPLOYER }) }, deps)).ok);
  assert.equal(rows.get("orbit")!.record.deployer, DEPLOYER);
  assert.ok((await update({ slug: "orbit", key, content: content({ deployer: DEPLOYER, autopilot: true }) }, deps)).ok, "keeping the same deployer is fine");
});
