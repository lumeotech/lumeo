import { FORMATS } from "../formats.ts";
import type { HubKit } from "../hub.ts";
import { answerText, AskError, type Answer } from "../brand-check.ts";
import { STARTER_KITS } from "../starter-kits.ts";
import { POST_TEMPLATES } from "../templates.ts";
import { API_VERSION, ApiError, parseRequest, planRequest, type LayoutsResponse } from "./v1.ts";

/**
 * Lumeo as a remote MCP server (update 46): JSON-RPC over Streamable HTTP, stateless, one JSON answer per POST. Three
 * tools on top of API v1 (list the kits, make a post, check a post) and Brand check. Pure handling, so it is tested directly; the route
 * (src/app/api/mcp) adds the key, the rate limit and the Hub lookups. Nothing is stored.
 */

export const MCP_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const DEFAULT_FORMAT = "post-16x9";

type Rpc = { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };
export type RpcReply = { jsonrpc: "2.0"; id: string | number | null; result?: unknown; error?: { code: number; message: string } };
export type McpDeps = { origin: string; hubKit: (slug: string) => Promise<HubKit | null>; brandCheck: (query: string) => Promise<Answer> };

const kitProps = {
  kit: { type: "string", description: `A ready-made kit: ${STARTER_KITS.map((k) => k.id).join(", ")}.` },
  hub: { type: "string", description: "The slug of a published Lumeo Hub (lumeo.technology/b/<slug>): uses that team's own kit." },
  colors: { type: "array", items: { type: "string" }, description: "Or your own colors: 2 to 4 hex values in role order (ground, accent, text, extra)." },
  format: { type: "string", enum: FORMATS.map((f) => f.id), description: `The size. Default ${DEFAULT_FORMAT}; list_kits shows every format with its pixels.` },
  look: { type: "string", enum: ["poster"], description: "Optional. \"poster\": bold and graphic, the kit's logo on a large coin over a field of its accent color. Left out: Lumeo picks one of its standard layouts." },
};
const postProps = {
  text: { type: "string", description: "The post in one sentence, up to 160 characters, like \"Orbit 2.0 is live: sync is 40% faster\". Numbers are kept exactly." },
  ...kitProps,
};

export const TOOLS = [
  {
    name: "list_kits",
    title: "List kits, templates and formats",
    description: "Lists Lumeo's ready-made brand kits, post templates (a starting sentence for each kind of post) and formats (sizes). Call it first to pick a kit and a format.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "make_post",
    title: "Make an on-brand post",
    description: "Turns one sentence into an on-brand visual in a brand kit. Returns a link to the image (SVG) and the six brand checks it passed (logo integrity, clear space, color accuracy, text contrast, safe area, text limits). Give a kit, a hub or colors. Show the person the link; never describe the image as made if no layout passed.",
    inputSchema: {
      type: "object",
      properties: { ...postProps, template: { type: "string", enum: POST_TEMPLATES.map((t) => t.id), description: "Optional. A post template: its layout and background, and its sentence if text is left out." } },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "check_post",
    title: "Check a post against a kit",
    description: "Runs Lumeo's six brand checks on a sentence in a kit and format, for every layout, without making an image: which layouts pass, and for the rest which check fails and why. Use it to test wording before make_post.",
    inputSchema: { type: "object", properties: postProps, required: ["text"] },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "check_brand",
    title: "Check whose brand something is",
    description: "Brand check: says which Robinhood Chain brand an X account, a website, an X post, a token contract or a ticker belongs to, with that brand's website, account and contract. Evidence: the team claimed its brand page on Lumeo, or the token and its website name each other. Use it before tagging, linking or quoting a project in a post. Repeat the reason it gives, never turn \"not proven\" into \"fake\", and do not use it as a safety check or advice to buy.",
    inputSchema: { type: "object", properties: { query: { type: "string", description: "An X account (@orbit), a website, the link to an X post, a contract (0x…) or a ticker ($ORBIT)." } }, required: ["query"] },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
];

/** A Hub's kit as API v1 fields (colors, fonts, logo). */
export function hubKitBody(k: HubKit) {
  return {
    colors: k.useExtra ? k.colors : k.colors.slice(0, 3),
    fonts: { headline: k.display, body: k.body },
    // shortcut: a Hub logo over 200 kB (v1's inline cap) is refused with v1's message; raise the cap if teams hit it.
    logo: k.logo.src ? { url: k.logo.src, aspect: k.logo.aspect } : undefined,
  };
}

/** Tool arguments as an API v1 body: the Hub's kit filled in, the template's sentence and background, the default format. */
export async function toV1Body(args: Record<string, unknown>, deps: Pick<McpDeps, "hubKit">) {
  const { hub, template } = args;
  // Only the fields the image link carries, so the link always redraws the same layout.
  const rest = Object.fromEntries(["text", "format", "kit", "colors", "style", "look", "seed"].filter((k) => args[k] !== undefined).map((k) => [k, args[k]]));
  const t = template === undefined ? null : POST_TEMPLATES.find((x) => x.id === template);
  if (t === undefined) throw new ApiError(`template: one of ${POST_TEMPLATES.map((x) => x.id).join(", ")}`);
  let body: Record<string, unknown> = { format: DEFAULT_FORMAT, ...(t ? { text: t.sentence, style: t.style } : {}), ...rest };
  if (hub !== undefined) {
    if (rest.kit !== undefined) throw new ApiError("send kit or hub, not both");
    const k = typeof hub === "string" && /^[a-z0-9-]{3,32}$/.test(hub) ? await deps.hubKit(hub) : null;
    if (!k) throw new ApiError("hub: no published Lumeo Hub with that name");
    body = { ...hubKitBody(k), ...body };
  }
  if (body.kit === undefined && body.colors === undefined) throw new ApiError(`give a kit (${STARTER_KITS.map((k) => k.id).join(", ")}), a hub or colors`);
  return { body, variant: t?.variant ?? null, hub: typeof hub === "string" ? hub : null };
}

/** The image link for one layout: GET /api/v1/image re-plans it from the same fields (planning is deterministic). */
export function imageUrl(origin: string, body: Record<string, unknown>, hub: string | null, layout: string) {
  const q = new URLSearchParams();
  for (const k of ["text", "format", "kit", "style", "look", "seed"] as const) if (body[k] !== undefined) q.set(k, String(body[k]));
  if (hub) q.set("hub", hub);
  else if (Array.isArray(body.colors)) q.set("colors", body.colors.join(",").replaceAll("#", ""));
  q.set("layout", layout);
  return `${origin}/api/v1/image?${q}`;
}

/** The query of an image link back into tool arguments (the reverse of imageUrl). */
export function queryToArgs(q: URLSearchParams): Record<string, unknown> {
  const a: Record<string, unknown> = {};
  for (const k of ["text", "format", "kit", "style", "look", "hub"]) { const v = q.get(k); if (v !== null) a[k] = v; }
  const seed = q.get("seed");
  if (seed !== null) a.seed = Number(seed);
  const colors = q.get("colors");
  if (colors !== null) a.colors = colors.split(",").map((c) => `#${c}`);
  return a;
}

const checkLines = (checks: { name: string; pass: boolean; detail: string }[]) => checks.map((c) => `- ${c.name}: ${c.pass ? "pass" : "FAIL"} (${c.detail})`).join("\n");
const ok = (text: string, structuredContent: Record<string, unknown>) => ({ content: [{ type: "text", text }], structuredContent });
const fail = (text: string) => ({ content: [{ type: "text", text }], isError: true });

/** Why nothing passed. The planner drops a layout whose words cannot fit, so with no layout left the failed check is the text limit. */
function failedChecks(plan: LayoutsResponse) {
  if (plan.layouts[0]) return plan.layouts[0].checks.filter((c) => !c.pass);
  const n = plan.parsed?.headline.length ?? 0, max = FORMATS.find((f) => f.id === plan.format.id)!.maxChars;
  const count = `headline ${n}/${max} characters`;
  return [{ name: "Text limits", pass: false, detail: n > max ? count : `${count}, but the words are too wide to fit at a readable size` }];
}

async function callTool(name: string, args: Record<string, unknown>, deps: McpDeps) {
  if (name === "list_kits") {
    const out = {
      kits: STARTER_KITS.map((k) => ({ id: k.id, name: k.name, note: k.note, colors: k.colors })),
      templates: POST_TEMPLATES.map((t) => ({ id: t.id, name: t.name, note: t.note, sentence: t.sentence })),
      formats: FORMATS.map((f) => ({ id: f.id, name: f.name, width: f.width, height: f.height, text: f.text })),
      ownKit: "Use hub: <slug> for a team's published Lumeo Hub, or colors: [ground, accent, text, extra] for any palette.",
    };
    const text = [
      "Kits: " + out.kits.map((k) => `${k.id} (${k.note})`).join("; "),
      "Templates: " + out.templates.map((t) => `${t.id} ("${t.sentence}")`).join("; "),
      "Formats: " + out.formats.map((f) => `${f.id} ${f.width}x${f.height}`).join(", "),
      out.ownKit,
    ].join("\n");
    return ok(text, out);
  }
  if (name === "check_brand") {
    const a = await deps.brandCheck(String(args.query ?? ""));
    return ok(answerText(a), a);
  }
  const { body, variant, hub } = await toV1Body(args, deps);
  const plan = planRequest(parseRequest({ ...body, include: [] }));
  const passing = plan.layouts.filter((l) => l.pass);

  if (name === "check_post") {
    const out = { version: API_VERSION, format: plan.format, parsed: plan.parsed, passing: passing.length, layouts: plan.layouts.map(({ id, variant, pass, checks }) => ({ id, variant, pass, checks })) };
    const firstFail = plan.layouts.find((l) => !l.pass);
    const text = `${passing.length} of ${plan.layouts.length} layouts pass all six checks for ${plan.format.name} (${plan.format.width}x${plan.format.height}).`
      + (passing[0] ? `\nBest: ${passing[0].id}\n${checkLines(passing[0].checks)}` : "")
      + (firstFail ? `\nFirst failing layout: ${firstFail.id}\n${checkLines(firstFail.checks.filter((c) => !c.pass))}` : "")
      + (plan.layouts.length ? "" : `\nNo layout fits this text:\n${checkLines(failedChecks(plan))}`);
    return ok(text, out);
  }

  const best = passing.find((l) => l.variant === variant) ?? passing[0];
  if (!best) return fail(`No layout passes all six checks for this sentence in this kit and format, so no image was made. Try a shorter sentence or another format.\n${checkLines(failedChecks(plan))}`);
  const image = imageUrl(deps.origin, body, hub, best.id);
  const out = { version: API_VERSION, image, layout: best.id, variant: best.variant, format: plan.format, parsed: plan.parsed, checks: best.checks };
  return ok(`Image: ${image}\n${plan.format.name}, ${plan.format.width}x${plan.format.height}, layout ${best.id}. All six brand checks pass:\n${checkLines(best.checks)}`, out);
}

/**
 * One JSON-RPC message in, one reply out (null for a notification, which the route answers with 202). Tool errors
 * (a bad field, no passing layout) come back as a result with isError, so the assistant reads the reason.
 */
export async function handleMcp(msg: unknown, deps: McpDeps): Promise<RpcReply | null> {
  const m = (msg && typeof msg === "object" && !Array.isArray(msg) ? msg : {}) as Rpc;
  const id = typeof m.id === "string" || typeof m.id === "number" ? m.id : null;
  const err = (code: number, message: string): RpcReply => ({ jsonrpc: "2.0", id, error: { code, message } });
  if (m.jsonrpc !== "2.0" || typeof m.method !== "string") return err(-32600, "invalid request: send one JSON-RPC 2.0 message");
  if (m.id === undefined) return null; // notifications (initialized, cancelled) need no answer
  const params = (m.params && typeof m.params === "object" ? m.params : {}) as Record<string, unknown>;
  const reply = (result: unknown): RpcReply => ({ jsonrpc: "2.0", id, result });

  switch (m.method) {
    case "initialize": {
      const asked = String(params.protocolVersion ?? "");
      return reply({
        protocolVersion: MCP_VERSIONS.includes(asked) ? asked : MCP_VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: "lumeo", title: "Lumeo", version: API_VERSION, websiteUrl: "https://lumeo.technology/docs#mcp" },
        instructions: "Lumeo makes on-brand post visuals from one sentence and a brand kit, and checks them. Call list_kits to see kits and formats, make_post to get an image link with its six brand checks, check_post to test wording. check_brand says which Robinhood Chain brand an X account, website, post or contract belongs to. Never change the numbers the person gives.",
      });
    }
    case "ping": return reply({});
    case "tools/list": return reply({ tools: TOOLS });
    case "tools/call": {
      const name = String(params.name ?? "");
      if (!TOOLS.some((t) => t.name === name)) return err(-32602, `unknown tool: ${name}`);
      const args = (params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments) ? params.arguments : {}) as Record<string, unknown>;
      try { return reply(await callTool(name, args, deps)); } catch (e) {
        if (e instanceof ApiError || e instanceof AskError) return reply(fail(e.message));
        throw e;
      }
    }
    default: return err(-32601, `method not found: ${m.method}`);
  }
}
