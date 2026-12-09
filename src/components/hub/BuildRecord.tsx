"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LuBox, LuExternalLink, LuGitCommitHorizontal, LuTag } from "react-icons/lu";
import { shipPath, sourceLabel, type Ship } from "@/lib/build-record";
import type { Hub } from "@/lib/hub";
import type { Render } from "./ShipVisual";

export type RecordData = { ships: Ship[]; renders: Record<string, Render>; sources: { repos: string[]; deployer: string | null }; hey: string | null };

export function useRecord(slug: string, on: boolean) {
  const [data, setData] = useState<RecordData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!on) return;
    fetch(`/api/hub/${slug}/record`).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (r.ok) setData(j as RecordData); else setError(j.error ?? "The Build Record could not be read.");
    }).catch(() => setError("The Build Record could not be read."));
  }, [slug, on]);
  return { data, error };
}

const ICON = { release: LuTag, commit: LuGitCommitHorizontal, contract: LuBox } as const;
const KIND = { release: "Release", commit: "Commit", contract: "Contract" } as const;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** The Hub's timeline of ships: what, when, and the source it was read from. A record, not a ranking. */
export default function BuildRecord({ hub }: { hub: Hub }) {
  const has = hub.record.repos.length > 0 || !!hub.record.deployer;
  const { data, error } = useRecord(hub.slug, has);
  if (!has && !hub.record.hey) return null;
  return (
    <section aria-labelledby="record">
      <h2 id="record" className="font-heading text-2xl font-extrabold tracking-tight">Build record</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        What {hub.name} shipped, read from public sources{hub.record.repos.length ? <> (GitHub: {hub.record.repos.join(", ")})</> : null}{hub.record.deployer ? <>{hub.record.repos.length ? " and " : " ("}contracts of the deployer {hub.domain} verified{hub.record.repos.length ? "" : ")"}</> : null}. Each entry links to its source.
      </p>
      {hub.record.hey && <a href={hub.record.hey} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-sm text-orange-300 hover:text-orange-200">{hub.name} on HEY Research<LuExternalLink aria-hidden="true" className="size-3.5" /></a>}
      {has && (error ? <p className="mt-4 text-sm text-amber-300">{error}</p>
        : !data ? <p className="mt-4 text-sm text-muted-foreground">Reading the sources…</p>
        : !data.ships.length ? <p className="mt-4 rounded-2xl bg-white/[0.03] p-6 text-sm text-muted-foreground ring-1 ring-white/[0.06]">Nothing found yet. Sources are read again every 15 minutes.</p>
        : (
          <ol className="mt-6 space-y-2">
            {data.ships.map((s) => {
              const Icon = ICON[s.kind];
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-white/[0.03] px-4 py-3 ring-1 ring-white/[0.06]">
                  <Icon aria-hidden="true" className="size-4 shrink-0 text-orange-300" />
                  <span className="w-24 shrink-0 text-xs text-muted-foreground">{day(s.at)}{s.kind === "contract" && <span className="block">first seen</span>}</span>
                  <span className="min-w-0 flex-1 text-sm"><span className="text-muted-foreground">{KIND[s.kind]} · </span>{s.title}</span>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full bg-black/30 px-2.5 py-1 font-mono text-[11px] text-muted-foreground ring-1 ring-white/10 hover:text-foreground">{sourceLabel(s)}<LuExternalLink aria-hidden="true" className="size-3" /></a>
                  <Link href={shipPath(hub.slug, s.id)} className="text-xs text-orange-300 hover:text-orange-200">Post{data.renders[s.id] ? " · GPU" : ""}</Link>
                </li>
              );
            })}
          </ol>
        ))}
    </section>
  );
}
