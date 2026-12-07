import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { AssistSchema, BriefSchema, EditSchema } from "../src/lib/ai-guard.ts";

/** OpenRouter gets these schemas as strict JSON schema: every object closed and every property required. */
function problems(s: unknown, path: string, out: string[]) {
  if (!s || typeof s !== "object") return;
  const o = s as { type?: string; properties?: Record<string, unknown>; required?: string[]; additionalProperties?: unknown };
  if (o.type === "object") {
    const missing = Object.keys(o.properties ?? {}).filter((p) => !(o.required ?? []).includes(p));
    if (missing.length) out.push(`${path}: optional ${missing.join(", ")}`);
    if (o.additionalProperties !== false) out.push(`${path}: open object`);
  }
  for (const [k, v] of Object.entries(o)) if (v && typeof v === "object") problems(v, `${path}.${k}`, out);
}

test("AI answer schemas are valid strict JSON schemas for structured output", () => {
  for (const [name, schema] of Object.entries({ BriefSchema, EditSchema, AssistSchema })) {
    const out: string[] = [];
    problems(z.toJSONSchema(schema), name, out);
    assert.deepEqual(out, [], name);
  }
});
