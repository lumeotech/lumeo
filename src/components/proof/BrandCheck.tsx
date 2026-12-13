"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { FaXTwitter } from "react-icons/fa6";
import { LuArrowRight, LuCheck, LuCircleCheck, LuCircleX, LuCopy, LuGlobe, LuLoaderCircle, LuShieldQuestion } from "react-icons/lu";
import type { IconType } from "react-icons";
import { writeClipboard } from "@/components/ContractAddress";
import LogoTile from "@/components/chain-hub/LogoTile";
import { Button } from "@/components/ui/button";
import { projectPath } from "@/lib/chain-hub";
import { forBrand, proven, VERDICT, type Answer, type TokenAnswer, type Tone } from "@/lib/brand-check";
import { cn } from "@/lib/utils";

const TONE: Record<Tone, { icon: IconType; text: string; panel: string }> = {
  good: { icon: LuCircleCheck, text: "text-emerald-300", panel: "bg-emerald-400/[0.07] ring-emerald-400/30" },
  bad: { icon: LuCircleX, text: "text-red-300", panel: "bg-red-400/[0.08] ring-red-400/40" },
  unsure: { icon: LuShieldQuestion, text: "text-amber-200", panel: "bg-amber-400/[0.06] ring-amber-400/25" },
};
const EXAMPLES = ["@texelrun", "lumeo.technology"];

/**
 * Brand check: one field for an X account, a website, a post or a contract, and an answer that says whose brand it is and
 * how we know (src/lib/brand-check.ts). `sync` keeps the question in the address (/check?q=…), so an answer can be shared
 * as a link. `brand` is for a brand's own page: what belongs to another brand is then answered with "not this one".
 */
export default function BrandCheck({ sync = false, brand, className }: { sync?: boolean; brand?: { token: string; name: string }; className?: string }) {
  const [q, setQ] = useState("");
  const [state, setState] = useState<{ step: "idle" } | { step: "busy" } | { step: "done"; answer: Answer } | { step: "error"; message: string }>({ step: "idle" });
  const run = useRef(0);
  const id = useId();

  async function ask(input: string) {
    const text = input.trim();
    if (!text) return;
    const mine = ++run.current;
    setQ(text);
    setState({ step: "busy" });
    if (sync) window.history.replaceState(null, "", `?q=${encodeURIComponent(text)}`);
    let next: typeof state;
    try {
      const r = await fetch(`/api/brand-check?q=${encodeURIComponent(text)}`);
      const j = await r.json();
      next = r.ok ? { step: "done", answer: j as Answer } : { step: "error", message: String(j.error ?? "The check did not answer. Try again.") };
    } catch { next = { step: "error", message: "The check did not answer. Look at your connection, then try again." }; }
    if (run.current === mine) setState(next);
  }

  // A shared link asks its question on arrival.
  useEffect(() => {
    const shared = sync ? new URLSearchParams(window.location.search).get("q") : null;
    if (shared) void ask(shared);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={cn("text-left", className)}>
      <form role="search" onSubmit={(e) => { e.preventDefault(); void ask(q); }} className="flex items-center gap-2 rounded-2xl bg-card p-2 ring-1 ring-white/15 transition-shadow focus-within:ring-2 focus-within:ring-orange-400/60">
        <label htmlFor={id} className="sr-only">An X account, a website, a post or a contract</label>
        <input id={id} value={q} onChange={(e) => setQ(e.target.value)} placeholder="@account, website, post or contract" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={300}
          className="h-12 min-w-0 flex-1 bg-transparent px-3 text-base outline-none placeholder:text-muted-foreground/80 sm:text-lg" />
        <Button type="submit" size="lg" disabled={!q.trim() || state.step === "busy"} className="h-12 shrink-0 rounded-xl px-5 text-base">
          {state.step === "busy" ? <LuLoaderCircle aria-hidden="true" className="animate-spin" /> : null}Check
        </Button>
      </form>
      {!brand && <p className="mt-3 flex flex-wrap items-center gap-x-1 text-sm text-muted-foreground">
        <span className="mr-1">Try</span>
        {EXAMPLES.map((x) => <button key={x} type="button" onClick={() => void ask(x)} className="min-h-11 rounded-lg px-2 font-mono text-[13px] text-foreground/85 underline decoration-white/25 underline-offset-4 outline-none hover:decoration-white focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9">{x}</button>)}
      </p>}

      <div aria-live="polite">
        {state.step === "busy" && <p className="mt-3 rounded-2xl bg-white/[0.04] p-5 text-sm text-muted-foreground">Reading the brand's website and links…</p>}
        {state.step === "error" && <p className="mt-3 rounded-2xl bg-amber-400/[0.06] p-5 text-sm ring-1 ring-amber-400/25">{state.message}</p>}
        {state.step === "done" && <Result a={brand ? forBrand(state.answer, brand) : state.answer} />}
      </div>
    </div>
  );
}

function Result({ a }: { a: Answer }) {
  const t = TONE[a.tone], brands = a.tokens.filter(proven), yours = brands.length ? undefined : a.tokens.find((x) => x.hub);
  return (
    <section className="mt-3">
      <div className={cn("flex gap-3 rounded-2xl p-5 ring-1", t.panel)}>
        <t.icon aria-hidden="true" className={cn("mt-0.5 size-6 shrink-0", t.text)} />
        <div className="min-w-0">
          <h3 className="font-heading text-xl leading-tight font-extrabold tracking-tight text-balance break-words sm:text-2xl">{a.title}</h3>
          <p className="mt-1.5 text-[15px] leading-relaxed break-words text-foreground/80">{a.detail}</p>
          {yours && <Link href={`${projectPath(yours.token)}#claim`} className={cn(link, "mt-1 text-sm")}>Is {yours.name} yours? Claim the brand<LuArrowRight aria-hidden="true" className="size-3.5" /></Link>}
        </div>
      </div>
      {brands.length > 0 && <ul className="mt-2 divide-y divide-white/10 px-5">{brands.map((x) => <Brand key={x.token} t={x} />)}</ul>}
      <p className="mt-3 px-5 text-xs text-muted-foreground">This says whose brand something is. It is not a safety check, and not advice to buy.</p>
    </section>
  );
}

const link = "inline-flex min-h-11 items-center gap-1.5 underline decoration-white/25 underline-offset-4 hover:decoration-white sm:min-h-8";

/** A proven brand and what is its own: the website, the account the website links to, the contract. */
function Brand({ t }: { t: TokenAnswer }) {
  const [copied, setCopied] = useState(false);
  return (
    <li className="flex gap-4 py-5">
      <LogoTile token={t.token} name={t.name} hasLogo={t.hub} colors={[]} className="size-14 sm:size-20" />
      <div className="min-w-0 flex-1">
        <p className="font-heading text-xl leading-tight font-extrabold tracking-tight break-words">{t.name}</p>
        <p className="mt-0.5 text-sm text-emerald-300">{VERDICT[t.verdict].label}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-5 text-sm">
          {t.website && <a href={`https://${t.website}`} target="_blank" rel="noopener noreferrer nofollow" className={link}><LuGlobe aria-hidden="true" className="size-3.5" />{t.website}</a>}
          {t.x && t.xOnSite && <a href={`https://x.com/${t.x}`} target="_blank" rel="noopener noreferrer nofollow" className={link}><FaXTwitter aria-hidden="true" className="size-3.5" />@{t.x}</a>}
          {t.hub && <Link href={projectPath(t.token)} className={link}>Brand page<LuArrowRight aria-hidden="true" className="size-3.5" /></Link>}
        </div>
        <button type="button" onClick={() => void writeClipboard(t.token).then((ok) => { if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1500); } })} aria-label={`Copy ${t.name}'s contract ${t.token}`}
          className="inline-flex min-h-11 max-w-full items-center gap-2 rounded text-left font-mono text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8">
          <span className="break-all">{t.token}</span>{copied ? <LuCheck aria-hidden="true" className="size-3.5 shrink-0 text-emerald-300" /> : <LuCopy aria-hidden="true" className="size-3.5 shrink-0" />}
        </button>
      </div>
    </li>
  );
}
