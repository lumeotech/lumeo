// The design the captions film records: two 9:16 frames with no words of their own (the kit's logo in chrome, then Silk),
// so the captions are the only words on screen. Built with the editor's own code, as a .lumeo file the editor opens.
// Usage: node --experimental-strip-types captions-design.mjs <out.lumeo>
import fs from "node:fs";
import { checkAll } from "../../src/lib/design/checks.ts";
import { designFile } from "../../src/lib/design/file.ts";
import { addMaterial } from "../../src/lib/design/materials.ts";
import { emptyDoc } from "../../src/lib/design/model.ts";
import { addNode, makeNode } from "../../src/lib/design/ops.ts";
import { SAMPLE_KIT as K } from "../../src/lib/kit.ts";

let d = { ...emptyDoc(), name: "Launch video" };
for (const [i, look] of [{ look: "chrome", seed: 27, angle: "turned" }, { look: "silk", seed: 22 }].entries()) {
  const f = makeNode(K, { type: "frame", format: "story" }, i * 1200, 0, null);
  d = addNode(d, K, { ...f, name: i ? "Silk" : "Chrome logo" });
  const m = addMaterial(d, K, f.id, look, "background");
  d = m.doc;
  // the logo sits above the middle: the room under it is the captions'
  if (!i) d.nodes[m.id] = { ...d.nodes[m.id], y: -330, h: 2250 };
}
fs.writeFileSync(process.argv[2], designFile(d));
console.log(Object.values(checkAll(d, K)).map((r) => `${r.passed}/${r.checks.length} ${r.checks.filter((c) => !c.pass).map((c) => c.detail)}`));
