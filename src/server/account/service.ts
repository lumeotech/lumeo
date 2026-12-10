import { getAddress, recoverMessageAddress, type Hex } from "viem";
import { generateSiweNonce, parseSiweMessage, validateSiweMessage } from "viem/siwe";
import { MESSAGE_TTL_MS, SESSION_TTL_MS, SIGN_IN_STATEMENT } from "../../lib/account.ts";

/**
 * Wallet sign-in (update 37), apart from HTTP and the database so it runs in tests. The browser asks for a nonce,
 * the wallet signs an EIP-4361 message holding it, and signIn checks, in order: the message is ours (this site, our
 * words, a nonce we issued and have not used, signed in the last ten minutes), then that the signature recovers to
 * the address in the message. A session is a random token; only its SHA-256 is stored.
 */

export type SessionRow = { accountId: string; wallet: string };
export type AccountStore = {
  putNonce(nonce: string, expiresAt: number): Promise<void>;
  /** Deletes the nonce; true when it existed and had not expired. */
  takeNonce(nonce: string, now: number): Promise<boolean>;
  /** The account id for a wallet (lowercase), created on first sign-in. */
  accountFor(wallet: string): Promise<string>;
  putSession(tokenHash: string, accountId: string, expiresAt: number): Promise<void>;
  session(tokenHash: string, now: number): Promise<SessionRow | null>;
  dropSession(tokenHash: string): Promise<void>;
  data(accountId: string): Promise<{ data: unknown; updatedAt: number } | null>;
  putData(accountId: string, data: unknown, now: number): Promise<void>;
};

export type SignInResult = { ok: true; token: string; wallet: string; expiresAt: number } | { ok: false; status: number; error: string };

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export async function sha256Hex(s: string) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return [...d].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export const newToken = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

export async function issueNonce(store: AccountStore, now = Date.now()): Promise<string> {
  const nonce = generateSiweNonce();
  await store.putNonce(nonce, now + MESSAGE_TTL_MS);
  return nonce;
}

/** `host` is the site's own host (lumeo.technology, or localhost:3000 in development). */
export async function signIn(store: AccountStore, body: { message?: unknown; signature?: unknown }, host: string, now = Date.now()): Promise<SignInResult> {
  const bad = (error: string, status = 400): SignInResult => ({ ok: false, status, error });
  if (typeof body.message !== "string" || body.message.length > 2000) return bad("message: the signed sign-in message");
  // shortcut: plain wallet signatures (65 bytes) only; smart-contract wallets (EIP-1271) would need a chain call, add one if teams ask.
  if (typeof body.signature !== "string" || !/^0x[0-9a-fA-F]{130}$/.test(body.signature)) return bad("signature: the wallet's signature of the message");
  let m: ReturnType<typeof parseSiweMessage>;
  try { m = parseSiweMessage(body.message); } catch { return bad("That is not a sign-in message."); }
  if (!m.address || !m.nonce || !m.uri || !m.issuedAt || !m.expirationTime) return bad("The sign-in message is missing a field.");
  if (m.domain !== host) return bad("This message was made for another site.", 401);
  let uriHost = "";
  try { uriHost = new URL(m.uri).host; } catch { /* checked below */ }
  if (uriHost !== host) return bad("This message was made for another site.", 401);
  if (m.statement !== SIGN_IN_STATEMENT) return bad("This is not Lumeo's sign-in message.", 401);
  const issued = m.issuedAt.getTime(), expires = m.expirationTime.getTime();
  if (issued > now + 60_000 || now - issued > MESSAGE_TTL_MS || expires - issued > MESSAGE_TTL_MS) return bad("The sign-in message is too old. Sign in again.", 401);
  if (!validateSiweMessage({ message: m, domain: host, time: new Date(now) })) return bad("The sign-in message has expired. Sign in again.", 401);
  if (!(await store.takeNonce(m.nonce, now))) return bad("This sign-in was already used or has expired. Sign in again.", 401);
  let signer: string;
  try { signer = await recoverMessageAddress({ message: body.message, signature: body.signature as Hex }); } catch { return bad("The signature could not be read.", 401); }
  if (getAddress(signer) !== getAddress(m.address)) return bad("The signature is not from this wallet.", 401);
  const wallet = signer.toLowerCase();
  const accountId = await store.accountFor(wallet);
  const token = newToken();
  const expiresAt = now + SESSION_TTL_MS;
  await store.putSession(await sha256Hex(token), accountId, expiresAt);
  return { ok: true, token, wallet, expiresAt };
}

export async function sessionOf(store: AccountStore, token: string | null | undefined, now = Date.now()): Promise<SessionRow | null> {
  if (!token || !/^[\w-]{43}$/.test(token)) return null;
  return store.session(await sha256Hex(token), now);
}

export async function signOut(store: AccountStore, token: string | null | undefined) {
  if (token && /^[\w-]{43}$/.test(token)) await store.dropSession(await sha256Hex(token));
}
