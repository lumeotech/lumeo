import assert from "node:assert/strict";
import test from "node:test";
import { hashKey, newOwnerKey } from "../src/lib/hub.ts";
import { claimRecord, pageRepo } from "../src/lib/chain-hub.ts";
import { kitFromStored } from "../src/lib/design/kits.ts";
import { formatById } from "../src/lib/formats.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";
import { planPosts } from "../src/lib/poster.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";
import { acceptRepoWrites, changeLine, claimFileUrl, githubOwners, plainTitle, projectName, repoOf, repoPosts } from "../src/lib/repo-posts.ts";
import { pushTick, pushesOf, type PushPage, type PushStore } from "../src/server/chain-hub/push.ts";
import { claim, type ProofDeps, type StoredProject } from "../src/server/chain-hub/service.ts";
import { readLink } from "../src/server/link-kit.ts";

const NOW = new Date("2026-12-14T12:00:00Z"), TOKEN = "0x" + "a1".repeat(20);
const commit = (sha: string, message: string, at = "2026-12-14T10:00:00Z") => ({ sha, html_url: `https://github.com/orbit/app/commit/${sha}`, commit: { message, author: { date: at }, committer: { date: at } } });
const answer = (v: unknown, status = 200) => new Response(typeof v === "string" ? v : JSON.stringify(v), { status });

test("a repo is named by owner/name or any link inside it, and other links are not repos", () => {
  for (const v of ["orbit/app", "github.com/orbit/app", "https://github.com/orbit/app.git", "https://www.github.com/orbit/app/tree/main/src?x=1"]) assert.equal(repoOf(v), "orbit/app", v);
  for (const v of ["orbit.xyz", "@orbit", "https://orbit.xyz/a/b", "github.com/orbit", "https://evil.com/github.com/orbit/app"]) assert.equal(repoOf(v), null, v);
});

test("commit titles lose the shorthand, chores are left out, and every sentence fits the parser", () => {
  assert.equal(plainTitle("feat(swap): route orders through v4 pools (#128)"), "Route orders through v4 pools");
  for (const t of ["chore: bump deps", "Merge pull request #4 from x/y", "fix typo", "docs: readme", "wip", "update lockfile for ci", "feat: x"]) assert.equal(plainTitle(t), null, t);
  for (const t of ["Route orders through v4 pools", "Faster swaps: quotes now come from three pools at once", `${"Long words here ".repeat(8)}end`, "Save 12.5% on gas, and settle in one block"]) {
    const line = changeLine(t, "Orbit");
    assert.ok(line.length <= 160 && parseAnnouncement(line).headline.length <= 60, line);
  }
  const ships = [{ id: "c1", slug: "o", kind: "commit" as const, title: "feat: save 12.5% on gas for every swap", ref: "abc1234", source: "orbit/app", url: "u", at: "2026-12-14T09:00:00Z" }, { id: "r1", slug: "o", kind: "release" as const, title: "v2.0.0", ref: "v2.0.0", source: "orbit/app", url: "u", at: "2026-12-14T10:00:00Z" }];
  assert.deepEqual(repoPosts(ships as unknown as Parameters<typeof repoPosts>[0], "Orbit").map((p) => p.text), ["Orbit v2.0.0 is out", "Save 12.5% on gas for every swap: New in Orbit"]);
  assert.equal(projectName("orbit/app", "# Orbit\n\nhi"), "Orbit");
  assert.equal(projectName("orbit/app", "# Welcome to the very long title of it"), "App");
});

test("a package tag names the package", () => {
  const s = { id: "r", slug: "o", kind: "release", title: "@orbit/sdk@1.2.0", ref: "@orbit/sdk@1.2.0", repo: "orbit/app", url: "u", at: "2026-12-14T10:00:00Z" };
  assert.equal(repoPosts([s] as unknown as Parameters<typeof repoPosts>[0], "Orbit")[0].text, "@orbit/sdk 1.2.0 is out");
});

test("an AI option with a figure the repo does not have is dropped", () => {
  const o = (headline: string, post: string) => ({ angle: "a", headline, support: null, post });
  const kept = acceptRepoWrites("Orbit saves 12.5% on gas", 60, [o("Save 12.5% on gas", "Swaps on Orbit cost 12.5% less gas."), o("Save 13% on gas", "Less gas."), o("Cheaper swaps", "Up to 10x cheaper."), o("Cheaper swaps", "See https://x.com"), o("Cheaper swaps!", "Yes")]);
  assert.deepEqual(kept.map((k) => k.headline), ["Save 12.5% on gas"]);
});

test("a GitHub link gives a kit from the repo's website, with its newest changes as posts", async () => {
  const f = (async (u: string) => {
    if (u === "https://api.github.com/repos/orbit/app") return answer({ full_name: "Orbit/app", description: "Swaps", homepage: "orbit.example", default_branch: "main" });
    if (u.includes("/releases")) return answer([]);
    if (u.includes("/commits")) return answer([commit("a".repeat(40), "feat: one click swaps on every chain")]);
    if (u.includes("raw.githubusercontent.com")) return answer("# Orbit");
    if (u.includes("orbit.example")) return new Response(`<html><head><title>Orbit</title><link rel="icon" href="/i.svg"></head><body></body></html>`.replace("/i.svg", "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>')), { headers: { "content-type": "text/html" } });
    return answer("", 404);
  }) as typeof fetch;
  const k = await readLink("https://github.com/orbit/app", { fetchImpl: f, resolve: async () => ["93.184.216.34"] });
  assert.equal(k.kind, "repo");
  assert.equal(k.repo?.posts[0].text, "One click swaps on every chain: New in Orbit");
  await assert.rejects(readLink("github.com/orbit", { fetchImpl: f }), /Add the repo's name/);
  await assert.rejects(readLink("github.com/orbit/gone", { fetchImpl: (async () => answer("", 404)) as typeof fetch }), /no public repo/);
});

test("claim by GitHub needs the website's one link and the file in the repo", async () => {
  const key = newOwnerKey(), hash = await hashKey(key), line = claimRecord(TOKEN, hash);
  const page = (): StoredProject => ({ token: TOKEN, status: "listed", name: "Orbit", symbol: "ORB", market: null, links: { website: "https://orbit-swap.xyz/", x: null }, launch: null, draft: null, claim: null, team: null, keyHash: null, belowSince: null, createdAt: "", updatedAt: "" });
  const run = async (home: string, file: string | null, repo = "orbit/app") => {
    let p = page();
    const deps = {
      store: { project: async () => p, saveProjects: async ([n]: StoredProject[]) => { p = n; } } as unknown as ProofDeps["store"],
      rpc: async () => [], now: () => NOW, wallet: null, resolve: async () => ["93.184.216.34"],
      fetch: (async (u: string) => (u === claimFileUrl("orbit/app") ? (file === null ? answer("", 404) : answer(file)) : u.startsWith("https://orbit-swap.xyz") ? answer(home) : answer("", 404))) as typeof fetch,
    } satisfies ProofDeps;
    return claim({ token: TOKEN, key, method: "github", repo }, deps);
  };
  const home = `<a href="https://github.com/Orbit/app">Code</a>`;
  const ok = await run(home, `${line}\n`);
  assert.ok(ok.ok && ok.project.claim?.method === "github" && pageRepo(ok.project) === "orbit/app");
  assert.equal((await run(home, null)).ok, false, "no file yet");
  assert.equal((await run(home, claimRecord(TOKEN, "0".repeat(64)))).ok, false, "someone else's key");
  assert.equal((await run("<p>no link</p>", line)).ok, false, "the website must name the account");
  assert.equal((await run(`${home}<a href="https://github.com/lib/ui">UI kit</a>`, line)).ok, false, "two accounts do not say whose the project is");
  assert.deepEqual(githubOwners(`${home} https://github.com/features/copilot`), ["orbit"]);
});

test("a new push on a claimed page changes its post and reaches the team's chat once", async () => {
  const state = new Map<string, string>(), sent: string[] = [], page: PushPage = { token: TOKEN, name: "Orbit", repo: "orbit/app", chat: "-1" };
  const store: PushStore = { getState: async (k) => state.get(k) ?? null, setState: async (k, v) => { state.set(k, v); }, setAlarm: async () => {}, pushPages: async () => [page] };
  let commits = [commit("a".repeat(40), "feat: one click swaps on every chain")], up = true, delivered = true;
  const d = {
    store, now: () => NOW, telegram: { token: "t", call: async (_m: string, p?: Record<string, unknown>) => { if (delivered) sent.push(String(p?.text)); return { ok: delivered }; } },
    fetch: (async (u: string) => (!up ? answer("", 500) : u.includes("/commits") ? answer(commits) : answer([]))) as typeof fetch,
  };
  await pushTick(d);
  assert.equal(sent.length, 0, "the first reading is quiet");
  commits = [commit("b".repeat(40), "feat: limit orders that <b>never</b> expire"), commit("c".repeat(40), "chore: bump deps"), ...commits];
  delivered = false; await pushTick(d);
  assert.match((await pushesOf(store, TOKEN, "orbit/app"))[0].text, /^One click/, "a message that did not arrive is tried again");
  delivered = true; await pushTick(d); await pushTick(d);
  assert.equal(sent.length, 1);
  assert.match(sent[0], /Limit orders that &lt;b&gt;never/);
  assert.ok(!sent[0].includes("bump"));
  assert.match((await pushesOf(store, TOKEN, "orbit/app"))[0].text, /^Limit orders/);
  up = false; await pushTick(d);
  assert.equal((await pushesOf(store, TOKEN, "orbit/app")).length, 2, "GitHub being down keeps what was read");
  assert.deepEqual(await pushesOf(store, TOKEN, "orbit/other"), []);
});

test("words too long for a post with a scene still get a poster without it", () => {
  const kit = kitFromStored({ ...STARTER_KITS[0], useExtra: true } as Parameters<typeof kitFromStored>[0]), p = parseAnnouncement("Type-check realpaths in denoFileSystemModules with honojs 4.13: New in Hono");
  const [first] = planPosts(kit, formatById("post-16x9")!, p, 1, { scene: "data:image/webp;base64,AA" });
  assert.ok(first?.pass && first.id.includes("poster"));
});
