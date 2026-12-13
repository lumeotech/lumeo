import type { Metadata } from "next";
import { LuArrowRight, LuExternalLink, LuFlame, LuInfo, LuScanLine, LuShieldCheck, LuSparkles } from "react-icons/lu";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import BadgeSnippet from "@/components/proof/BadgeSnippet";
import CheckFile from "@/components/proof/CheckFile";
import { AGENT_CHAIN, isTxHash } from "@/lib/agent";
import { isExampleTx, type Proof, type ProofEvent } from "@/lib/proof";
import { allow, clientIp } from "@/lib/rate";
import { proofError, readProof } from "@/server/agent/proof";

/**
 * /p/<tx>: the public proof page behind every visual made from a transaction. It reads the transaction from Robinhood
 * Chain (cached: a mined transaction never changes) and shows the figure as Lumeo prints it, so anyone who sees the
 * post can check the number on the image against the chain. Read-only: no wallet, no sign-in.
 */
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ tx: string }> };

const verb = (e: ProofEvent) => (e.kind === "burn" ? "burned" : "minted");
const utc = (t: number) => new Date(t * 1000).toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");

async function load(tx: string): Promise<{ proof: Proof } | { error: string }> {
  try {
    return { proof: (await readProof(tx)).proof };
  } catch (e) {
    return { error: proofError(e).error };
  }
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { tx } = await params;
  if (!isTxHash(tx)) return { title: "Proof · Lumeo" };
  const r = await load(tx);
  const e = "proof" in r ? r.proof.events[0] : undefined;
  const title = e ? `Proof: ${e.mustRead} ${verb(e)}` : "Proof · Lumeo";
  return { title, description: `Checked on ${AGENT_CHAIN.name}: what transaction ${tx.slice(0, 10)}… says, read from the chain.` };
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 border-t border-white/[0.06] py-3 sm:grid-cols-[160px_1fr] sm:gap-4">
      <dt className="text-xs tracking-wide text-muted-foreground uppercase">{k}</dt>
      <dd className="min-w-0 text-sm break-all">{children}</dd>
    </div>
  );
}

function EventCard({ e, time }: { e: ProofEvent; time: number | null }) {
  const token = `${AGENT_CHAIN.explorer}/token/${e.token.address}`;
  return (
    <section className="rounded-3xl bg-card p-6 ring-1 ring-white/10 sm:p-8">
      <p className="flex items-center gap-2 font-mono text-xs tracking-wider text-orange-300 uppercase"><LuFlame aria-hidden="true" className="size-3.5" />{e.kind}</p>
      <div className="mt-4 rounded-2xl bg-black/30 p-5 ring-1 ring-white/10">
        <p className="text-xs text-muted-foreground">The figure on the image must read</p>
        <p className="mt-1 font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">{e.mustRead}</p>
        <p className="mt-2 text-xs text-muted-foreground">The exact amount cut to two decimals, never rounded up, so it is never more than what happened.</p>
      </div>
      <dl className="mt-6">
        <Row k="Exact amount"><span className="font-mono">{e.exact}</span> {e.token.symbol}</Row>
        <Row k="Event">{e.kind === "burn" ? <>Sent to the burn address <span className="font-mono">{e.to}</span>, so the tokens can never move again.</> : <>New supply, minted to <span className="font-mono">{e.to}</span>.</>}</Row>
        <Row k="Token"><a href={token} target="_blank" rel="noreferrer" className="underline underline-offset-4">{e.token.name || "Unnamed token"}</a> <span className="font-mono text-muted-foreground">{e.token.address}</span></Row>
        <Row k="Block">{e.block.toLocaleString("en-US")}{time ? ` · ${utc(time)}` : ""}</Row>
        <Row k="Transaction"><a href={e.explorer} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono underline underline-offset-4">{e.tx}<LuExternalLink aria-hidden="true" className="size-3.5 shrink-0" /></a></Row>
      </dl>
    </section>
  );
}

export default async function ProofPage({ params }: Params) {
  const { tx } = await params;
  if (!isTxHash(tx)) notFound();
  const ip = clientIp(await headers());
  const r = allow(`proof-page:${ip}`, 120, 3_600_000) ? await load(tx) : { error: "Too many proof pages from this address. Try again in a few minutes." };

  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-hero-glow" />
      <SiteHeader cta={{ href: "/try", label: "Try it", icon: LuSparkles }} />
      {/* data-final: the figure was read from the chain, so cloudflare/edge-cache.ts may keep this page. Never on an error. */}
      <main data-final={("proof" in r && r.proof.events.length > 0) || undefined} className="mx-auto max-w-3xl space-y-8 px-4 pt-12 pb-20 sm:px-6">
        <div className="space-y-3">
          <p className="flex items-center gap-2 font-mono text-xs tracking-wider text-emerald-300 uppercase"><LuShieldCheck aria-hidden="true" className="size-3.5" />Proof · read from {AGENT_CHAIN.name}</p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-5xl">
            {"proof" in r && r.proof.events[0] ? <>{r.proof.events[0].mustRead} {verb(r.proof.events[0])}</> : "What this transaction says"}
          </h1>
          <p className="text-muted-foreground">This page reads the transaction from the chain, not from the image. If a visual shows a different number, the visual is wrong.</p>
        </div>

        {isExampleTx(tx) && (
          <section role="note" className="space-y-3 rounded-2xl bg-sky-400/[0.06] p-5 text-sm ring-1 ring-sky-400/25">
            <p className="flex items-center gap-2 font-semibold"><LuInfo aria-hidden="true" className="size-4 text-sky-300" />This is Lumeo&apos;s example transaction</p>
            <p className="text-muted-foreground">A public past burn that Lumeo uses in its demos: /try and Design open with it, and the sample visuals in Lumeo&apos;s own posts carry its QR code. If you scanned or dropped one of those, this is where it points. It says nothing about your image.</p>
            <div className="flex flex-wrap gap-2">
              <Link href="/check#image" className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-medium ring-1 ring-white/10 hover:bg-white/[0.1]"><LuScanLine aria-hidden="true" className="size-3.5" />Check your own image</Link>
              <Link href="/studio" className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-medium ring-1 ring-white/10 hover:bg-white/[0.1]"><LuSparkles aria-hidden="true" className="size-3.5" />Make visuals with your brand</Link>
            </div>
          </section>
        )}

        {"error" in r ? (
          <p className="rounded-2xl bg-amber-400/[0.06] p-5 text-sm ring-1 ring-amber-400/25">{r.error}</p>
        ) : r.proof.events.length === 0 ? (
          <p className="rounded-2xl bg-white/[0.03] p-5 text-sm ring-1 ring-white/10">This transaction has no burn or mint of a token{r.proof.block ? ` (block ${r.proof.block.toLocaleString("en-US")})` : ""}. Lumeo only makes visuals from burns and mints.</p>
        ) : (
          r.proof.events.map((e) => <EventCard key={e.id} e={e} time={r.proof.time} />)
        )}

        {"proof" in r && r.proof.events.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-heading text-xl font-extrabold tracking-tight">Put the proof on your site</h2>
            <p className="text-sm text-muted-foreground">A small &quot;Verified by Lumeo&quot; badge for your website. It opens this page, so a visitor can check the figure on your visual against the chain.</p>
            <BadgeSnippet tx={tx} />
          </section>
        )}

        {"proof" in r && r.proof.events.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-heading text-xl font-extrabold tracking-tight">Have the original file?</h2>
            <p className="text-sm text-muted-foreground">Images posted on X are recompressed, so this link is the proof that survives posting. If you have the file as it was exported, with its receipt, check it here.</p>
            <CheckFile tx={tx} exacts={r.proof.events.map((e) => e.exact)} />
          </section>
        )}

        <Link href="/check#image" className="group flex items-center justify-between rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/10 transition hover:bg-white/[0.06]">
          <span><span className="block font-semibold">Only have a screenshot?</span><span className="text-sm text-muted-foreground">Visuals made from a transaction carry a QR code to this page. Scan it, or drop the screenshot on /check.</span></span>
          <LuScanLine aria-hidden="true" className="size-5 transition group-hover:scale-110" />
        </Link>

        <Link href="/try" className="group flex items-center justify-between rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/10 transition hover:bg-white/[0.06]">
          <span><span className="block font-semibold">Make a visual from any transaction</span><span className="text-sm text-muted-foreground">No account, no wallet. Paste a hash, pick a kit, download.</span></span>
          <LuArrowRight aria-hidden="true" className="size-5 transition group-hover:translate-x-1" />
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}
