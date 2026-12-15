"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { LuCheck, LuEye, LuEyeOff, LuFlag, LuLoaderCircle, LuPenTool, LuPlus, LuShare2, LuSparkles } from "react-icons/lu";
import { DEMO_KITS, HIDE_AT_REPORTS, FORMAT_FILTERS, TAG_LABEL, TAGS, takeDesign, TYPE_LABEL, type CardType, type Shared, type Tag } from "@/lib/community";
import { activeKitId, kitFromStored, STUDIO_STORE_KEY } from "@/lib/design/kits";
import { formatById, type FormatId } from "@/lib/formats";
import { hubPath } from "@/lib/hub";
import type { Kit } from "@/lib/kit";
import { exampleSentence, templateLayout } from "@/lib/my-templates";
import { cn } from "@/lib/utils";
import LayoutSvg from "../LayoutSvg";
import { accountLocal, addTemplate, ownKits } from "../account/local";

/**
 * /community: designs other teams shared, each drawn in the visitor's own kit (or a demo kit), filtered by card
 * type, format and tag. "Use this design" puts a copy in the visitor's My templates, in this browser and, when
 * signed in, in the account. The owner (a wallet in COMMUNITY_ADMINS) also sees hidden and reported designs.
 */

type ModRow = Shared & { reports: number; hidden: boolean };
type Mod = { admin: boolean; items: ModRow[] };
type Filters = { type: CardType | null; format: FormatId | null; tag: Tag | null; sort: "new" | "used" };
const chip = (on: boolean) => cn("inline-flex min-h-9 items-center rounded-full px-3 text-xs ring-1 transition focus-visible:ring-orange-400/70 focus-visible:outline-none",
  on ? "bg-orange-400/15 text-orange-100 ring-orange-400/40" : "bg-white/[0.04] text-muted-foreground ring-white/10 hover:bg-white/[0.08] hover:text-foreground");

export function Preview({ d, kit }: { d: Shared; kit: Kit }) {
  const l = useMemo(() => templateLayout(d.template, kit, exampleSentence(d.template)), [d, kit]);
  const f = formatById(d.format);
  // Every card has the same box; a format narrower than it (square, story) fits its height, a wider one its width.
  const tall = !!f && f.width / f.height < 16 / 10;
  return (
    <div className="relative overflow-hidden rounded-lg bg-black/20 ring-1 ring-white/10" style={{ aspectRatio: "16 / 10" }}>
      <div className="absolute" style={tall ? { aspectRatio: f.ratio, height: "100%", top: 0, left: "50%", transform: "translateX(-50%)" } : { aspectRatio: f?.ratio, width: "100%", left: 0, top: "50%", transform: "translateY(-50%)" }}>
        {l ? <LayoutSvg layout={l} logoSrc={kit.logo.src} bg={{ imageUrl: null, palette: kit.colors.map((c) => c.value), seed: 1 }} label={`${d.title}, drawn in ${kit.name}`} />
          : <p className="p-4 text-xs text-muted-foreground">Not drawable in this kit.</p>}
      </div>
    </div>
  );
}

function DesignCard({ d, kit, admin, onHidden }: { d: Shared & { hidden?: boolean; reports?: number }; kit: Kit; admin: boolean; onHidden: () => void }) {
  const [uses, setUses] = useState(d.uses);
  const [state, setState] = useState<{ taken?: string; error?: string; reported?: boolean; busy?: boolean }>({});
  function take() {
    const t = takeDesign(d);
    if (!t || !addTemplate(t)) { setState({ error: "This browser's storage is full: remove a template in your dashboard first." }); return; }
    setState({ taken: t.id });
    void fetch(`/api/community/${d.id}/use`, { method: "POST" }).then((r) => r.json()).then((j: { uses?: number }) => { if (typeof j.uses === "number") setUses(j.uses); }).catch(() => {});
  }
  async function report() {
    if (!window.confirm(`Report "${d.title}"? Reports go to Lumeo's owner; a design with ${HIDE_AT_REPORTS} reports is hidden until it is looked at.`)) return;
    const r = await fetch(`/api/community/${d.id}/report`, { method: "POST" }).catch(() => null);
    setState((s) => ({ ...s, reported: !!r?.ok, error: r?.ok ? undefined : "The report did not go through. Try again in a minute." }));
  }
  async function toggle() {
    setState((s) => ({ ...s, busy: true }));
    const r = await fetch(`/api/community/${d.id}/hide`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ hidden: !d.hidden }) }).catch(() => null);
    setState((s) => ({ ...s, busy: false, error: r?.ok ? undefined : "Could not change it." }));
    if (r?.ok) onHidden();
  }
  const f = formatById(d.format);
  return (
    <li className={cn("flex flex-col gap-3 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/10", d.hidden && "opacity-60")}>
      <Preview d={d} kit={kit} />
      <div className="flex items-start justify-between gap-2 px-1">
        <div className="min-w-0">
          <p className="truncate font-medium">{d.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {d.credit ? <>by {d.hub ? <Link href={hubPath(d.hub)} className="text-orange-300 hover:underline">{d.credit}</Link> : d.credit} · </> : null}
            {TYPE_LABEL[d.type]} · {f?.name ?? d.format}
          </p>
        </div>
        <span className="shrink-0 font-mono text-[11px] text-muted-foreground" title="Times teams took this design">used {uses}×</span>
      </div>
      <div className="flex flex-wrap gap-1 px-1">{d.tags.map((t) => <span key={t} className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[11px] text-muted-foreground">{TAG_LABEL[t]}</span>)}</div>
      <div className="mt-auto flex flex-wrap items-center gap-2 px-1">
        {state.taken ? (
          <>
            <span className="inline-flex items-center gap-1 text-xs text-emerald-300" role="status"><LuCheck aria-hidden="true" className="size-4" />In My templates</span>
            <Link href={`/studio?template=${state.taken}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-400/15 px-3 text-xs font-medium text-orange-200 ring-1 ring-orange-400/30 hover:bg-orange-400/25"><LuSparkles aria-hidden="true" className="size-3.5" />Studio</Link>
            <Link href={`/design#template=${state.taken}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/[0.06] px-3 text-xs ring-1 ring-white/10 hover:bg-white/[0.1]"><LuPenTool aria-hidden="true" className="size-3.5" />Design</Link>
          </>
        ) : (
          <button type="button" onClick={take} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-500/90 px-3 text-xs font-medium text-black transition hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:outline-none">
            <LuPlus aria-hidden="true" className="size-4" />Use this design
          </button>
        )}
        <span className="flex-1" />
        {admin && (
          <button type="button" onClick={toggle} disabled={state.busy} aria-label={d.hidden ? `Show ${d.title} again` : `Hide ${d.title}`} title={d.hidden ? `Hidden${d.reports ? ` · ${d.reports} reports` : ""}: show again` : "Hide from the gallery"}
            className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-white/[0.06] hover:text-foreground disabled:opacity-50">
            {d.hidden ? <LuEye aria-hidden="true" className="size-4" /> : <LuEyeOff aria-hidden="true" className="size-4" />}
          </button>
        )}
        {state.reported ? <span className="text-[11px] text-muted-foreground">Reported</span> : (
          <button type="button" onClick={report} aria-label={`Report ${d.title}`} title="Report this design" className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-white/[0.06] hover:text-rose-300"><LuFlag aria-hidden="true" className="size-4" /></button>
        )}
      </div>
      {state.error && <p role="alert" className="px-1 text-xs text-rose-300">{state.error}</p>}
    </li>
  );
}

export default function Gallery() {
  const [filters, setFilters] = useState<Filters>({ type: null, format: null, tag: null, sort: "new" });
  const [items, setItems] = useState<Shared[] | null>(null);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kits, setKits] = useState<{ id: string; name: string; kit: Kit }[]>([]);
  const [kitId, setKitId] = useState("demo-dark");
  const [mod, setMod] = useState<Mod>({ admin: false, items: [] });
  // Only a browser that signed in asks whether it is the owner.
  const loadMod = useCallback(() => {
    if (!accountLocal()?.merged) return;
    fetch("/api/community/admin", { cache: "no-store" }).then((r) => r.json()).then((j: Partial<Mod>) => setMod({ admin: !!j.admin, items: j.items ?? [] })).catch(() => {});
  }, []);

  useEffect(() => {
    const own = ownKits().map((k) => ({ id: k.id, name: k.name, kit: kitFromStored(k) }));
    setKits(own);
    let raw: string | null = null;
    try { raw = localStorage.getItem(STUDIO_STORE_KEY); } catch { /* none */ }
    const active = activeKitId(raw);
    if (own.length) setKitId(own.find((k) => k.id === active)?.id ?? own[0].id);
    loadMod();
  }, [loadMod]);

  const load = useCallback(async (f: Filters, p: number) => {
    setError(null);
    const q = new URLSearchParams({ sort: f.sort, page: String(p) });
    if (f.type) q.set("type", f.type);
    if (f.format) q.set("format", f.format);
    if (f.tag) q.set("tag", f.tag);
    try {
      const r = await fetch(`/api/community?${q}`, { cache: "no-store" });
      const j = (await r.json()) as { items?: Shared[]; more?: boolean; error?: string };
      if (!r.ok) throw new Error(j.error ?? "The gallery could not be read.");
      setItems((prev) => (p === 0 ? j.items ?? [] : [...(prev ?? []), ...(j.items ?? [])]));
      setMore(!!j.more);
    } catch (e) { setError((e as Error).message); if (p === 0) setItems([]); }
  }, []);
  // The cards on screen stay until the new ones arrive, so a filter change never blanks the grid.
  useEffect(() => { setPage(0); void load(filters, 0); }, [filters, load]);

  const kit = kitId === "demo-light" ? DEMO_KITS[1] : kitId === "demo-dark" ? DEMO_KITS[0] : kits.find((k) => k.id === kitId)?.kit ?? DEMO_KITS[0];
  const set = (p: Partial<Filters>) => setFilters((f) => ({ ...f, ...p }));
  const onHidden = () => { loadMod(); setPage(0); void load(filters, 0); };
  const kitOptions = [...kits.map((k) => ({ id: k.id, name: k.name })), { id: "demo-dark", name: "Demo dark" }, { id: "demo-light", name: "Demo light" }];

  return (
    <div className="space-y-6">
      <div className="space-y-3 rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/10">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Card type">
          <span className="w-16 text-xs text-muted-foreground">Type</span>
          <button type="button" aria-pressed={!filters.type} onClick={() => set({ type: null })} className={chip(!filters.type)}>All</button>
          {(Object.keys(TYPE_LABEL) as CardType[]).map((t) => <button key={t} type="button" aria-pressed={filters.type === t} onClick={() => set({ type: filters.type === t ? null : t })} className={chip(filters.type === t)}>{TYPE_LABEL[t]}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Format">
          <span className="w-16 text-xs text-muted-foreground">Format</span>
          <button type="button" aria-pressed={!filters.format} onClick={() => set({ format: null })} className={chip(!filters.format)}>All</button>
          {FORMAT_FILTERS.map((f) => <button key={f.id} type="button" aria-pressed={filters.format === f.id} onClick={() => set({ format: filters.format === f.id ? null : f.id })} className={chip(filters.format === f.id)}>{f.label}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Tag">
          <span className="w-16 text-xs text-muted-foreground">Tag</span>
          <button type="button" aria-pressed={!filters.tag} onClick={() => set({ tag: null })} className={chip(!filters.tag)}>All</button>
          {TAGS.map((t) => <button key={t} type="button" aria-pressed={filters.tag === t} onClick={() => set({ tag: filters.tag === t ? null : t })} className={chip(filters.tag === t)}>{TAG_LABEL[t]}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/10 pt-3">
          <div className="flex items-center gap-2" role="group" aria-label="Sort">
            <span className="text-xs text-muted-foreground">Sort</span>
            <button type="button" aria-pressed={filters.sort === "new"} onClick={() => set({ sort: "new" })} className={chip(filters.sort === "new")}>Newest</button>
            <button type="button" aria-pressed={filters.sort === "used"} onClick={() => set({ sort: "used" })} className={chip(filters.sort === "used")}>Most used</button>
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Shown in
            <select value={kitId} onChange={(e) => setKitId(e.target.value)} className="h-9 rounded-lg bg-white/[0.05] px-2 text-xs text-foreground ring-1 ring-white/10 outline-none focus:ring-orange-400/50">
              {kitOptions.map((k) => <option key={k.id} value={k.id} className="bg-neutral-900">{k.name}</option>)}
            </select>
          </label>
          <Link href="/community/share" className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/[0.06] px-3 text-xs font-medium ring-1 ring-white/10 hover:bg-white/[0.1]"><LuShare2 aria-hidden="true" className="size-3.5" />Share your design</Link>
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      {items === null ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><LuLoaderCircle aria-hidden="true" className="size-4 animate-spin" />Opening the gallery…</p>
        : items.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{items.map((d) => <DesignCard key={d.id} d={d} kit={kit} admin={mod.admin} onHidden={onHidden} />)}</ul>
        ) : !error && <p className="rounded-2xl bg-white/[0.03] p-6 text-sm text-muted-foreground ring-1 ring-white/10">No design matches these filters yet.</p>}
      {more && <button type="button" onClick={() => { const p = page + 1; setPage(p); void load(filters, p); }} className="mx-auto flex h-10 items-center rounded-lg bg-white/[0.06] px-4 text-sm ring-1 ring-white/10 hover:bg-white/[0.1]">Show more</button>}

      {mod.admin && (
        <section aria-label="Hidden and reported designs" className="space-y-3 border-t border-white/10 pt-6">
          <h2 className="font-heading text-xl font-bold">Hidden and reported <span className="text-sm font-normal text-muted-foreground">(only you see this)</span></h2>
          {mod.items.length ? <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{mod.items.map((d) => <DesignCard key={d.id} d={d} kit={kit} admin onHidden={onHidden} />)}</ul>
            : <p className="text-sm text-muted-foreground">Nothing hidden or reported.</p>}
        </section>
      )}
    </div>
  );
}
