import { getAddress, toHex } from "viem";
import { createSiweMessage } from "viem/siwe";
import { MESSAGE_TTL_MS, SIGN_IN_STATEMENT } from "@/lib/account";

/**
 * The wallet side of signing in (update 37). Browser wallets announce themselves (EIP-6963; window.ethereum as the
 * fallback); the person picks one, shares an address, and signs one plain-text message with personal_sign. Lumeo
 * asks for nothing else: no transaction, no approval, no token permission, no network switch, never a key.
 */
export type Eip1193 = { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> };
export type WalletOption = { id: string; name: string; icon: string | null; provider: Eip1193 };

/** Official marks, for wallets whose announced icon may be missing or odd. Any other wallet shows the icon it announces. */
const LOGOS: Record<string, string> = { "io.metamask": "/wallets/metamask.svg", "app.phantom": "/wallets/phantom.svg" };

/** The browser wallets on this page, found within a short wait. */
export function findWallets(waitMs = 250): Promise<WalletOption[]> {
  return new Promise((done) => {
    const found = new Map<string, WalletOption>();
    const onAnnounce = (e: Event) => {
      const d = (e as CustomEvent<{ info?: { uuid?: string; name?: string; icon?: string; rdns?: string }; provider?: Eip1193 }>).detail;
      if (!d?.provider || !d.info?.uuid) return;
      const own = typeof d.info.icon === "string" ? d.info.icon.trim() : "";
      const icon = LOGOS[d.info.rdns ?? ""] ?? (/^data:image\/(svg\+xml|png|webp|jpeg)[;,]/.test(own) ? own : null);
      found.set(d.info.uuid, { id: d.info.uuid, name: String(d.info.name ?? "Wallet").slice(0, 40), icon, provider: d.provider });
    };
    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    window.setTimeout(() => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
      const legacy = (window as unknown as { ethereum?: Eip1193 }).ethereum;
      if (!found.size && legacy?.request) found.set("injected", { id: "injected", name: "Browser wallet", icon: null, provider: legacy });
      done([...found.values()]);
    }, waitMs);
  });
}

const post = async (url: string, body?: unknown) => {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20_000) })
    .catch(() => { throw new Error("Lumeo did not answer. Try again in a minute."); });
  const j = (await r.json().catch(() => ({}))) as { error?: string } & Record<string, unknown>;
  if (!r.ok) throw new Error(j.error ?? "The server did not answer.");
  return j;
};

/** Where a sign-in is: waiting for the wallet to connect, for the signature, or for Lumeo's answer. */
export type SignInStep = "connect" | "sign" | "check";
const WALLET_WAIT_MS = 120_000;

/** What to do while the wallet is asked; its window often stays behind the browser or never opens. */
export const walletHint = ({ name, step }: { name: string; step: SignInStep }) =>
  `${step === "connect" ? "Approve the connection" : "Sign the message"} in ${name}. No window? Click the ${name} icon in your browser toolbar and unlock it.`;

/**
 * One question to the wallet. A locked wallet, or one whose window never opened, can leave a request unanswered for
 * good, so this also ends when the person cancels or after two minutes.
 */
async function ask(w: WalletOption, method: string, params: unknown[] | undefined, refused: string, signal: AbortSignal): Promise<unknown> {
  signal.throwIfAborted();
  const open = "from your browser toolbar";
  const stopped = new Promise<never>((_, no) => {
    signal.addEventListener("abort", () => no(new Error("Sign-in cancelled.")));
    AbortSignal.timeout(WALLET_WAIT_MS).addEventListener("abort", () => no(new Error(`${w.name} did not answer. Open it ${open}, unlock it, and try again.`)));
  });
  const answer = w.provider.request({ method, params }).catch((e: { code?: number }) => {
    throw new Error(e?.code === -32002 ? `${w.name} already has a request waiting. Open it ${open}, answer it, and try again.` : refused);
  });
  return Promise.race([answer, stopped]);
}

/** Signs in with one wallet. Returns the address (lowercase). Throws with a readable message. */
export async function signInWith(w: WalletOption, signal: AbortSignal, onStep: (s: SignInStep) => void): Promise<string> {
  onStep("connect");
  const accounts = (await ask(w, "eth_requestAccounts", undefined, "The wallet did not share an address.", signal)) as string[];
  if (!accounts?.[0]) throw new Error("The wallet did not share an address.");
  const address = getAddress(accounts[0]);
  let chainId = 1;
  try { chainId = Number.parseInt(String(await ask(w, "eth_chainId", undefined, "", signal)), 16) || 1; } catch { signal.throwIfAborted(); /* any chain: nothing is sent on it */ }
  // A nonce is safe to ask for twice; one slow answer should not end the sign-in.
  const { nonce } = (await post("/api/auth/nonce").catch(() => post("/api/auth/nonce"))) as { nonce: string };
  const now = Date.now();
  const message = createSiweMessage({
    domain: window.location.host, address, statement: SIGN_IN_STATEMENT, uri: window.location.origin, version: "1", chainId, nonce,
    issuedAt: new Date(now), expirationTime: new Date(now + MESSAGE_TTL_MS - 60_000),
  });
  onStep("sign");
  const signature = (await ask(w, "personal_sign", [toHex(message), address], "The message was not signed, so you are not signed in.", signal)) as string;
  onStep("check");
  const j = (await post("/api/auth/verify", { message, signature })) as { wallet: string };
  return j.wallet;
}

export const signOutNow = () => post("/api/auth/logout").catch(() => null);
