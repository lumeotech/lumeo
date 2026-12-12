// What one announcement costs on OpenRouter, measured: Lumeo's one text call (the engine draws every format from it)
// against asking an image model for each picture. Costs are what OpenRouter charged (usage.cost), not list prices.
//   node --experimental-strip-types scripts/ai-cost.mjs [announcements, 1 to 20, default 5]
// Asks for your OpenRouter key without showing it (or reads OPENROUTER_API_KEY). Five announcements cost about $0.30.
import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { briefAnswer } from "../src/lib/ai-tasks.ts";
import { FORMATS } from "../src/lib/formats.ts";
import { askOpenRouter } from "../src/lib/openrouter.ts";

const IMAGE_MODEL = "google/gemini-nano-banana-3";
const TEXT_MODELS = ["anthropic/claude-opus-5.5", "anthropic/claude-haiku-5.5"];
const IDEAS = [
  "Version 2 is out and exports are 3x faster", "We opened season 2 with 40 new quests", "The docs have a new quick start, five minutes from zero to first call",
  "Community call this Friday at 17:00 UTC", "We passed 1,000 members this week", "Dark mode is live for everyone", "Our API now answers in under 200 ms",
  "We are hiring a product designer", "Weekly recap: 3 fixes and 1 new feature", "Planned maintenance on Sunday from 02:00 to 03:00 UTC",
  "The mobile app is open to every workspace on the free plan", "Two new languages: Japanese and Korean", "Our first partner integration is live",
  "Billing is now per seat, not per project", "We cut page load time by 40%", "The beta closes on March 1", "You can now import kits from a link",
  "Search finds layers by name", "We moved our status page to a new address", "Version 2.1 fixes the export bug on Safari",
];
const n = Math.min(20, Math.max(1, Number(process.argv[2]) || 5));

function askKey() {
  return new Promise((done) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.question("OpenRouter key (hidden): ", (k) => { rl.close(); console.log(); done(k.trim()); });
    rl._writeToOutput = () => {};
  });
}
const key = process.env.OPENROUTER_API_KEY?.trim() || (await askKey());
if (!key) { console.error("No key, nothing was run."); process.exit(1); }

async function image(idea) {
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    signal: AbortSignal.timeout(120_000),
    body: JSON.stringify({
      model: IMAGE_MODEL, modalities: ["image", "text"],
      messages: [{ role: "user", content: `Design a 16:9 social post for a brand called Orbit. Colors: #0E1B3D background, #3DDC97 accent, #F2F5FA text. Announcement: ${idea}` }],
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`${IMAGE_MODEL} answered ${r.status}: ${j.error?.message ?? ""}`);
  if (!j.choices?.[0]?.message?.images?.length) throw new Error(`${IMAGE_MODEL} sent no picture`);
  return j.usage.cost;
}

const rows = [];
for (const idea of IDEAS.slice(0, n)) {
  const row = { idea, image: null, error: null, lumeo: {} };
  for (const model of TEXT_MODELS) {
    let cost = null;
    const ask = (system, user, schema) => askOpenRouter(key, model, system, user, schema, (c) => { cost = c; });
    const a = await briefAnswer(ask, { idea, format: "post-16x9", brand: "Orbit" });
    row.lumeo[model] = { cost, kept: a.status === 200 ? a.body.directions.length : 0, error: a.status === 200 ? null : a.body.error };
  }
  try { row.image = await image(idea); } catch (e) { row.error = e.message; }
  rows.push(row);
  const text = TEXT_MODELS.map((m) => `${m.slice(17)} ${row.lumeo[m].cost === null ? "failed" : `$${row.lumeo[m].cost.toFixed(5)}`} (${row.lumeo[m].kept} kept)`).join("  ");
  console.log(`${rows.length}/${n}  picture ${row.image === null ? "failed" : `$${row.image.toFixed(4)}`}  ${text}`);
}

// Only announcements where every call was billed, so both sides are measured on the same ones.
const good = rows.filter((r) => r.image !== null && TEXT_MODELS.every((m) => r.lumeo[m].cost !== null));
if (!good.length) {
  console.error("\nNothing to compare:", rows[0].error ?? rows[0].lumeo[TEXT_MODELS[0]].error);
  process.exit(1);
}
const mean = (f) => good.reduce((a, r) => a + f(r), 0) / good.length;
const picture = mean((r) => r.image);
console.log(`\nMean of ${good.length}: one picture from ${IMAGE_MODEL} $${picture.toFixed(4)}`);
for (const m of TEXT_MODELS) {
  const text = mean((r) => r.lumeo[m].cost), none = good.filter((r) => !r.lumeo[m].kept).length;
  console.log(`Lumeo with ${m}: $${text.toFixed(5)} for every format${none ? `, but ${none} of ${good.length} gave no usable direction` : ""}`);
  for (const k of [1, 6, FORMATS.length]) console.log(`  against ${k} picture${k > 1 ? "s" : ""}: ${((1 - text / (picture * k)) * 100).toFixed(1)}% less`);
}
writeFileSync("ai-cost.json", JSON.stringify({ at: new Date().toISOString(), imageModel: IMAGE_MODEL, rows }, null, 2));
console.log("\nEvery call is in ai-cost.json. The key is not.");
