"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LuCircleCheck, LuLoaderCircle, LuShare2, LuTriangleAlert } from "react-icons/lu";
import { DEMO_KITS, shareProblem, stripForShare, TAG_LABEL, TAGS, wordsProblem, type Tag } from "@/lib/community";
import { formatById } from "@/lib/formats";
import { exampleSentence, templateLayout, type MyTemplate } from "@/lib/my-templates";
import { cn } from "@/lib/utils";
import LayoutSvg from "../LayoutSvg";
import { SignIn } from "../account/Dashboard";
import { accountLocal, hubKeyOf, hubSlugs, loadTemplates, ownKits } from "../account/local";

/**
 * /community/share: one of My templates shared to the gallery. The page shows exactly what would be shared (the
 * template stripped of the brand and every word, drawn in the two demo kits) before anything is sent; the server
 * strips and checks it again. Sharing needs the wallet sign-in from update 37.
 */
const field = "h-10 w-full rounded-lg bg-white/[0.05] px-3 text-sm ring-1 ring-white/10 outline-none focus:ring-orange-400/50";

export default function ShareForm() {
  const [list, setList] = useState<MyTemplate[] | null>(null);
  const [id, setId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [tags, setTags] = useState<Tag[]>([]);
  const [credit, setCredit] = useState("");
  const [hub, setHub] = useState("");
  const [own, setOwn] = useState(false);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [hubs, setHubs] = useState<string[]>([]);
  const [kitNames, setKitNames] = useState<string[]>([]);

  useEffect(() => {
    // Only a team's own templates: not ones taken from the community or Lumeo's own.
    const ts = loadTemplates().filter((t) => t.source !== "community" && t.source !== "lumeo");
    setList(ts);
    const want = new URLSearchParams(window.location.search).get("template");
    setId(ts.find((t) => t.id === want)?.id ?? ts[0]?.id ?? "");
    setHubs(hubSlugs().filter((s) => hubKeyOf(s)));
    setKitNames(ownKits().map((k) => k.name));
    if (!accountLocal()?.merged) { setSignedIn(false); return; }
    fetch("/api/auth/session", { cache: "no-store" }).then((r) => r.json()).then((j: { wallet?: string | null }) => setSignedIn(!!j.wallet)).catch(() => setSignedIn(false));
  }, []);

  const t = list?.find((x) => x.id === id) ?? null;
  const shared = useMemo(() => (t ? stripForShare(t, kitNames, title || "Untitled") : null), [t, kitNames, title]);
  const problem = useMemo(() => (shared ? shareProblem(shared) : null), [shared]);
  const previews = useMemo(() => (shared ? DEMO_KITS.map((k) => ({ k, l: templateLayout(shared, k, exampleSentence(shared)) })) : []), [shared]);
  const titleProblem = title ? wordsProblem(title, "Title", 3, 48) : null;
  const creditProblem = credit ? wordsProblem(credit, "Project name", 2, 40) : null;
  const ready = !!shared && !problem && !!title && !titleProblem && !creditProblem && tags.length > 0 && own && !busy;

  async function send() {
    if (!shared || !t) return;
    setBusy(true); setError(null);
    try {
      const r = await fetch("/api/community", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ template: t, kitNames, title, tags, credit: credit || null, hub: credit && hub ? hub : null, hubKey: credit && hub ? hubKeyOf(hub) : null, own }),
      });
      const j = (await r.json()) as { design?: { id: string }; error?: string };
      if (r.status === 401) setSignedIn(false);
      if (!r.ok || !j.design) throw new Error(j.error ?? "It was not shared. Try again in a minute.");
      setDone(j.design.id);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  if (list === null || signedIn === null) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><LuLoaderCircle aria-hidden="true" className="size-4 animate-spin" />Reading your templates…</p>;
  if (done) return (
    <div className="space-y-3 rounded-2xl bg-emerald-400/[0.06] p-5 ring-1 ring-emerald-400/30" role="status">
      <p className="flex items-center gap-2 font-medium"><LuCircleCheck aria-hidden="true" className="size-5 text-emerald-300" />&ldquo;{title}&rdquo; is in the gallery.</p>
      <p className="text-sm text-muted-foreground">Anyone can take it now; it is drawn in their kit, never yours.</p>
      <Link href="/community" className="inline-flex h-10 items-center rounded-lg bg-orange-500/90 px-4 text-sm font-medium text-black hover:bg-orange-400">Open the gallery</Link>
    </div>
  );
  if (!list.length) return (
    <p className="rounded-2xl bg-white/[0.03] p-5 text-sm text-muted-foreground ring-1 ring-white/10">
      You have no template to share yet. Save a frame as a template in <Link href="/design" className="text-orange-300 hover:underline">Design</Link>, or make one from your own post in the <Link href="/audit" className="text-orange-300 hover:underline">brand audit</Link>.
    </p>
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr]">
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (ready) void send(); }}>
        <div className="space-y-1.5">
          <label htmlFor="share-template" className="text-sm font-medium">Template</label>
          <select id="share-template" value={id} onChange={(e) => setId(e.target.value)} className={field}>
            {list.map((x) => <option key={x.id} value={x.id} className="bg-neutral-900">{x.name} · {formatById(x.format)?.name}</option>)}
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="share-title" className="text-sm font-medium">Title in the gallery</label>
          <input id="share-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={48} placeholder="Launch with a lifted window" className={field} aria-describedby="share-title-note" aria-invalid={!!titleProblem} />
          <p id="share-title-note" className={cn("text-xs", titleProblem ? "text-rose-300" : "text-muted-foreground")}>{titleProblem ?? "3 to 48 characters. No links, handles or tickers."}</p>
        </div>
        <fieldset className="space-y-1.5">
          <legend className="text-sm font-medium">Tags <span className="font-normal text-muted-foreground">(one to three)</span></legend>
          <div className="flex flex-wrap gap-2">
            {TAGS.map((tg) => {
              const on = tags.includes(tg);
              return (
                <button key={tg} type="button" aria-pressed={on} disabled={!on && tags.length >= 3} onClick={() => setTags(on ? tags.filter((x) => x !== tg) : [...tags, tg])}
                  className={cn("min-h-9 rounded-full px-3 text-xs ring-1 transition disabled:opacity-40", on ? "bg-orange-400/15 text-orange-100 ring-orange-400/40" : "bg-white/[0.04] text-muted-foreground ring-white/10 hover:bg-white/[0.08]")}>
                  {TAG_LABEL[tg]}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="space-y-1.5">
          <label htmlFor="share-credit" className="text-sm font-medium">Credit <span className="font-normal text-muted-foreground">(optional)</span></label>
          <input id="share-credit" value={credit} onChange={(e) => setCredit(e.target.value)} maxLength={40} placeholder="Your project's name" className={field} aria-describedby="share-credit-note" aria-invalid={!!creditProblem} />
          <p id="share-credit-note" className={cn("text-xs", creditProblem ? "text-rose-300" : "text-muted-foreground")}>{creditProblem ?? "Leave it empty to share without a name."}</p>
          {credit && hubs.length > 0 && (
            <select aria-label="Link the credit to your Hub" value={hub} onChange={(e) => setHub(e.target.value)} className={field}>
              <option value="" className="bg-neutral-900">No Hub link</option>
              {hubs.map((s) => <option key={s} value={s} className="bg-neutral-900">Link to the Hub /b/{s}</option>)}
            </select>
          )}
        </div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} className="mt-0.5 size-5 accent-orange-500" />
          <span>This design is my team&apos;s own work, and anyone may use it in their kit.</span>
        </label>
        {signedIn ? (
          <button type="submit" disabled={!ready} className="inline-flex h-11 items-center gap-2 rounded-lg bg-orange-500/90 px-5 text-sm font-medium text-black transition hover:bg-orange-400 disabled:opacity-40">
            {busy ? <LuLoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <LuShare2 aria-hidden="true" className="size-4" />}Share to community
          </button>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">Sharing needs a signed-in wallet, so every design has an author and the daily limit holds. Taking designs needs nothing.</p>
            <SignIn onSignedIn={() => setSignedIn(true)} />
          </div>
        )}
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      </form>

      <div className="space-y-3">
        <p className="text-sm font-medium">What will be shared</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {previews.map(({ k, l }) => (
            <figure key={k.name + k.colors[0].value} className="space-y-1">
              <div className="overflow-hidden rounded-lg ring-1 ring-white/10">
                {l ? <LayoutSvg layout={l} logoSrc={k.logo.src} bg={{ imageUrl: null, palette: k.colors.map((c) => c.value), seed: 1 }} label={`The shared design in a ${k === DEMO_KITS[0] ? "dark" : "light"} demo kit`} /> : <div className="aspect-video bg-white/[0.04]" />}
              </div>
              <figcaption className="text-[11px] text-muted-foreground">{k === DEMO_KITS[0] ? "Dark" : "Light"} demo kit · {l?.pass ? "6/6 checks" : "checks fail"}</figcaption>
            </figure>
          ))}
        </div>
        {problem ? <p role="alert" className="flex items-start gap-2 text-sm text-amber-200"><LuTriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{problem}</p> : null}
        <ul className="space-y-1 text-xs leading-relaxed text-muted-foreground">
          <li>Kept: the layout, the slots, cards, effects and which kit color goes where.</li>
          <li>Taken out: your logo (it becomes a logo slot), your colors and type (each taker&apos;s kit fills them), every word (neutral words, or the taker&apos;s name where yours was) and every picture (a photo slot).</li>
        </ul>
      </div>
    </div>
  );
}
