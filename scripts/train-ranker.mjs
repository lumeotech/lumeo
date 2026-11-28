// Trains the layout ranker from opt-in studio events and writes src/lib/ranker-weights.json.
// Usage: node scripts/train-ranker.mjs events.jsonl
//
// Each "download" event holds the feature vectors of the layouts that were shown and the index of the one that was
// downloaded. That gives pairwise preferences (chosen > each other shown layout). The model is a linear scorer trained
// with pairwise logistic loss (a small RankNet without hidden layers) and L2 regularisation. An edited download counts
// at half weight, since the person kept the layout but still changed it.
import fs from "node:fs";
import path from "node:path";

const file = process.argv[2];
if (!file) { console.error("usage: node scripts/train-ranker.mjs events.jsonl"); process.exit(1); }
const out = path.resolve("src/lib/ranker-weights.json");
const current = JSON.parse(fs.readFileSync(out, "utf8"));
const D = current.weights.length;

const pairs = [];
for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
  if (!line.trim()) continue;
  const e = JSON.parse(line);
  if (e.kind !== "download" || !Array.isArray(e.shown) || typeof e.chosen !== "number") continue;
  const win = e.shown[e.chosen];
  if (!win || win.length !== D) continue;
  e.shown.forEach((lose, i) => { if (i !== e.chosen && lose.length === D) pairs.push({ d: win.map((v, j) => v - lose[j]), w: e.edited ? 0.5 : 1 }); });
}
if (pairs.length < 50) { console.error(`only ${pairs.length} preference pairs; need at least 50 before retraining`); process.exit(2); }

// Shuffle, hold out 20 % to check the model is better than the current weights.
pairs.sort(() => Math.random() - 0.5);
const cut = Math.floor(pairs.length * 0.8);
const train = pairs.slice(0, cut), test = pairs.slice(cut);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const accuracy = (w, set) => set.filter((p) => dot(p.d, w) > 0).length / set.length;

let w = [...current.weights];
const lr = 0.05, l2 = 1e-3;
for (let epoch = 0; epoch < 300; epoch++) {
  const g = new Array(D).fill(0);
  for (const p of train) {
    const s = 1 / (1 + Math.exp(dot(p.d, w)));
    for (let j = 0; j < D; j++) g[j] -= p.w * s * p.d[j];
  }
  for (let j = 0; j < D; j++) w[j] -= lr * (g[j] / train.length + l2 * w[j]);
}

const before = accuracy(current.weights, test), after = accuracy(w, test);
console.log(`pairs ${pairs.length} · held-out agreement: current ${(before * 100).toFixed(1)} % → new ${(after * 100).toFixed(1)} %`);
if (after <= before) { console.log("new weights are not better; keeping the current ones"); process.exit(0); }
fs.writeFileSync(out, JSON.stringify({ version: current.version + 1, note: `Trained on ${pairs.length} pairs, held-out agreement ${(after * 100).toFixed(1)} %.`, weights: w.map((v) => Math.round(v * 1e4) / 1e4) }, null, 2) + "\n");
console.log("wrote", out);
