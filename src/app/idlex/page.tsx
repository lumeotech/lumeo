import type { Metadata } from "next";
import Link from "next/link";
import { LuArrowUpRight, LuCpu, LuFileCheck2, LuReceipt, LuScanSearch, LuSend } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import RefreshEvery from "@/components/RefreshEvery";
import { explorerUrl } from "@/lib/gpunode";
import { apiSources, IDLEX, siteSources, SOURCES_URL, type IdlexApi, type Source } from "@/lib/idlex-stats";
import { shortHash } from "@/lib/receipt";
import { networkStatus } from "@/server/compute/network";
import snapshot from "../../../brand/x/idlex-collab/stats.json";

export const metadata: Metadata = {
  title: "Lumeo × Idlex · Lumeo",
  description: "Lumeo's image jobs run on Idlex's GPU node network on Robinhood Chain. How a job flows, the latest jobs with their receipts and Explorer pages, and where every figure comes from.",
};
// Lumeo's own jobs and the Idlex API are read per request, so the build never calls the network or the database.
export const dynamic = "force-dynamic";

const IDLEX_SITE = "https://www.idlex.network";
const when = (iso: string | null) => (iso ? new Date(iso).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "");
// The snapshot keeps the stats card's wording; this one reads oddly on its own.
const LABEL: Record<string, string> = { "Jobs in those credits": "Jobs in node-reward rounds" };

async function readIdlexApi(): Promise<IdlexApi | null> {
  const get = async (path: string) => {
    const r = await fetch(`${IDLEX.api}/${path}`, { headers: { accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(4_000) });
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  };
  try {
    const [state, checks] = await Promise.all([get("state"), get("checks")]);
    return {
      state: { totals: { verified: String(state.totals.verified), nodes: String(state.totals.nodes) }, nodes: (state.nodes ?? []).map((n: { online: boolean }) => ({ online: !!n.online, caps: [] })) },
      checks: { models: (checks.models ?? []).map((m: { model: string; verified: number }) => ({ model: m.model, verified: Number(m.verified) })) },
      at: Math.floor(Date.now() / 1000),
    };
  } catch {
    return null;
  }
}

function Figure({ s }: { s: Source }) {
  const external = s.link.startsWith("http");
  return (
    <a href={s.link} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})} title={s.note}
      className="group flex flex-col justify-between gap-3 rounded-2xl bg-white/[0.04] p-4 sm:p-5 ring-1 ring-white/10 transition hover:ring-white/25 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none">
      <p className="text-sm text-muted-foreground">{LABEL[s.figure] ?? s.figure}</p>
      <p className="font-heading text-2xl font-extrabold tracking-tight tabular-nums sm:text-3xl">{s.value}</p>
      <p className="flex items-center gap-1 font-mono text-[11px] tracking-wider text-muted-foreground uppercase group-hover:text-foreground">
        {s.kind === "onchain" ? "Onchain tx" : s.kind}<LuArrowUpRight aria-hidden="true" className="size-3" />
      </p>
    </a>
  );
}

const STEPS = [
  { icon: LuSend, title: "Job", body: "Studio needs a background, or a Telegram group asks for a scene. Lumeo files it with the model, the size and its own job tag." },
  { icon: LuCpu, title: "GPU node", body: "A node on Idlex's network draws it. The network checks the picture before the job counts as verified." },
  { icon: LuReceipt, title: "Receipt", body: "Lumeo keeps the SHA-256 of the file on a receipt page. Hash the picture yourself and compare." },
  { icon: LuScanSearch, title: "Idlex Explorer", body: "The same job has its own page on the Idlex Explorer. Verified jobs are sealed onchain in Idlex's ProofLedger every 6 hours." },
];

export default async function IdlexPage() {
  const [s, api] = await Promise.all([networkStatus(6), readIdlexApi()]);
  const live: Source[] = [
    ...(s.lumeo ? [{ figure: "Lumeo jobs verified on GPU nodes", value: s.lumeo.jobsRendered.toLocaleString("en-US"), kind: "Lumeo API", link: "/api/compute/status", note: "lumeo.jobsRendered" } satisfies Source] : []),
    ...(api ? apiSources(api) : []),
  ];
  const onchain = siteSources(snapshot.sources as Source[]).filter((x) => x.kind === "onchain" && x.value !== "0");
  const jobs = s.lumeo?.recent ?? [];

  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[480px] bg-hero-glow" />
      <SiteHeader here="idlex" />
      <main className="mx-auto max-w-5xl space-y-16 px-4 pt-12 pb-20 sm:px-6">
        <section className="max-w-2xl space-y-5">
          <div className="flex items-center gap-3" aria-hidden="true">
            <img src="/lumeo-icon.svg" alt="" className="size-12" />
            <span className="font-heading text-2xl font-extrabold text-muted-foreground">×</span>
            <img src="/idlex-mark.svg" alt="" className="size-12" />
          </div>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">Lumeo × Idlex</h1>
          <p className="text-lg text-muted-foreground">
            Lumeo and Idlex are two teams working together. Lumeo makes brand visuals, and Idlex runs a GPU node network on Robinhood Chain. Lumeo&apos;s image jobs run on Idlex&apos;s nodes, and every one leaves a receipt here and a job page on the Idlex Explorer, so you can check the work instead of taking our word for it.
          </p>
          <div className="flex flex-wrap gap-3 text-sm">
            <a href={IDLEX_SITE} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-1.5 rounded-full bg-white px-5 font-medium text-black transition hover:bg-white/85">Visit Idlex<LuArrowUpRight aria-hidden="true" className="size-4" /></a>
            <Link href="/compute" className="inline-flex h-11 items-center rounded-full px-5 font-medium ring-1 ring-white/20 transition hover:ring-white/40">GPU nodes at work</Link>
          </div>
        </section>

        <section aria-labelledby="flow" className="space-y-5">
          <h2 id="flow" className="font-heading text-2xl font-extrabold tracking-tight">How a Lumeo job flows</h2>
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, i) => (
              <li key={step.title} className="relative rounded-2xl bg-white/[0.04] p-5 ring-1 ring-white/10">
                <p className="flex items-center gap-2 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
                  <step.icon aria-hidden="true" className="size-4 text-orange-300" />Step {i + 1}
                </p>
                <h3 className="mt-3 font-heading text-xl font-extrabold tracking-tight">{step.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="proof" className="space-y-8">
          <div className="max-w-2xl space-y-2">
            <h2 id="proof" className="font-heading text-2xl font-extrabold tracking-tight">Live proof</h2>
            <p className="text-muted-foreground">Every figure opens its source. This page reads itself again every minute.</p>
          </div>

          {live.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{live.map((x) => <Figure key={x.figure} s={x} />)}</div>
          ) : <p className="text-sm text-muted-foreground">Lumeo&apos;s jobs and the Idlex API could not be read just now.</p>}

          <div className="space-y-3">
            <h3 className="font-heading text-lg font-extrabold tracking-tight">Onchain, from Idlex&apos;s own contracts</h3>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{onchain.map((x) => <Figure key={x.figure} s={x} />)}</div>
            <p className="text-xs text-muted-foreground">
              Read {when(snapshot.readAt)} from Robinhood Chain, blocks {snapshot.blocks.from.toLocaleString("en-US")} to {snapshot.blocks.to.toLocaleString("en-US")}. Each figure links to the latest transaction behind it.{" "}
              <a href={SOURCES_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">How every figure was read</a>
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="font-heading text-lg font-extrabold tracking-tight">Latest Lumeo jobs</h3>
            {jobs.length ? (
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {jobs.map((r) => {
                  const explorer = explorerUrl(r.id);
                  return (
                    <li key={r.id} className="overflow-hidden rounded-2xl ring-1 ring-white/10">
                      <Link href={r.receipt} className="relative block aspect-video bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none" aria-label={`Receipt for job ${shortHash(r.id)}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {r.image && <img src={r.image} alt={`Picture a GPU node drew for ${r.askedBy}, ${r.width} × ${r.height}`} width={r.width} height={r.height} loading="lazy" className="absolute inset-0 size-full object-cover" />}
                      </Link>
                      <div className="space-y-2 px-4 py-3 text-xs">
                        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-mono">{shortHash(r.id)}</span>
                          <span className="text-muted-foreground">{r.model} · {r.width} × {r.height}</span>
                          <span className="ml-auto text-muted-foreground">{when(r.verifiedAt)}</span>
                        </p>
                        <p className="flex flex-wrap gap-2">
                          <Link href={r.receipt} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 ring-1 ring-white/15 transition hover:ring-white/35"><LuFileCheck2 aria-hidden="true" className="size-3.5 text-emerald-300" />Receipt</Link>
                          {explorer && <a href={explorer} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 ring-1 ring-white/15 transition hover:ring-white/35"><LuScanSearch aria-hidden="true" className="size-3.5 text-lime-300" />Idlex Explorer</a>}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-sm text-muted-foreground">No verified Lumeo job to show yet.</p>}
          </div>
        </section>

        <section aria-labelledby="get" className="space-y-5">
          <div className="max-w-2xl space-y-2">
            <h2 id="get" className="font-heading text-2xl font-extrabold tracking-tight">What holders and node owners get</h2>
            <p className="text-muted-foreground">Both are rolling out now. They go live one step at a time, and each step will show up here when it does.</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-2xl bg-white/[0.04] p-6 ring-1 ring-white/10">
              <h3 className="font-heading text-xl font-extrabold tracking-tight">Whitelisted wallets: NVDA</h3>
              <p className="mt-2 text-sm text-muted-foreground">Part of the $IDLEX drawn for each Lumeo job is a collab bonus. It is swapped into NVDA the way Idlex&apos;s Holder Vault does it, and goes to Lumeo&apos;s whitelisted wallets first. All $LUMEO holders come later.</p>
              <Link href="/holders" className="mt-4 inline-flex h-10 items-center text-sm font-medium underline underline-offset-4">Holder access</Link>
            </div>
            <div className="rounded-2xl bg-white/[0.04] p-6 ring-1 ring-white/10">
              <h3 className="font-heading text-xl font-extrabold tracking-tight">Idlex node owners: $LUMEO</h3>
              <p className="mt-2 text-sm text-muted-foreground">Node owners whose GPUs run Lumeo jobs will also earn $LUMEO through Idlex&apos;s node rewards. Idlex builds and runs that part.</p>
              <a href={IDLEX_SITE} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex h-10 items-center gap-1 text-sm font-medium underline underline-offset-4">Run a node with Idlex<LuArrowUpRight aria-hidden="true" className="size-3.5" /></a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
      <RefreshEvery seconds={60} />
    </div>
  );
}
