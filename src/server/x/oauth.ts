/**
 * X sign-in for the scheduler: OAuth 2.0 with PKCE (S256) and the token encryption at rest.
 *
 * Secrets (wrangler secret put, docs/x-scheduler.md): X_CLIENT_ID, X_CLIENT_SECRET, X_TOKEN_KEY (32 random bytes,
 * base64). Tokens are stored as AES-256-GCM ciphertext; the key never leaves the Worker's secrets.
 */
export const SCOPES = "tweet.read tweet.write users.read media.write offline.access";
export const STATE_TTL_MS = 10 * 60_000;

export type XConfig = { clientId: string; clientSecret: string; tokenKey: string; redirectUri: string; authorizeUrl: string; apiBase: string };

/** The scheduler's settings, or the names of the missing ones. */
export function xConfig(env: Record<string, string | undefined>, origin: string): XConfig | string[] {
  const missing = ["X_CLIENT_ID", "X_CLIENT_SECRET", "X_TOKEN_KEY"].filter((k) => !env[k]?.trim());
  if (missing.length) return missing;
  return {
    clientId: env.X_CLIENT_ID!.trim(),
    clientSecret: env.X_CLIENT_SECRET!.trim(),
    tokenKey: env.X_TOKEN_KEY!.trim(),
    redirectUri: `${(env.SITE_URL?.trim() || origin).replace(/\/$/, "")}/api/x/callback`,
    // X_AUTHORIZE_URL and X_API_BASE exist for the local mock (scripts/x-mock.mjs); production uses X itself.
    authorizeUrl: env.X_AUTHORIZE_URL?.trim() || "https://x.com/i/oauth2/authorize",
    apiBase: (env.X_API_BASE?.trim() || "https://api.x.com").replace(/\/$/, ""),
  };
}

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const toB64 = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

export const randomToken = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));

/** RFC 7636: a 43-char verifier and its S256 challenge. */
export async function pkcePair() {
  const verifier = randomToken(32);
  return { verifier, challenge: await challengeOf(verifier) };
}

export async function challengeOf(verifier: string) {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
}

export function authorizeUrl(cfg: XConfig, state: string, challenge: string) {
  const u = new URL(cfg.authorizeUrl);
  u.search = new URLSearchParams({
    response_type: "code", client_id: cfg.clientId, redirect_uri: cfg.redirectUri, scope: SCOPES,
    state, code_challenge: challenge, code_challenge_method: "S256",
  }).toString();
  return u.toString();
}

/** A stored state is good once, for STATE_TTL_MS, and only for the exact value X sends back. */
export function stateOk(stored: { state: string; at: number } | null, got: string | null, now: number) {
  return !!stored && !!got && stored.state === got && now - stored.at <= STATE_TTL_MS;
}

// ---- token encryption (AES-256-GCM, a fresh 12-byte IV per value) ----

async function aesKey(b64: string) {
  const raw = fromB64(b64);
  if (raw.length !== 32) throw new Error("X_TOKEN_KEY must be 32 bytes, base64 (openssl rand -base64 32)");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function seal(plain: string, keyB64: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(keyB64), new TextEncoder().encode(plain)));
  return `v1.${toB64(iv)}.${toB64(ct)}`;
}

export async function open(sealed: string, keyB64: string) {
  const [v, iv, ct] = sealed.split(".");
  if (v !== "v1" || !iv || !ct) throw new Error("token record is damaged");
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(iv) }, await aesKey(keyB64), fromB64(ct)));
}

// ---- tokens ----

export type Tokens = { access: string; refresh: string | null; expiresAt: number };
export type SealedTokens = { accessEnc: string; refreshEnc: string | null; expiresAt: number };

export async function sealTokens(t: Tokens, keyB64: string): Promise<SealedTokens> {
  return { accessEnc: await seal(t.access, keyB64), refreshEnc: t.refresh ? await seal(t.refresh, keyB64) : null, expiresAt: t.expiresAt };
}

/** Refresh this long before X says the access token ends (two hours by default). */
export const REFRESH_EARLY_MS = 5 * 60_000;
export const needsRefresh = (t: { expiresAt: number }, now: number) => t.expiresAt - REFRESH_EARLY_MS <= now;
