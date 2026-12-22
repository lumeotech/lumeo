"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { LuArrowUpRight, LuDownload, LuLink, LuPlus, LuSearch, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { KIT_PARTS, mapHref, mapLogo, mapNote, searchHubs, type MapHub } from "@/lib/map";
import { createCity, type City, type Pick } from "./city";
import { composePicture } from "./picture";

/** /map: every project with a Hub as one 3D city, a search, and a 16:9 picture to post. */
export default function EcosystemMap() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const city = useRef<City | null>(null);
  const [hubs, setHubs] = useState<MapHub[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [noGl, setNoGl] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<Pick | null>(null);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const bySlug = useMemo(() => new Map((hubs ?? []).map((h) => [h.slug, h])), [hubs]);
  const results = useMemo(() => searchHubs(hubs ?? [], query).slice(0, 6), [hubs, query]);
  const chosen = selected ? bySlug.get(selected) ?? null : null;

  // The handlers the city calls live in a ref, so the city is made once.
  const act = useRef({ pick: (_p: Pick, _touch: boolean) => {} });
  act.current.pick = (p, touch) => {
    if ("open" in p) { location.assign("/hub"); return; }
    // A mouse click opens the Hub; a tap picks the tower first, since a phone has no hover.
    const h = bySlug.get(p.slug);
    if (!touch && h) { location.assign(mapHref(h)); return; }
    setSelected(p.slug);
  };

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    try {
      city.current = createCity(el, { hover: setHover, pick: (p, t) => act.current.pick(p, t) }, matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) { console.error(e); setNoGl(true); }
    fetch("/api/map").then((r) => (r.ok ? r.json() : Promise.reject())).then((j: { hubs: MapHub[] }) => setHubs(j.hubs)).catch(() => setFailed(true));
    return () => { city.current?.dispose(); city.current = null; };
  }, []);

  useEffect(() => {
    if (!hubs) return;
    city.current?.setHubs(hubs);
    const p = new URLSearchParams(location.search).get("p");
    if (p && hubs.some((h) => h.slug === p)) setSelected(p);
  }, [hubs]);

  // The chosen project is in the address, so a link to it opens the map on its tower.
  useEffect(() => {
    if (!hubs) return;
    city.current?.select(selected);
    const url = new URL(location.href);
    if (selected) url.searchParams.set("p", selected); else url.searchParams.delete("p");
    history.replaceState(null, "", url);
  }, [selected, hubs]);

  function choose(slug: string) { setSelected(slug); setQuery(""); }

  async function save(withHub: boolean) {
    const c = city.current;
    if (!c || !hubs) return;
    setSaving(true);
    try {
      const hub = withHub ? chosen : null;
      const blob = await composePicture(c.picture(hub?.slug ?? null), { hub, logo: hub ? c.logoOf(hub.slug) : null, count: hubs.length });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = hub ? `${hub.slug}-on-the-lumeo-map.png` : "lumeo-map.png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch {
      toast.error("The picture could not be made", { description: "Try again, or use another browser." });
    } finally { setSaving(false); }
  }

  async function copyLink(slug: string) {
    try { await navigator.clipboard.writeText(`${location.origin}/map?p=${slug}`); toast.success("Link copied", { description: "It opens the map on this tower." }); }
    catch { toast.error("The browser did not allow copying"); }
  }

  const hovered = hover && "slug" in hover ? bySlug.get(hover.slug) : null;
  const count = hubs?.length ?? 0;

  return (
    <main className="mx-auto max-w-7xl px-4 pt-10 pb-16 sm:px-6">
      <div className="max-w-3xl space-y-3">
        <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">Map · every Hub on Lumeo</p>
        <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">Every project with a Hub, <span className="text-sunset-live">on one map.</span></h1>
        <p className="text-lg text-muted-foreground">Each tower is a project with a Hub on Lumeo, in its own kit colors with its logo on top: official Hubs from teams that verified their domain, and the Robinhood Chain Hub pages Lumeo drew from public data until their teams claim them. A tower grows as the Hub fills in.</p>
      </div>

      <section aria-label="The map" className="relative mt-8 overflow-hidden rounded-3xl bg-[#0b0a0a] ring-1 ring-white/[0.08]">
        <canvas ref={canvas} className="block h-[64svh] min-h-[420px] w-full touch-none lg:h-[min(72svh,720px)]" role="img" aria-label={`A 3D city with ${count} ${count === 1 ? "project" : "projects"}. The list below has every one of them.`} />

        {(noGl || failed) && (
          <p role="status" className="absolute inset-0 grid place-content-center p-6 text-center text-muted-foreground">
            {noGl ? "This browser could not draw the 3D map. The list below has every project." : "The map could not be loaded right now. Try again in a minute."}
          </p>
        )}

        <div className="absolute inset-x-3 top-3 sm:inset-x-auto sm:left-4 sm:top-4 sm:w-80">
          <label htmlFor="map-search" className="sr-only">Find a project</label>
          <div className="relative">
            <LuSearch aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input id="map-search" type="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={count > 1 ? `Find one of ${count} projects` : "Find a project"}
              onKeyDown={(e) => { if (e.key === "Enter" && results[0]) choose(results[0].slug); }}
              className="h-11 rounded-full border-white/10 bg-black/55 pl-10 backdrop-blur-md" aria-controls="map-results" />
          </div>
          {query.trim() && (
            <ul id="map-results" className="mt-2 overflow-hidden rounded-2xl bg-[#151312]/95 ring-1 ring-white/10 backdrop-blur-md">
              {results.length ? results.map((h) => (
                <li key={h.slug}>
                  <button type="button" onClick={() => choose(h.slug)} className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left hover:bg-white/[0.06] focus-visible:bg-white/[0.06] focus-visible:outline-none">
                    <LogoTile hub={h} className="size-8" />
                    <span className="min-w-0"><span className="block truncate text-sm font-medium">{h.name}</span><span className="block truncate text-xs text-muted-foreground">{mapNote(h)}</span></span>
                  </button>
                </li>
              )) : <li className="px-4 py-3 text-sm text-muted-foreground">No Hub by that name yet. <Link href="/hub" className="text-orange-300 underline-offset-2 hover:underline">Make one</Link>.</li>}
            </ul>
          )}
        </div>

        {hover && !chosen && (
          <div aria-hidden className="pointer-events-none absolute z-10 hidden max-w-64 rounded-2xl bg-[#151312]/95 p-3 shadow-xl ring-1 ring-white/10 sm:block" style={hover.x > (canvas.current?.clientWidth ?? 0) - 290 ? { right: (canvas.current?.clientWidth ?? 0) - hover.x + 16, top: hover.y + 16 } : { left: hover.x + 16, top: hover.y + 16 }}>
            {hovered ? (
              <div className="flex items-center gap-3"><LogoTile hub={hovered} className="size-10" /><span className="min-w-0"><span className="block truncate font-medium">{hovered.name}</span><span className="block truncate text-xs text-muted-foreground">{mapNote(hovered)}</span></span></div>
            ) : <p className="text-sm"><span className="font-medium text-orange-300">Open plot.</span> Make a Hub and your tower goes up here.</p>}
          </div>
        )}

        {chosen && (
          <div className="absolute inset-x-3 bottom-3 z-10 rounded-3xl bg-[#151312]/95 p-4 shadow-2xl ring-1 ring-white/10 backdrop-blur-md sm:inset-x-auto sm:top-4 sm:right-4 sm:bottom-auto sm:w-80">
            <div className="flex items-start gap-3">
              <LogoTile hub={chosen} className="size-12" />
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-heading text-xl font-extrabold tracking-tight">{chosen.name}</h2>
                <p className="text-sm leading-snug text-muted-foreground">{mapNote(chosen)}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close" className="-mt-1 -mr-1 grid size-11 shrink-0 place-content-center rounded-full text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"><LuX aria-hidden className="size-5" /></button>
            </div>
            {chosen.kind === "hub" ? (<>
              <div className="mt-3 flex gap-1" aria-label={`${chosen.done} of ${KIT_PARTS.length} parts of the Hub filled in`} role="img">
                {KIT_PARTS.map((p, i) => <span key={p} title={p} className="h-1.5 flex-1 rounded-full" style={{ background: i < chosen.done ? chosen.colors[1] : "rgb(255 255 255 / 0.1)" }} />)}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">{chosen.done} of {KIT_PARTS.length} parts of the Hub filled in</p>
            </>) : <p className="mt-3 text-xs text-muted-foreground">{chosen.claimed ? "Its team claimed this page and keeps it." : "Drawn by Lumeo from public data. Its team can claim it and make it theirs."}</p>}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button asChild className="col-span-2 h-11 rounded-full"><Link href={mapHref(chosen)}>Open the Hub<LuArrowUpRight aria-hidden /></Link></Button>
              <Button variant="secondary" className="h-11 rounded-full" disabled={saving || noGl} onClick={() => save(true)}><LuDownload aria-hidden />Picture</Button>
              <Button variant="secondary" className="h-11 rounded-full" onClick={() => copyLink(chosen.slug)}><LuLink aria-hidden />Link</Button>
            </div>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-end justify-between gap-2 sm:inset-x-4 sm:bottom-4">
          <p className={`rounded-full bg-black/55 px-3.5 py-2 font-mono text-xs text-foreground/80 backdrop-blur-md ${chosen ? "hidden sm:block" : ""}`}>{hubs ? <>{count} {count === 1 ? "project" : "projects"}<span className="hidden sm:inline"> · drag to turn</span></> : failed ? "" : "Loading the map"}</p>
          {!chosen && <Button variant="secondary" className="pointer-events-auto h-11 rounded-full bg-black/60 px-4 ring-1 ring-white/15 backdrop-blur-md" disabled={!count || saving || noGl} onClick={() => save(false)}><LuDownload aria-hidden />Save a 16:9 picture</Button>}
        </div>
      </section>

      <section className="mt-10 grid gap-6 rounded-3xl bg-white/[0.03] p-6 ring-1 ring-white/[0.06] sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center">
        <div className="max-w-2xl space-y-2">
          <h2 className="font-heading text-2xl font-extrabold tracking-tight sm:text-3xl">Put your project on the map</h2>
          <p className="text-muted-foreground">Make a Hub: prove you own your domain with one DNS record or meta tag, add your kit and links, and your tower goes up on the next open plot within a few minutes. Then pick it here and save the picture.</p>
        </div>
        <Button asChild className="h-12 rounded-full px-6 text-base"><Link href="/hub"><LuPlus aria-hidden />Make your Hub</Link></Button>
      </section>

      {!!count && (
        <section aria-labelledby="map-all" className="mt-12">
          <h2 id="map-all" className="font-heading text-2xl font-extrabold tracking-tight">On the map</h2>
          <ul className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {hubs!.map((h) => (
              <li key={h.slug} className="flex items-center gap-1 rounded-2xl bg-white/[0.03] ring-1 ring-white/[0.06]">
                <Link href={mapHref(h)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl px-3 py-2 hover:bg-white/[0.04]">
                  <LogoTile hub={h} className="size-10" />
                  <span className="min-w-0"><span className="block truncate font-medium">{h.name}</span><span className="block truncate text-sm text-muted-foreground">{mapNote(h)}</span></span>
                </Link>
                <button type="button" onClick={() => { choose(h.slug); canvas.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }} className="mr-1 h-11 shrink-0 rounded-full px-3 text-sm text-muted-foreground hover:bg-white/[0.06] hover:text-foreground">Show</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function LogoTile({ hub, className }: { hub: MapHub; className: string }) {
  return (
    <span className={`grid shrink-0 place-content-center rounded-xl ring-1 ring-white/10 ${className}`} style={{ background: hub.colors[0] }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small same-site image the edge already caches */}
      {mapLogo(hub) ? <img src={mapLogo(hub)!} alt="" className="size-[70%] object-contain" style={{ margin: "auto" }} loading="lazy" /> : <span aria-hidden className="font-heading font-extrabold" style={{ color: hub.colors[2] }}>{hub.name.slice(0, 1).toUpperCase()}</span>}
    </span>
  );
}
