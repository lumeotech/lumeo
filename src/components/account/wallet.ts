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

/** The browser wallets on this page, found within a short wait. */
export function findWallets(waitMs = 250): Promise<WalletOption[]> {
  return new Promise((done) => {
    const found = new Map<string, WalletOption>();
    const onAnnounce = (e: Event) => {
      const d = (e as CustomEvent<{ info?: { uuid?: string; name?: string; icon?: string }; provider?: Eip1193 }>).detail;
      if (!d?.provider || !d.info?.uuid) return;
      const icon = typeof d.info.icon === "string" && /^data:image\/(svg\+xml|png|webp|jpeg);/.test(d.info.icon) ? d.info.icon : null;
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
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as { error?: string } & Record<string, unknown>;
  if (!r.ok) throw new Error(j.error ?? "The server did not answer.");
  return j;
};

/** Signs in with one wallet. Returns the address (lowercase). Throws with a readable message. */
export async function signInWith(w: WalletOption): Promise<string> {
  let accounts: string[];
  try { accounts = (await w.provider.request({ method: "eth_requestAccounts" })) as string[]; } catch { throw new Error("The wallet did not share an address."); }
  if (!accounts?.[0]) throw new Error("The wallet did not share an address.");
  const address = getAddress(accounts[0]);
  let chainId = 1;
  try { chainId = Number.parseInt(String(await w.provider.request({ method: "eth_chainId" })), 16) || 1; } catch { /* any chain: nothing is sent on it */ }
  const { nonce } = (await post("/api/auth/nonce")) as { nonce: string };
  const now = Date.now();
  const message = createSiweMessage({
    domain: window.location.host, address, statement: SIGN_IN_STATEMENT, uri: window.location.origin, version: "1", chainId, nonce,
    issuedAt: new Date(now), expirationTime: new Date(now + MESSAGE_TTL_MS - 60_000),
  });
  let signature: string;
  try { signature = (await w.provider.request({ method: "personal_sign", params: [toHex(message), address] })) as string; } catch { throw new Error("The message was not signed, so you are not signed in."); }
  const j = (await post("/api/auth/verify", { message, signature })) as { wallet: string };
  return j.wallet;
}

export const signOutNow = () => post("/api/auth/logout").catch(() => null);
