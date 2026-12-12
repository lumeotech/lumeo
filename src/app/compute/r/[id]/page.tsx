import type { Metadata } from "next";
import { LuCpu, LuSparkles } from "react-icons/lu";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import CheckOutput from "@/components/compute/CheckOutput";
import { explorerUrl, isJobId } from "@/lib/gpunode";
import { isUpscale } from "@/server/compute/jobs";
import { jobStore, outputPath } from "@/server/compute/store";

/**
 * The public receipt of one Studio background rendered on GPU nodes: the job id, the exact request the GPU saw, when
 * it was filed and verified, and the SHA-256 Lumeo computed of the output. "Check" fetches the image in the visitor's
 * browser and hashes it there.
 */
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: `GPU receipt ${id.slice(0, 10)}… · Lumeo`, description: "A background rendered on GPU nodes for Lumeo, with the job, the request and the SHA-256 of the output." };
}

const when = (iso: string | null) => (iso ? new Date(iso).toISOString().replace("T", " ").slice(0, 19) + " UTC" : "–");

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 px-5 py-3 sm:grid-cols-[160px_1fr] sm:gap-4">
      <dt className="text-xs text-muted-foreground">{k}</dt>
      <dd className="min-w-0 font-mono text-[13px] [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isJobId(id)) notFound();
  const j = await jobStore().get(id).catch(() => null);
  if (!j) notFound();
  const verified = j.status === "verified";
  const img = outputPath(j.outputUrl);
  const secs = j.endedAt ? Math.round((Date.parse(j.endedAt) - Date.parse(j.createdAt)) / 100) / 10 : null;
  const upId = j.upscaledAs && j.upscaledAs !== "pending" && j.upscaledAs !== "none" ? j.upscaledAs : null;
  const up = upId ? await jobStore().get(upId).catch(() => null) : null;
  const upImg = up?.status === "verified" && up.outputSha256 ? outputPath(up.outputUrl) : null;
  const explorer = explorerUrl(j.id);
  const link = "underline underline-offset-2 hover:text-foreground";
  return (
    <div className="relative min-h-screen">
      <SiteHeader here="receipt" cta={{ href: "/compute", label: "Compute status", icon: LuCpu }} />
      <main className="mx-auto max-w-5xl space-y-8 px-4 pt-12 pb-20 sm:px-6">
        <div className="max-w-2xl space-y-3">
          <p className={verified ? "font-mono text-xs tracking-wider text-emerald-300 uppercase" : "font-mono text-xs tracking-wider text-amber-300 uppercase"}>GPU receipt · {j.status}</p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-5xl">{verified ? "Rendered on GPU nodes, verified" : `Job ${j.status}`}</h1>
          <p className="text-muted-foreground">{isUpscale(j.params)
            ? "The upscale step of a Studio background: the picture a GPU node already rendered, made larger. Nothing else was sent."
            : "A Studio background. The GPU got only the request below: a palette described in words, a size and a seed. No logo, no headline."}</p>
          {explorer && <p><a href={explorer} target="_blank" rel="noopener" className="text-sm font-medium text-emerald-300 underline underline-offset-4">Open this job in the Idlex Explorer</a></p>}
        </div>
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <dl className="divide-y divide-white/10 rounded-2xl ring-1 ring-white/10">
            <Row k="Job id">{j.id}</Row>
            <Row k="Status">{j.status}{j.retriedAs && j.retriedAs !== "pending" && j.retriedAs !== "none" && <> · filed again as <Link className="underline underline-offset-2" href={`/compute/r/${j.retriedAs}`}>{j.retriedAs.slice(0, 10)}…</Link></>}{j.retryOf && <> · retry of <Link className="underline underline-offset-2" href={`/compute/r/${j.retryOf}`}>{j.retryOf.slice(0, 10)}…</Link></>}</Row>
            <Row k="Model">{j.params.model}</Row>
            {isUpscale(j.params) ? (
              <>
                <Row k="Upscale">{j.params.scale}x to {j.params.width} × {j.params.height}</Row>
                <Row k="Of job"><Link className={link} href={`/compute/r/${j.params.of}`}>{j.params.of}</Link></Row>
              </>
            ) : (
              <>
                <Row k="Size · steps · seed">{j.params.width} × {j.params.height} · {j.params.steps} · {j.params.seed}</Row>
                <Row k="Prompt">{j.params.prompt}</Row>
              </>
            )}
            <Row k="Filed">{when(j.createdAt)}</Row>
            <Row k="Ended">{when(j.endedAt)}{secs !== null && ` · ${secs} s`}</Row>
            <Row k="Output SHA-256">{j.outputSha256 ?? "not yet"}</Row>
            {up && <Row k="Upscaled">{up.status === "verified" ? `${up.params.width} × ${up.params.height}, verified` : up.status} · <Link className={link} href={`/compute/r/${up.id}`}>upscale receipt</Link></Row>}
            {up?.outputSha256 && <Row k="Upscale SHA-256">{up.outputSha256}</Row>}
          </dl>
          <div className="space-y-3">
            {img && verified ? (
              // eslint-disable-next-line @next/next/no-img-element -- the exact output bytes, not a resized copy
              <img src={img} alt="The background as the GPU node rendered it" className="w-full rounded-2xl ring-1 ring-white/10" />
            ) : (
              <p className="rounded-2xl bg-white/[0.04] p-5 text-sm text-muted-foreground ring-1 ring-white/10">No output to show.</p>
            )}
            {img && verified && j.outputSha256 && <CheckOutput src={img} sha256={j.outputSha256} />}
            {upImg && up?.outputSha256 && (
              <>
                <p className="pt-2 text-xs text-muted-foreground">Upscaled, as used in the post:</p>
                {/* eslint-disable-next-line @next/next/no-img-element -- the exact output bytes */}
                <img src={upImg} alt="The same background after the upscale step" className="w-full rounded-2xl ring-1 ring-white/10" />
                <CheckOutput src={upImg} sha256={up.outputSha256} />
              </>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Every receipt and the network&apos;s numbers: <Link className="underline underline-offset-2 hover:text-foreground" href="/compute">Compute status</Link>. <Link className="underline underline-offset-2 hover:text-foreground" href="/studio"><LuSparkles aria-hidden="true" className="inline size-3" /> Make a post</Link></p>
      </main>
      <SiteFooter />
    </div>
  );
}
