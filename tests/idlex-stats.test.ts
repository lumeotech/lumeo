import assert from "node:assert/strict";
import { test } from "node:test";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { planCard } from "../src/lib/cards.ts";
import { formatById } from "../src/lib/formats.ts";
import { API_MARK, apiSources, IDLEX, idlexStatsSpec, parseStatus, PAYOUT_FIGURES, readIdlexLogs, siteSources, statusSources, SOURCES_URL, sourcesOf, TOPIC, totalsOf, type IdlexApi, type IdlexLog } from "../src/lib/idlex-stats.ts";
import { SAMPLE_KIT, type Kit } from "../src/lib/kit.ts";

const IDLEX_KIT: Kit = { ...SAMPLE_KIT, name: "Idlex", colors: [{ role: "ground", value: "#F6F7F4" }, { role: "accent", value: "#86CC23" }, { role: "text", value: "#0C0E0D" }, { role: "extra", value: "#4F7A00" }] };
const SIGS: Record<keyof typeof TOPIC, string> = {
  DepositedUsdg: "DepositedUsdg(address,uint256,uint256,uint256)", DepositedIdlex: "DepositedIdlex(address,uint256,uint256)",
  JobCharged: "JobCharged(uint64,address,address,uint256,uint256,uint256)", Settled: "Settled(uint64,uint256,uint256,uint256,uint256)",
  Credited: "Credited(uint64,bytes32,uint256,uint256,uint256)", Claimed: "Claimed(address,address,uint256)",
  Distributed: "Distributed(uint64,uint256,uint256)", Swapped: "Swapped(address,uint256,uint256)", Sealed: "Sealed(uint64,bytes32,uint32)",
};
const hex = (b: Uint8Array) => `0x${Buffer.from(b).toString("hex")}`;
const w = (v: bigint | number) => BigInt(v).toString(16).padStart(64, "0");
const E18 = 10n ** 18n;
let n = 0;
const log = (address: string, topic: string, block: number, indexed: (bigint | number)[], data: (bigint | number)[]): IdlexLog =>
  ({ address, blockNumber: `0x${block.toString(16)}`, logIndex: "0x0", transactionHash: `0x${(++n).toString(16).padStart(64, "0")}`, topics: [topic, ...indexed.map((v) => `0x${w(v)}`)], data: `0x${data.map(w).join("")}` });

const LOGS: IdlexLog[] = [
  log(IDLEX.ledger, TOPIC.Sealed, 100, [1], [0, 10]),
  log(IDLEX.ledger, TOPIC.Sealed, 200, [2], [0, 25]),
  log(IDLEX.ledger, TOPIC.Sealed, 300, [3], [0, 0]),
  log(IDLEX.rewards, TOPIC.Credited, 150, [7], [0, 1, 12, 1_000n * E18]),
  log(IDLEX.rewards, TOPIC.Credited, 250, [8], [0, 2, 30, 2_500n * E18 + E18 / 2n]),
  log(IDLEX.rewards, TOPIC.Claimed, 260, [1, 1], [900n * E18]),
  log(IDLEX.vault, TOPIC.Distributed, 210, [2], [5, 4_470_000_000_000_000_000n]),
  log(IDLEX.credits, TOPIC.DepositedUsdg, 120, [9], [5_000_000, 5_000_000, 0]),
  log(IDLEX.credits, TOPIC.Settled, 220, [2], [3, 300_000, 290_000, 0]),
  // another contract's Sealed-shaped log is not Idlex's
  log("0x00000000000000000000000000000000000000aa", TOPIC.Sealed, 400, [4], [0, 999]),
];
const API: IdlexApi = { state: { totals: { verified: "4672", nodes: "6" }, nodes: [{ online: true, caps: ["image:sd15"] }, { online: false, caps: [] }] }, checks: { models: [{ model: "sd15", verified: 2118 }] }, at: 1_765_500_000 };

test("idlex: topics are the keccak of the contracts' event signatures", () => {
  for (const [k, sig] of Object.entries(SIGS)) assert.equal(TOPIC[k as keyof typeof TOPIC], hex(keccak_256(new TextEncoder().encode(sig))), k);
});

test("idlex: totals sum each contract's own events, and keep the latest transaction", () => {
  const t = totalsOf(LOGS, { from: 1, to: 500 });
  assert.equal(t.seals.epochs, 3);
  assert.equal(t.seals.jobs, 35n);
  assert.deepEqual(t.seals.perEpoch.map((e) => e.count), [10, 25, 0]);
  assert.equal(t.seals.latest!.block, 300);
  assert.equal(t.credited.rounds, 2);
  assert.equal(t.credited.jobs, 42n);
  assert.equal(t.credited.amount, 3_500n * E18 + E18 / 2n);
  assert.equal(t.claimed.amount, 900n * E18);
  assert.equal(t.distributed.nvda, 4_470_000_000_000_000_000n);
  assert.equal(t.deposits.usdg, 5_000_000n);
  assert.equal(t.settled.jobs, 3n);
  assert.equal(t.settled.toVaultUsdg, 290_000n);
  assert.equal(t.charged.jobs, 0);
  assert.equal(t.charged.latest, null);
});

test("idlex: every figure has a source, and API figures say so", () => {
  const t = totalsOf(LOGS, { from: 1, to: 500 });
  const s = sourcesOf(t, API);
  for (const x of s) assert.match(x.link, /^https:\/\/(robin\.etherscan\.io\/(tx\/0x[0-9a-f]{64}|address\/0x[0-9a-f]{40}#events)|www\.idlex\.network\/api\/network\/(state|checks))$/, x.figure);
  assert.ok(s.filter((x) => x.kind === "Idlex API").every((x) => x.link.startsWith(IDLEX.api) && /from the Idlex API/.test(x.note)));
  assert.ok(s.filter((x) => x.kind === "onchain").every((x) => !x.link.includes("idlex.network")));
  assert.equal(s.find((x) => x.figure === "Jobs sealed in ProofLedger")!.value, "35");
  assert.equal(s.find((x) => x.figure === "$IDLEX credited to node owners")!.value, "3,500");
  assert.equal(s.find((x) => x.figure === "NVDA paid to $IDLEX holders")!.value, "4.47");
  assert.equal(s.find((x) => x.figure === "Nodes online")!.value, "1");
  // with no event at all, the link is the contract's events, never a made-up transaction
  const none = sourcesOf(totalsOf([], { from: 1, to: 2 }), API).find((x) => x.figure === "Jobs sealed in ProofLedger")!;
  assert.equal(none.link, `https://robin.etherscan.io/address/${IDLEX.ledger}#events`);
});

test("idlex: the stats card marks API tiles and passes the checks in every format", () => {
  const spec = idlexStatsSpec(totalsOf(LOGS, { from: 1, to: 500 }), API, 1_765_500_000);
  assert.equal(spec.hero, "35");
  assert.equal(spec.proof.qr, SOURCES_URL);
  assert.equal(spec.disclaimer, API_MARK);
  assert.deepEqual(spec.tiles!.filter((t) => t.typed).map((t) => t.label), ["Nodes online", "Verified jobs"]);
  assert.ok(!/audit|secure/i.test(JSON.stringify(spec)));
  for (const kit of [IDLEX_KIT, SAMPLE_KIT]) for (const id of ["post-16x9", "square", "story"] as const) {
    const ls = planCard(kit, formatById(id)!, spec);
    assert.ok(ls.some((l) => l.pass), `${kit.name} ${id}: ${ls.map((l) => l.checks.filter((c) => !c.pass).map((c) => c.detail).join(";")).join(" | ")}`);
  }
});

test("idlex: logs are read per contract in spans the RPC accepts", async () => {
  const asked: { address: string; from: number; to: number }[] = [];
  const call = async <T>(_m: string, p: unknown[]) => { const q = p[0] as { address: string; fromBlock: string; toBlock: string }; asked.push({ address: q.address, from: Number(q.fromBlock), to: Number(q.toBlock) }); return [] as T; };
  await readIdlexLogs({ from: 100, to: 12_000_099 }, call);
  assert.equal(asked.length, 4 * 3);
  assert.ok(asked.every((a) => typeof a.address === "string" && a.to - a.from < 10_000_000));
  assert.equal(asked.filter((a) => a.address === IDLEX.ledger).at(-1)!.to, 12_000_099);
});

test("idlex: the site leaves out every payout and deposit figure, and keeps the job counts", async () => {
  const s = sourcesOf(totalsOf(LOGS, { from: 1, to: 500 }), API);
  assert.deepEqual(s.slice(-apiSources(API).length), apiSources(API));
  const shown = siteSources(s);
  assert.equal(shown.length, s.length - PAYOUT_FIGURES.size);
  for (const x of shown) assert.doesNotMatch(x.figure, /\$IDLEX|NVDA|USDG/, x.figure);
  assert.ok(shown.some((x) => x.figure === "Jobs sealed in ProofLedger"));
  // the committed snapshot /idlex reads: every payout figure in it is a known name, so none slips through
  const { readFileSync } = await import("node:fs");
  const snap = JSON.parse(readFileSync("brand/x/idlex-collab/stats.json", "utf8")) as { sources: { figure: string }[] };
  for (const x of siteSources(snap.sources as never)) assert.doesNotMatch(x.figure, /\$IDLEX|NVDA|USDG/, x.figure);
});

test("idlex page: a collab, no job feed or Explorer links, NVDA to whitelisted wallets, no payout wording", async () => {
  const { readFileSync } = await import("node:fs");
  const page = readFileSync("src/app/idlex/page.tsx", "utf8");
  assert.match(page, /collab/);
  assert.doesNotMatch(page, /same team|separate|independent/i);
  // the owner decided: no public feed of jobs or receipts, no link to Idlex's /explorer or /proof
  assert.doesNotMatch(page, /explorer|\/proof|\/compute\/r\/|recent\.map|networkStatus\(\s*[2-9]/i);
  assert.match(page, /NVDA the way Idlex&apos;s Holder Vault does it, and shared between Lumeo&apos;s whitelisted wallets and \$LUMEO holders above a minimum\./);
  // no minimum, amount or pool size on the site
  assert.doesNotMatch(page, /minimum of|at least [0-9]|[0-9][0-9,]* \$LUMEO|[0-9][0-9,]* NVDA/i);
  for (const a of [IDLEX.vault, IDLEX.rewards, IDLEX.credits]) assert.ok(!page.toLowerCase().includes(a), a);
  assert.doesNotMatch(page, /\bAPY\b|\bAPR\b|per epoch|pool size|audit/i);
});

test("idlex status: read defensively, degraded kept as is, nothing made up", () => {
  const ok = parseStatus({ level: "degraded", gpus: { online: 1 }, jobs: { verified24h: 1695, waiting: 18 } });
  assert.deepEqual(ok, { level: "degraded", gpusOnline: 1, verified24h: 1695 });
  assert.deepEqual(statusSources(ok!).map((x) => [x.figure, x.value, x.link]), [
    ["GPU nodes online", "1", `${IDLEX.api}/status`], ["Jobs verified, last 24 hours", "1,695", `${IDLEX.api}/status`],
  ]);
  assert.ok(IDLEX.api.startsWith("https://www.idlex.network/"));
  for (const bad of [null, {}, { level: "ok" }, { level: "ok", gpus: { online: -1 }, jobs: { verified24h: 1 } }, { level: "ok", gpus: { online: "x" }, jobs: { verified24h: 1 } }]) assert.equal(parseStatus(bad), null);
});
