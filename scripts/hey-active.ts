// Which Robinhood Chain projects are shipping right now, read from HEY Research Lab's free API: candidates for a
// "your logo in 3D" demo. Prints a Markdown table: ships HEY counted in the last 14 days, the latest one, the token
// and its Lumeo Hub page. At most 25 requests a run (HEY allows 120 a minute without a key), and the answer is kept
// for 15 minutes in the OS temp folder, so running it again reads nothing.
// Usage: node --experimental-strip-types scripts/hey-active.ts [--fresh]
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { activeBuilders, changesUrl, snapshotUrl, tokenOf, type Builder } from "../src/lib/hey.ts";

const DAYS = 14, PAGES = 5, TOP = 20, KEEP_MS = 15 * 60_000;
const CACHE = join(tmpdir(), "lumeo-hey-active.json");
type Row = Builder & { token: string | null };

async function get(url: string): Promise<unknown> {
  const r = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
  if (r.status === 429) throw new Error(`HEY asks to slow down: try again in ${r.headers.get("retry-after") ?? "a minute"} s`);
  if (!r.ok) throw new Error(`${new URL(url).pathname}: HTTP ${r.status}`);
  return r.json();
}

async function read(): Promise<{ at: string; rows: Row[] }> {
  const since = new Date(Date.now() - DAYS * 86_400_000);
  const items: unknown[] = [];
  let before: string | null = null;
  for (let i = 0; i < PAGES; i++) {
    const page = (await get(changesUrl(since, before))) as { items?: unknown[]; nextCursor?: string | null };
    items.push(...(page.items ?? []));
    before = page.nextCursor ?? null;
    if (!before) break;
  }
  const rows: Row[] = [];
  for (const b of activeBuilders(items, ["lumeo"]).slice(0, TOP)) rows.push({ ...b, token: tokenOf(await get(snapshotUrl(b.slug)).catch(() => null)) });
  return { at: new Date().toISOString(), rows };
}

let data: { at: string; rows: Row[] } | null = null;
if (!process.argv.includes("--fresh")) {
  try { const c = JSON.parse(readFileSync(CACHE, "utf8")); if (Date.now() - Date.parse(c.at) < KEEP_MS) data = c; } catch { /* no cache yet */ }
}
if (!data) { data = await read(); writeFileSync(CACHE, JSON.stringify(data)); }

const day = (iso: string) => iso.slice(0, 10);
console.log(`Robinhood Chain projects shipping in the last ${DAYS} days, per HEY Research Lab (read ${data.at}).\n`);
console.log("| # | Project | Ships | Last ship | Latest | Token | Lumeo Hub | HEY |");
console.log("|---|---|---|---|---|---|---|---|");
data.rows.forEach((r, i) => console.log(`| ${i + 1} | ${r.name} | ${r.ships} | ${day(r.lastShip)} | ${r.latest} | ${r.token ?? "none named"} | ${r.token ? `https://lumeo.technology/hub/robinhood/${r.token}` : ""} | ${r.page} |`));
