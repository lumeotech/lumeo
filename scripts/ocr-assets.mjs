// Copies the in-browser OCR files used by /check (tesseract.js worker, its WebAssembly core, English model) from
// node_modules into public/ocr/, so the page loads them from lumeo.technology itself, never from a third-party CDN.
// Runs before `next dev`, `next build` and the Cloudflare build. public/ocr/ is not committed.
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";

const out = join("public", "ocr");
const files = [
  ["node_modules/tesseract.js/dist/worker.min.js", "worker.min.js"],
  // LSTM-only cores: the page asks for the LSTM engine, and tesseract.js picks one of these by what the browser supports.
  ["node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"],
  ["node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js"],
  ["node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js", "tesseract-core-lstm.wasm.js"],
  ["node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz", "eng.traineddata.gz"],
];

mkdirSync(out, { recursive: true });
let copied = 0;
for (const [from, name] of files) {
  if (!existsSync(from)) {
    console.error(`ocr-assets: missing ${from} (run npm install)`);
    process.exit(1);
  }
  const to = join(out, name);
  if (existsSync(to) && statSync(to).size === statSync(from).size) continue;
  copyFileSync(from, to);
  copied++;
}
console.log(`ocr-assets: public/ocr ready (${copied} copied)`);
