import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { API_VERSION } from "../src/lib/api/v1.ts";

// HEY Research counts an "API description" only when the site links an OpenAPI 3.x document it can read.
const doc = JSON.parse(readFileSync("public/openapi.json", "utf8"));

test("openapi.json is OpenAPI 3.x at the API's own version", () => {
  assert.match(doc.openapi, /^3\./);
  assert.equal(doc.info.version, API_VERSION);
});

test("every path in openapi.json is a real route, with the methods it exports", () => {
  for (const [path, ops] of Object.entries(doc.paths as Record<string, Record<string, unknown>>)) {
    const file = `src/app${path}/route.ts`;
    assert.ok(existsSync(file), `${path}: no ${file}`);
    const src = readFileSync(file, "utf8");
    for (const m of Object.keys(ops)) assert.match(src, new RegExp(`export (async )?function ${m.toUpperCase()}\\b|export const ${m.toUpperCase()}\\b`), `${path}: no ${m.toUpperCase()}`);
  }
});

test("llms.txt links the OpenAPI document and names the official contract", () => {
  const llms = readFileSync("public/llms.txt", "utf8");
  assert.match(llms, /\[OpenAPI\]\(https:\/\/lumeo\.technology\/openapi\.json\)/);
  const ca = readFileSync("wrangler.jsonc", "utf8").match(/"NEXT_PUBLIC_LUMEO_CA":\s*"(0x[0-9a-f]{40})"/)?.[1];
  assert.ok(ca && llms.includes(ca));
});
