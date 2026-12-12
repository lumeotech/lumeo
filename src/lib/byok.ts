import { askOpenRouter, OPENROUTER_MODEL } from "./openrouter.ts";

/**
 * Bring your own key: a visitor connects their OpenRouter account (OAuth PKCE) and Lumeo's AI then runs on their
 * credit. The key stays in this browser and goes to OpenRouter only; Lumeo's server never sees it. The prompts and the
 * checks on the answer are the server's own (ai-tasks.ts), loaded only when a connected visitor uses the AI.
 */
export const MODELS = [
  { id: OPENROUTER_MODEL, name: "Claude Opus 5.5", note: "what Lumeo uses" },
  { id: "anthropic/claude-sonnet-5.5", name: "Claude Sonnet 5.5", note: "cheaper" },
  { id: "anthropic/claude-haiku-5.5", name: "Claude Haiku 5.5", note: "cheapest" },
] as const;

export type Byok = { key: string; model: string; calls: number; usd: number; last: number | null };
const STORE = "lumeo.openrouter", PENDING = "lumeo.openrouter.pending";
export const BYOK_CHANGED = "lumeo:byok";

export function byok(): Byok | null {
  try {
    const b = JSON.parse(localStorage.getItem(STORE) ?? "null") as Byok | null;
    return b && typeof b.key === "string" && b.key ? b : null;
  } catch { return null; }
}
function save(b: Byok | null) {
  if (b) localStorage.setItem(STORE, JSON.stringify(b)); else localStorage.removeItem(STORE);
  window.dispatchEvent(new Event(BYOK_CHANGED));
}
export const setModel = (model: string) => { const b = byok(); if (b && MODELS.some((m) => m.id === model)) save({ ...b, model }); };
export const disconnect = () => save(null);

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = () => b64url(crypto.getRandomValues(new Uint8Array(32)));
export const challengeOf = async (verifier: string) => b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));

/** Sends the visitor to OpenRouter to approve a key; it suggests a $5 limit and 30 days, which they can change there. */
export async function connect() {
  const verifier = random(), state = random();
  sessionStorage.setItem(PENDING, JSON.stringify({ verifier, state, back: location.pathname }));
  location.href = `https://openrouter.ai/auth?${new URLSearchParams({
    callback_url: `${location.origin}/connect`, code_challenge: await challengeOf(verifier), code_challenge_method: "S256", state, key_label: "Lumeo", limit: "5", expiration: "30-days",
  })}`;
}

/** Back from OpenRouter (/connect): swaps the one-time code for the key. Answers the page to return to. */
export async function finishConnect(search: string): Promise<string> {
  const q = new URLSearchParams(search), code = q.get("code");
  let p: { verifier: string; state: string; back: string } | null = null;
  try { p = JSON.parse(sessionStorage.getItem(PENDING) ?? "null"); } catch { /* checked below */ }
  sessionStorage.removeItem(PENDING);
  if (!code) throw new Error("OpenRouter was not connected.");
  if (!p || q.get("state") !== p.state) throw new Error("This sign-in did not start in this tab. Connect again from Studio.");
  const r = await fetch("https://openrouter.ai/api/v1/auth/keys", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, code_verifier: p.verifier, code_challenge_method: "S256" }) }).catch(() => null);
  const j = (await r?.json().catch(() => null)) as { key?: unknown } | null;
  if (!r?.ok || typeof j?.key !== "string") throw new Error("OpenRouter did not give a key. Connect again.");
  save({ key: j.key, model: OPENROUTER_MODEL, calls: 0, usd: 0, last: null });
  return /^\/[a-z]/.test(p.back) ? p.back : "/studio";
}

let server: Promise<boolean> | null = null;
/** Whether the AI can answer here: the visitor's own key, or Lumeo's. */
export const aiReady = async () => !!byok() || (server ??= fetch("/api/ai/brief").then((r) => r.json()).then((x: { configured?: boolean }) => !!x.configured).catch(() => false));

/** POST /api/ai/<route>, or the same work in this browser with the visitor's own key. Either way it answers a Response. */
export async function aiPost(route: "brief" | "assist", body: Record<string, unknown>): Promise<Response> {
  const b = byok();
  if (!b) return fetch(`/api/ai/${route}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const { briefAnswer, assistAnswer } = await import("./ai-tasks.ts");
  // Read again when the bill comes: another call or tab may have added to it, or disconnected.
  const onCost = (usd: number) => { const n = byok(); if (n) save({ ...n, calls: n.calls + 1, usd: n.usd + usd, last: usd }); };
  const a = await (route === "brief" ? briefAnswer : assistAnswer)((system, user, schema) => askOpenRouter(b.key, b.model, system, user, schema, onCost), body);
  return new Response(JSON.stringify(a.body), { status: a.status, headers: { "content-type": "application/json" } });
}

/** "$0.0102": four decimals, so a call that cost a fraction of a cent never reads as free. */
export const usd = (n: number) => (n > 0 && n < 0.0001 ? "under $0.0001" : `$${n.toFixed(4)}`);
