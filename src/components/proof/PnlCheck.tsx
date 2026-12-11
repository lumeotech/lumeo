"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LuCircleCheck, LuCircleX, LuLoaderCircle, LuSearch, LuShieldCheck, LuShieldQuestion, LuWallet } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AGENT_CHAIN, exactUnits, isAddress } from "@/lib/agent";
import type { Box, OcrLine } from "@/lib/figure-read";
import { figuresOf, howFar, judgePnl, showFigure, type ChainFigures, type FigureCheck, type PnlVerdict } from "@/lib/pnl-check";
import { verifiedWords } from "@/lib/pnl-card";
import { pnlPath, shortAddr, signedUnits, type Asset, type Pnl } from "@/lib/pnl";
import type { WalletRead } from "@/lib/wallet-read";
import { cn } from "@/lib/utils";

/**
 * /check for PnL screenshots (update 42). With a Lumeo PnL card (its QR names the trades) the chain is read at once.
 * With any other screenshot the visitor names the wallet and the token, and the browser reads that wallet's trades of
 * the token in a recent window. Either way the figures on the image are read with OCR in the browser and judged
 * against the chain: matches, doesn't match (which figure, by how much), or can't verify (and why).
 */

export type Bmp = { src: CanvasImageSource; width: number; height: number };
export type Mark = { box: Box; color: string };
const COLOR: Record<FigureCheck["status"], string> = { match: "#34d399", mismatch: "#f87171", unsure: "#fbbf24" };
const LABEL: Record<FigureCheck["figure"], string> = { return: "Return", pnl: "PnL", usd: "PnL in dollars" };
const WINDOWS = [{ hours: 1, label: "1 hour" }, { hours: 6, label: "6 hours" }, { hours: 24, label: "24 hours" }];

type Chain = { pnl: Pnl | null; token: Asset; quote: Asset | null; figures: ChainFigures | null; holding: bigint | null; wallet: string; note: string | null; buys: number; sells: number; bought: bigint; sold: bigint };

export default function PnlCheck({ bmp, trades, onMarks }: { bmp: Bmp; trades: string[] | null; onMarks: (m: Mark[]) => void }) {
  const [lines, setLines] = useState<OcrLine[] | null>(null);
  const [ocrFailed, setOcrFailed] = useState(false);
  const [chain, setChain] = useState<Chain | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wallet, setWallet] = useState("");
  const [token, setToken] = useState("");
  const [hours, setHours] = useState(6);

  // The figures on the image, read once per image.
  useEffect(() => {
    let live = true;
    import("./ocr").then(({ readLines }) => readLines(bmp.src, bmp.width, bmp.height)).then((l) => { if (live) setLines(l); }).catch((e) => {
      console.warn("Lumeo /check: the PnL figures could not be read", e);
      if (live) setOcrFailed(true);
    });
    return () => { live = false; };
  }, [bmp]);

  // A Lumeo card: its trades, as the card printed them, and what the wallet holds now.
  useEffect(() => {
    if (!trades) return;
    const ac = new AbortController();
    setStep("Reading the card's trades from the chain…");
    import("@/lib/pnl-read").then(async ({ readPnl, holdingOf }) => {
      const r = await readPnl(trades, { signal: ac.signal, onStep: setStep });
      const holding = await holdingOf(r.pnl.token, r.pnl.wallet, ac.signal).catch(() => null);
      const w = verifiedWords(r);
      const net = Number(exactUnits(r.pnl.net, r.quote.decimals));
      const usdPerQuote = r.usdE6 !== null && net ? Number(r.usdE6) / 1e6 / net : null;
      const p = r.pnl;
      setChain({
        pnl: p, token: r.token, quote: r.quote, holding, wallet: p.wallet, note: null,
        figures: figuresOf(p, r.quote, usdPerQuote, true, null, { pct: w.pct, pnl: w.pnl, usd: w.usd }),
        buys: p.trades.filter((t) => t.side === "buy").length, sells: p.trades.filter((t) => t.side === "sell").length, bought: p.bought, sold: p.sold,
      });
    }).catch((e) => { if (!ac.signal.aborted) setError((e as Error).message); }).finally(() => { if (!ac.signal.aborted) setStep(null); });
    return () => ac.abort();
  }, [trades]);

  async function readWalletNow() {
    setError(null); setChain(null);
    try {
      const { readWallet } = await import("@/lib/wallet-read");
      const r: WalletRead = await readWallet(wallet, token, hours, { onStep: setStep });
      const p = r.position;
      setChain({
        pnl: p.pnl, token: r.token, quote: r.quote, figures: r.figures, holding: p.end, wallet: wallet.toLowerCase(),
        note: `Read from block ${r.from.toLocaleString("en-US")} to ${r.to.toLocaleString("en-US")}, the last ${r.window}.`,
        buys: p.buys, sells: p.sells, bought: p.bought, sold: p.sold,
      });
      if (!r.figures) setError(p.why);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStep(null);
    }
  }

  const verdict: PnlVerdict | null = chain?.figures && lines ? judgePnl(lines, chain.figures) : chain?.figures && ocrFailed ? judgePnl([], chain.figures) : null;
  useEffect(() => { onMarks(verdict ? verdict.checks.map((c) => ({ box: c.claim.box, color: COLOR[c.status] })) : []); }, [verdict?.kind, verdict?.checks.length, onMarks]); // eslint-disable-line react-hooks/exhaustive-deps

  const t = chain?.token, q = chain?.quote;
  return (
    <section className={cn("space-y-4 rounded-3xl bg-card p-5 ring-1", trades ? "ring-emerald-400/25" : "ring-white/10")}>
      {trades ? (
        <>
          <p className="flex items-center gap-2 font-mono text-xs tracking-wider text-emerald-300 uppercase"><LuShieldCheck className="size-3.5" />Lumeo PnL card found</p>
          <p className="text-xs text-muted-foreground">Its code names {trades.length} trades. Lumeo reads them from {AGENT_CHAIN.name} again and compares the figures on the image with them.</p>
        </>
      ) : (
        <>
          <p className="flex items-center gap-2 font-mono text-xs tracking-wider text-muted-foreground uppercase"><LuWallet className="size-3.5" />A PnL screenshot from another app?</p>
          <p className="text-sm text-muted-foreground">Give the wallet and the token. Lumeo reads that wallet&apos;s trades of the token on {AGENT_CHAIN.name} and compares them with the figures on the image.</p>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void readWalletNow(); }}>
            <div className="space-y-1">
              <label htmlFor="pnl-wallet" className="text-xs text-muted-foreground">Wallet</label>
              <Input id="pnl-wallet" value={wallet} spellCheck={false} onChange={(e) => setWallet(e.target.value.trim())} placeholder="0x… the wallet that traded" className="h-10 border-0 bg-white/[0.05] font-mono text-xs ring-1 ring-white/10" />
            </div>
            <div className="space-y-1">
              <label htmlFor="pnl-token" className="text-xs text-muted-foreground">Token contract</label>
              <Input id="pnl-token" value={token} spellCheck={false} onChange={(e) => setToken(e.target.value.trim())} placeholder="0x… the token's address, not its ticker" className="h-10 border-0 bg-white/[0.05] font-mono text-xs ring-1 ring-white/10" />
            </div>
            <fieldset className="space-y-1">
              <legend className="text-xs text-muted-foreground">Look back</legend>
              <div className="grid grid-cols-3 gap-1 rounded-full bg-black/30 p-1 ring-1 ring-white/10">
                {WINDOWS.map((w) => (
                  <button key={w.hours} type="button" aria-pressed={hours === w.hours} onClick={() => setHours(w.hours)}
                    className={cn("min-h-9 rounded-full px-2 text-xs transition", hours === w.hours ? "bg-white text-black" : "text-muted-foreground hover:text-foreground")}>{w.label}</button>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground">{hours === 24 ? "24 hours takes a few minutes to read." : "Older trades need a longer window."}</p>
            </fieldset>
            <Button type="submit" disabled={!isAddress(wallet) || !isAddress(token) || !!step} className="h-10 w-full rounded-full">
              {step ? <LuLoaderCircle className="animate-spin" /> : <LuSearch />}{step ? "Reading…" : "Check against the chain"}
            </Button>
          </form>
        </>
      )}

      {step && <p className="flex items-center gap-2 text-sm" role="status"><LuLoaderCircle className="size-4 shrink-0 animate-spin" />{step}</p>}
      {error && !verdict && (
        <div className="rounded-2xl bg-amber-400/[0.06] p-3 ring-1 ring-amber-400/25">
          <p className="flex items-center gap-2 text-sm font-semibold"><LuShieldQuestion className="size-4 shrink-0 text-amber-300" />Can&apos;t verify</p>
          <p className="mt-1 text-sm text-muted-foreground">{error}</p>
        </div>
      )}
      {chain?.figures && !verdict && <p className="flex items-center gap-2 text-sm"><LuLoaderCircle className="size-4 animate-spin" />Reading the figures on the image…</p>}
      {verdict && <VerdictBox v={verdict} />}

      {chain && t && (
        <dl className="space-y-1.5 text-xs">
          <Fact k="Wallet">{shortAddr(chain.wallet)}</Fact>
          <Fact k="Token">{t.symbol} <span className="font-mono text-muted-foreground">{t.address.slice(0, 8)}…{t.address.slice(-4)}</span></Fact>
          <Fact k="Buys">{chain.buys ? `${chain.buys} · ${signedUnits(chain.bought, t.decimals, 2, false)} ${t.symbol}${chain.pnl && q ? ` for ${signedUnits(chain.pnl.cost, q.decimals, 6, false)} ${q.symbol}` : ""}` : "None"}</Fact>
          <Fact k="Sells">{chain.sells ? `${chain.sells} · ${signedUnits(chain.sold, t.decimals, 2, false)} ${t.symbol}${chain.pnl && q ? ` for ${signedUnits(chain.pnl.proceeds, q.decimals, 6, false)} ${q.symbol}` : ""}` : "None"}</Fact>
          {chain.figures && <Fact k="Realized PnL">{showFigure(chain.figures.pnl, chain.figures.quote)} · {showFigure(chain.figures.pct, "%")}{chain.figures.usd !== null ? ` · ≈ ${showFigure(chain.figures.usd, "USD")}` : ""}</Fact>}
          <Fact k="Holds now">{chain.holding === null ? "Unknown" : chain.holding === 0n ? "None" : `${signedUnits(chain.holding, t.decimals, 2, false)} ${t.symbol}`}</Fact>
          {chain.note && <p className="pt-1 text-[11px] text-muted-foreground">{chain.note}</p>}
        </dl>
      )}
      {trades && chain && <Link href={pnlPath(trades)} className="inline-flex items-center gap-1 text-xs text-emerald-300 underline underline-offset-4"><LuShieldCheck className="size-3.5" />Proof page</Link>}
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Lumeo says &ldquo;doesn&apos;t match&rdquo; only when the chain clearly says otherwise. Apps count fees and averages in different ways, so small gaps are not called out. Trades on an exchange stay on its own books, not on a chain: those screenshots can&apos;t be checked here.
      </p>
    </section>
  );
}

function Fact({ k, children }: { k: string; children: React.ReactNode }) {
  return <div className="flex justify-between gap-3"><dt className="shrink-0 text-muted-foreground">{k}</dt><dd className="text-right break-words">{children}</dd></div>;
}

function VerdictBox({ v }: { v: PnlVerdict }) {
  const rows = v.checks.map((c) => (
    <li key={c.figure}>
      <span className="font-semibold">{LABEL[c.figure]}:</span>{" "}
      <span>the image reads {showFigure(c.read, c.unit)}, the chain says {showFigure(c.chain, c.unit)}{c.status === "mismatch" ? ` (${howFar(c)})` : c.status === "unsure" ? (c.sure ? " (differs, but not clearly)" : " (not read surely)") : ""}.</span>
    </li>
  ));
  const note = <p className="mt-1.5 text-[11px] text-muted-foreground">Read in your browser with OCR. The outlined figures on the image are what was read.</p>;
  if (v.kind === "match") return (
    <div className="rounded-2xl bg-emerald-400/[0.07] p-3 ring-1 ring-emerald-400/30">
      <p className="flex items-center gap-2 text-sm font-semibold text-emerald-300"><LuCircleCheck className="size-4 shrink-0" />Matches the chain</p>
      <ul className="mt-1.5 space-y-1 text-sm">{rows}</ul>{note}
    </div>
  );
  if (v.kind === "mismatch") return (
    <div className="rounded-2xl bg-red-400/[0.08] p-3 ring-1 ring-red-400/40">
      <p className="flex items-center gap-2 text-sm font-semibold text-red-300"><LuCircleX className="size-4 shrink-0" />Doesn&apos;t match the chain</p>
      <ul className="mt-1.5 space-y-1 text-sm">{rows}</ul>
      <p className="mt-1.5 text-sm">The chain clearly says something else. Treat the figure on this image as wrong.</p>{note}
    </div>
  );
  return (
    <div className="rounded-2xl bg-amber-400/[0.06] p-3 ring-1 ring-amber-400/25">
      <p className="flex items-center gap-2 text-sm font-semibold"><LuShieldQuestion className="size-4 shrink-0 text-amber-300" />Can&apos;t verify</p>
      {v.reason && <p className="mt-1 text-sm text-muted-foreground">{v.reason}</p>}
      {rows.length > 0 && <ul className="mt-1.5 space-y-1 text-sm">{rows}</ul>}
    </div>
  );
}
