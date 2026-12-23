"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { useActiveWallet, useCreateWallet, usePrivy, useWallets } from "@privy-io/react-auth";
import { getChainIdsByNetwork, SpiceFlowProvider, SpiceFlowProviderContext, SpiceSupply, SpiceWithdraw } from "@spicenet-io/spiceflow-ui";
import { formatEther, getAddress, isAddressEqual, zeroAddress } from "viem";
import { AGENT_CHAIN } from "@/lib/agent";
import { HOLDER_MIN, type HolderView } from "@/lib/holders";
import { checkDelivery, lumeoCall, quoteLumeo, type LumeoQuote } from "@/lib/lumeo-swap";
import { shortAddress } from "@/lib/site";

type Props = {
  wallet: string;
  held: number | null;
  button: string;
  refresh: () => Promise<HolderView | undefined>;
  onClose: () => void;
};

const chains = getChainIdsByNetwork("mainnet");
const eth = { chainId: AGENT_CHAIN.id, address: zeroAddress, symbol: "ETH", decimals: 18 };
const theme = { primaryColor: "#b8400d", shell: "#f4f1ea", text: "#171412", dark: false };
const link = "min-h-10 text-sm underline underline-offset-4 disabled:opacity-50";

export default function BuyLumeo(props: Props) {
  return (
    <SpiceFlowProvider privy="spicenet" network="mainnet" mode="7702" appName="Lumeo" theme={theme}
      nativeChainId={AGENT_CHAIN.id} actionDefaults={{ preferDirect: true }}>
      <Purchase {...props} />
    </SpiceFlowProvider>
  );
}

function Purchase({ wallet, held, button, refresh, onClose }: Props) {
  const owner = getAddress(wallet);
  const { ready, authenticated, user, login, logout, connectWallet } = usePrivy();
  const { createWallet } = useCreateWallet();
  const { wallets, ready: loaded } = useWallets();
  const { setActiveWallet } = useActiveWallet();
  const flow = useContext(SpiceFlowProviderContext);
  const matches = (a?: string) => a?.toLowerCase() === owner.toLowerCase();
  const linked = user?.linkedAccounts.some(a => a.type === "wallet" && a.chainType === "ethereum" && a.connectorType !== "embedded" && matches(a.address));
  const external = wallets.find(w => w.connectorType !== "embedded" && matches(w.address));
  const active = matches(flow?.externalWalletAddress);
  const [amount, setAmount] = useState(held !== null && held < HOLDER_MIN ? String(HOLDER_MIN - held) : "");
  const tokens = /^[1-9]\d{0,19}$/.test(amount) ? BigInt(amount) * 10n ** 18n : 0n;
  const [quote, setQuote] = useState<LumeoQuote | null>(null);
  const [error, setError] = useState("");
  const [connectionError, setConnectionError] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [modal, setModal] = useState<"buy" | "status" | "withdraw" | null>(null);
  const closeMode = useRef<"wait" | "minimize" | "close">("close");
  const [receipt, setReceipt] = useState("");

  useEffect(() => {
    if (modal || !tokens || receipt) return;
    setError("");
    setQuote(null);
    const controller = new AbortController();
    const timer = setTimeout(() => {
      quoteLumeo(tokens, controller.signal).then((result) => {
        if (!controller.signal.aborted) setQuote(result);
      }).catch(() => {
        if (!controller.signal.aborted) setError("No quote available. Try another amount or check again shortly.");
      });
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [tokens, modal, receipt]);

  async function checkWallet() {
    if (!external || !linked || !active) throw new Error("Connect your signed-in Lumeo wallet.");
    const provider = await external.getEthereumProvider();
    const [accounts, session] = await Promise.all([
      provider.request({ method: "eth_accounts" }),
      fetch("/api/auth/session", { cache: "no-store", signal: AbortSignal.timeout(10000) }),
    ]);
    if (!matches(accounts[0]) || !session.ok || !matches((await session.json()).wallet)) {
      throw new Error("Return to the wallet you signed in with and check your Lumeo session.");
    }
  }

  const loading = !ready || (authenticated && !loaded);
  const setup = !authenticated ? "Sign in to Spice Flow" : !linked ? "Switch Spice Flow account"
    : !external || !active ? `Connect ${shortAddress(owner)}` : !flow?.embeddedWalletAddress ? "Create Spice Flow wallet" : null;
  async function connect() {
    setConnectionError("");
    setConnecting(true);
    try {
      if (!authenticated) login();
      else if (!linked) await logout();
      else if (!external) connectWallet();
      else if (!active) setActiveWallet(external);
      else await createWallet();
    } catch { setConnectionError("Could not connect. Check your wallet and try again."); }
    finally { setConnecting(false); }
  }

  return (
    <div className="grid w-full min-w-0 gap-3 text-[15px]">
      {receipt ? (
        <p role="status">$LUMEO delivered. <a className={link} href={`${AGENT_CHAIN.explorer}/tx/${receipt}`} target="_blank" rel="noreferrer">View receipt</a></p>
      ) : (
        <>
          <label className="grid gap-1 font-medium">Amount of $LUMEO
            <input inputMode="numeric" autoComplete="off" placeholder="Whole tokens" value={amount} disabled={!!modal}
              className="h-12 w-full rounded-xl border border-black/25 bg-white px-3 text-lg tabular-nums focus-visible:outline-[#b8400d]"
              onChange={e => { setAmount(e.target.value); setQuote(null); setError(""); }} />
          </label>
          {error ? <p role="alert" className="text-[#a3260b]">{error}</p> : !tokens ? <p>Enter a positive whole number.</p> :
            quote ? <p>Up to <strong>{formatEther(quote.maxEth)} ETH</strong> on Robinhood Chain, including a 1% price buffer. Review the fees next.</p>
              : <p role="status">Getting a quote…</p>}
        </>
      )}
      {modal === "status" ? (
        <button type="button" className={button} onClick={() => setModal("buy")}>View purchase status</button>
      ) : loading ? <p role="status">Checking Spice Flow…</p> : setup ? (
        <>
          <p>Sign in with <span className="whitespace-nowrap">{shortAddress(owner)}</span>. Spicenet uses Privy to share your Spice Flow wallet across participating apps.</p>
          {connectionError && <p role="alert" className="text-[#a3260b]">{connectionError}</p>}
          <button type="button" className={button} disabled={connecting} onClick={connect}>{setup}</button>
        </>
      ) : (
        <>
          {!receipt && <button type="button" className={button} disabled={!quote || !!error || !!modal} onClick={() => setModal("buy")}>Review in Spice Flow</button>}
          <button type="button" className={link} disabled={!!modal} onClick={() => { setQuote(null); setModal("withdraw"); }}>Withdraw Spice Flow balance</button>
        </>
      )}
      <button type="button" className={link} disabled={!!modal} onClick={onClose}>Close</button>
      {(modal === "buy" || modal === "status") && quote && (
        <SpiceSupply isOpen={modal === "buy"} title={`Buy ${BigInt(amount).toLocaleString("en-US")} $LUMEO`} actionLabel="Buy $LUMEO"
          subtitle={`Tokens and unused swap ETH go to ${shortAddress(owner)} on Robinhood Chain. “Pay with” shows your maximum spend before wallet gas.`}
          destinationToken={eth} amountDirection="output" amountInputMode="fixed" paymentAmount={formatEther(quote.maxEth)}
          recipient={owner} includeExternalWalletAssets includeCrossChainEmbeddedAssets
          buildActionCalls={(value, ctx) => [lumeoCall(quote, owner, value, ctx)]}
          submitDisabled={!!setup || loading || !!receipt} closeOnBackdropClick={false}
          onStateChange={s => {
            const pending = s.pending && s.actionId && s.statusStep !== "idle";
            closeMode.current = s.isExecuting || s.finalizing ? "wait"
              : s.finalizationError || s.submissionStatus === "unknown" || pending ? "minimize" : "close";
          }}
          onClose={() => {
            // Keep the SDK's submitted plan and retry-only receipt check mounted while minimized.
            if (closeMode.current === "wait") return;
            if (closeMode.current === "minimize") return setModal("status");
            setModal(null);
            setQuote(null);
          }}
          beforeSubmit={async () => {
            const latest = await quoteLumeo(quote.tokens);
            if (latest.eth > quote.maxEth) throw new Error("The price rose above your limit. Close and review a new quote.");
            await checkWallet();
          }}
          onSuccess={async hash => {
            await checkDelivery(hash, owner, quote.tokens);
            setReceipt(hash);
            const updated = await refresh();
            if (!updated || !matches(updated.wallet ?? undefined) || updated.tokens === null) throw new Error("Check your Lumeo balance again.");
            setModal(null);
            closeMode.current = "close";
          }} />
      )}
      {modal === "withdraw" && (
        <SpiceWithdraw isOpen destinationChainIds={chains} recipient={owner} onClose={() => setModal(null)}
          beforeSubmit={async ({ recipient }) => {
            if (!isAddressEqual(recipient, owner)) throw new Error("Withdraw to your signed-in wallet.");
            await checkWallet();
          }} />
      )}
    </div>
  );
}
