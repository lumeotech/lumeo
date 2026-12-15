import type { Metadata } from "next";
import { LuBadgeCheck, LuGlobe } from "react-icons/lu";
import CopyCa from "@/components/chain-hub/CopyCa";
import { claimLabel, isToken, isTokenizedAsset, listColors, projectPath } from "@/lib/chain-hub";
import { SITE } from "@/lib/proof";
import { chainStore } from "@/server/chain-hub/store";

/**
 * /e/<token>: a project's card for other sites, in an iframe. It shows the contract and links only when the team has
 * claimed the page; an unclaimed one says so. Read from the Hub each minute, so a changed link shows up on its own.
 */
export const revalidate = 60;
export const metadata: Metadata = { title: "Official links · Lumeo", robots: { index: false } };

const FALLBACK = ["#0b0a0a", "#ff7a1a", "#f5f1ea"];

export default async function EmbedCard({ params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.toLowerCase();
  let p = null;
  if (isToken(token)) {
    try { p = await chainStore()?.project(token); } catch { /* answered below */ }
  }
  const shown = p && p.status !== "removed" && !isTokenizedAsset(p.name, p.links) ? p : null;
  const found = shown?.draft?.ok ? shown.draft.colors : null;
  const [bg, accent, text] = listColors(shown?.team?.kit ?? null, found).map((c, i) => c || FALLBACK[i]).concat(FALLBACK).slice(0, 3);
  const page = `${SITE}${projectPath(token)}`, name = shown?.team?.name ?? shown?.name ?? "";
  return (
    <main className="flex min-h-screen items-stretch">
      <article className="flex w-full flex-col gap-3 p-4" style={{ background: bg, color: text }}>
        {!shown ? <p className="text-sm">Lumeo has no project at this address.</p> : <>
          <header className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/chain-hub/${shown.token}/logo`} alt="" width={40} height={40} className="size-10 shrink-0 rounded-full bg-black/20 object-contain" />
            <div className="min-w-0">
              <h1 className="truncate font-heading text-lg leading-tight font-extrabold">{name} <span className="font-sans text-sm font-medium opacity-75">${shown.symbol}</span></h1>
              {shown.claim
                ? <p className="flex items-center gap-1 text-xs font-semibold" style={{ color: accent }}><LuBadgeCheck aria-hidden="true" /> Official links, proven with {claimLabel(shown.claim)}</p>
                : <p className="text-xs opacity-75">Not claimed by its team yet</p>}
            </div>
          </header>
          {shown.claim ? <>
            <CopyCa ca={shown.token} accent={accent} />
            <nav aria-label="Official links" className="flex gap-2 text-sm">
              {shown.links.website && <a href={shown.links.website} target="_blank" rel="noopener noreferrer" className="flex min-h-11 min-w-0 items-center gap-1.5 truncate rounded-lg bg-black/25 px-3 underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-current focus-visible:outline-none"><LuGlobe aria-hidden="true" className="shrink-0" /> <span className="truncate">{new URL(shown.links.website).hostname.replace(/^www\./, "")}</span></a>}
              {shown.links.x && <a href={`https://x.com/${shown.links.x}`} target="_blank" rel="noopener noreferrer" className="flex min-h-11 min-w-0 items-center truncate rounded-lg bg-black/25 px-3 underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-current focus-visible:outline-none">@{shown.links.x}</a>}
            </nav>
          </> : <p className="text-sm opacity-85">Lumeo can&apos;t say which contract and links are official until the team proves the page is theirs.</p>}
        </>}
        <a href={page} target="_blank" rel="noopener noreferrer" className="mt-auto text-xs opacity-75 underline-offset-2 hover:underline">Checked on Lumeo</a>
      </article>
    </main>
  );
}
