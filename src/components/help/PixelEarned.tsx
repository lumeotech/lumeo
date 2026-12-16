"use client";

import { useEffect, useState } from "react";
import { formatUnits } from "viem";
import { LuLoaderCircle } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { findWallets, type Eip1193 } from "@/components/account/wallet";
import { AGENT_CHAIN } from "@/lib/agent";
import { call, n } from "./shared";

/**
 * The signed-in wallet's own $LUMEO from drawing, and its claim button. It shows nothing else: no pool, no other
 * wallets, no contract, and nothing at all while rewards are off (the route answers 404 then).
 */
const CHAIN_HEX = `0x${AGENT_CHAIN.id.toString(16)}`;
const ROBINHOOD = { chainId: CHAIN_HEX, chainName: AGENT_CHAIN.name, nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: ["https://rpc.mainnet.chain.robinhood.com"], blockExplorerUrls: [AGENT_CHAIN.explorer] };

/** The browser wallet that holds the signed-in address, on Robinhood Chain. */
async function walletFor(address: string): Promise<Eip1193> {
  const wallets = await findWallets();
  // eth_accounts asks nothing; a wallet that is locked or not yet connected is asked to connect after that.
  for (const method of ["eth_accounts", "eth_requestAccounts"]) for (const w of wallets) {
    const accounts = ((await w.provider.request({ method }).catch(() => [])) as string[]).map((a) => a.toLowerCase());
    if (!accounts.includes(address.toLowerCase())) continue;
    await w.provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN_HEX }] }).catch(async (e: { code?: number }) => {
      if (e?.code !== 4902) throw new Error("Switch the wallet to Robinhood Chain and try again.");
      await w.provider.request({ method: "wallet_addEthereumChain", params: [ROBINHOOD] });
    });
    return w.provider;
  }
  throw new Error("Open the wallet you signed in with, unlock it, and try again.");
}

export function PixelEarned({ wallet }: { wallet: string }) {
  const [earned, setEarned] = useState<bigint | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string; tx?: string } | null>(null);
  const load = () => call<{ earned: string }>("/api/pixels/earned").then((r) => setEarned(r.ok ? BigInt(r.j.earned) : null));
  useEffect(() => { void load(); }, [wallet]);
  if (earned == null) return null;

  async function claim() {
    setBusy(true); setNote(null);
    try {
      const r = await call<{ tx: { to: string; data: string } }>("/api/pixels/earned", { method: "POST" });
      if (!r.ok) throw new Error(r.error);
      const provider = await walletFor(wallet);
      const hash = (await provider.request({ method: "eth_sendTransaction", params: [{ from: wallet, to: r.j.tx.to, data: r.j.tx.data }] }).catch(() => {
        throw new Error("The claim was not sent from the wallet.");
      })) as string;
      setNote({ ok: true, text: "Claim sent. Your $LUMEO arrives in this wallet once the block is in.", tx: hash });
      setTimeout(() => void load(), 15_000);
    } catch (e) { setNote({ ok: false, text: e instanceof Error ? e.message : "The claim did not go through." }); }
    finally { setBusy(false); }
  }

  const whole = Math.floor(Number(formatUnits(earned, 18)));
  return (
    <section className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4 rounded-2xl bg-white/[0.04] p-6 ring-1 ring-white/10">
      <div>
        <p className="text-xs text-muted-foreground">Yours to claim from drawing</p>
        <p className="mt-1 font-heading text-3xl font-extrabold tabular-nums">{n(whole)} <span className="text-lg text-muted-foreground">$LUMEO</span></p>
      </div>
      <Button className="h-11 rounded-full px-6" disabled={busy || earned === 0n} onClick={() => void claim()}>
        {busy && <LuLoaderCircle className="size-4 animate-spin" aria-hidden />}{busy ? "Check your wallet" : "Claim"}
      </Button>
      {note && (
        <p role={note.ok ? "status" : "alert"} className={`basis-full text-sm ${note.ok ? "text-muted-foreground" : "text-amber-300"}`}>
          {note.text}{note.tx && <> <a className="underline underline-offset-4" href={`${AGENT_CHAIN.explorer}/tx/${note.tx}`} target="_blank" rel="noreferrer">See the transaction</a></>}
        </p>
      )}
    </section>
  );
}
