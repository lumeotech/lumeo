"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { IconType } from "react-icons";
import { LuCircleCheck, LuCloud, LuExternalLink, LuFileDown, LuFileUp, LuGlobe, LuLayoutGrid, LuLayoutTemplate, LuLoaderCircle, LuLogOut, LuPalette, LuPlus, LuShieldCheck, LuTrash2, LuWallet, LuWandSparkles } from "react-icons/lu";
import { toast } from "sonner";
import { shortAddress, type Recent } from "@/lib/account";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { START_SEED } from "@/lib/design/library";
import { formatById } from "@/lib/formats";
import type { Hub } from "@/lib/hub";
import { planLayouts } from "@/lib/layout";
import { exampleSentence, templateLayout, type MyTemplate } from "@/lib/my-templates";
import { parseAnnouncement } from "@/lib/parse";
import type { Remix } from "@/lib/remix";
import type { StoredKit } from "@/lib/studio-store";
import { trustPosts, trustStats, trustWords } from "@/lib/trust";
import { cn } from "@/lib/utils";
import { Wordmark } from "../Chrome";
import { addKits, downloadKits } from "../kit-files";
import { KitSwitcher } from "../KitSwitcher";
import LayoutSvg from "../LayoutSvg";
import { SIGNED_IN } from "./AccountSync";
import { DesignsView, Dialog, go, NewDesign, quiet, useDesigns } from "./Designs";
import { accountLocal, hubSlugs, loadRecent, loadTemplates, LOCAL_CHANGE, ownKits, removeTemplate } from "./local";
import { forgetSync, mergeOnSignIn, syncOnce } from "./sync";
import { findWallets, signInWith, signOutNow, walletHint, type SignInStep, type WalletOption } from "./wallet";

/**
 * /dashboard: the team's workspace. Its designs first (this browser's, one click from the editor), then brand kits, My
 * templates and its Hub with the two counts from the Hub panel. Signed out it shows what this browser holds; signing in
 * with a wallet (one signed message) keeps kits, templates, recent posts and Hub links in an account. Designs are not
 * part of the account: they move between devices as files.
 */

type Local = { kits: StoredKit[]; templates: MyTemplate[]; recent: Recent[]; hubs: string[] };
const readLocal = (): Local => ({ kits: ownKits(), templates: loadTemplates(), recent: loadRecent(), hubs: hubSlugs() });
const card = "rounded-2xl bg-card p-4";
const link = "text-orange-300 underline underline-offset-4";

export function SignIn({ onSignedIn, bare, title = "Sign in to keep your kits and templates on every device" }: { onSignedIn: (wallet: string) => void; bare?: boolean; title?: string }) {
  const [wallets, setWallets] = useState<WalletOption[] | null>(null);
  const [busy, setBusy] = useState<{ id: string; name: string; step: SignInStep } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const attempt = useRef<AbortController | null>(null);
  useEffect(() => { void findWallets().then(setWallets); return () => attempt.current?.abort(); }, []);
  function stop() { attempt.current?.abort(); setBusy(null); }
  async function go(w: WalletOption) {
    attempt.current?.abort(); // another wallet was still being asked
    const { signal } = (attempt.current = new AbortController());
    setError(null);
    try {
      const wallet = await signInWith(w, signal, (step) => setBusy({ id: w.id, name: w.name, step }));
      await mergeOnSignIn(wallet);
      window.dispatchEvent(new Event(SIGNED_IN));
      onSignedIn(wallet);
    } catch (e) { if (!signal.aborted) setError((e as Error).message); } finally { if (!signal.aborted) setBusy(null); }
  }
  return (
    <div className={cn(!bare && card, "space-y-3")}>
      <div className="flex items-start gap-3">
        <LuWallet aria-hidden="true" className="mt-1 size-5 shrink-0 text-orange-300" />
        <div className="space-y-1">
          <p className="font-medium">{title}</p>
          <p className="text-sm text-muted-foreground">Optional. Your wallet signs one message that proves you hold it. No transaction, no approval, no token permission, and Lumeo never asks for a key. The session lasts a day.</p>
        </div>
      </div>
      {wallets === null ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><LuLoaderCircle aria-hidden="true" className="size-4 animate-spin" />Looking for a browser wallet…</p>
        : wallets.length ? (
          <div className="flex flex-wrap gap-2">
            {wallets.map((w) => (
              <button key={w.id} type="button" onClick={() => go(w)} disabled={busy?.id === w.id || busy?.step === "check"}
                className="inline-flex h-10 min-w-44 items-center gap-2 rounded-lg bg-orange-400/15 px-3 text-sm font-medium text-orange-100 ring-1 ring-orange-400/30 transition hover:bg-orange-400/25 disabled:opacity-50">
                {busy?.id === w.id ? <LuLoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : w.icon ? <img src={w.icon} alt="" width={20} height={20} className="size-5 rounded" /> : <LuWallet aria-hidden="true" className="size-4" />}
                Sign in with {w.name}
              </button>
            ))}
          </div>
        ) : <p className="text-sm text-muted-foreground">No browser wallet on this page. Open it in your wallet app&apos;s browser, or keep going without an account: everything else still works on this device.</p>}
      <div role="status" className="text-sm">
        {busy?.step === "check" ? <p>Signed. Checking it with Lumeo…</p> : busy && (
          <>
            <p>{walletHint(busy)}</p>
            <button type="button" onClick={stop} className="inline-flex min-h-11 items-center underline underline-offset-4">Cancel</button>
          </>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    </div>
  );
}

function HubRow({ slug }: { slug: string }) {
  const [state, setState] = useState<{ name: string; words: ReturnType<typeof trustWords> } | "missing" | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const h = await fetch(`/api/hub/${slug}`);
        if (!h.ok) { if (live) setState("missing"); return; }
        const { hub } = (await h.json()) as { hub: Hub };
        const r = await fetch(`/api/hub/${slug}/remix`).then((x) => x.json()).catch(() => ({ remixes: [] })) as { remixes?: Remix[] };
        if (live) setState({ name: hub.name, words: trustWords(trustStats(trustPosts(hub, r.remixes ?? []))) });
      } catch { if (live) setState("missing"); }
    })();
    return () => { live = false; };
  }, [slug]);
  return (
    <li className={cn(card, "flex flex-wrap items-center justify-between gap-3")}>
      <div className="min-w-0 space-y-1">
        <p className="font-medium">{state && state !== "missing" ? state.name : slug}<span className="ml-2 font-mono text-xs text-muted-foreground">/b/{slug}</span></p>
        {state === null ? <p className="text-sm text-muted-foreground">Counting…</p>
          : state === "missing" ? <p className="text-sm text-muted-foreground">This Hub could not be read right now.</p>
          : state.words ? (
            <div className="space-y-0.5 text-sm">
              <p className="flex items-center gap-1.5"><LuCircleCheck aria-hidden="true" className="size-4 text-emerald-300" />On brand: {state.words.brand}</p>
              <p className="flex items-center gap-1.5"><LuShieldCheck aria-hidden="true" className="size-4 text-emerald-300" />With proof: {state.words.proof}</p>
            </div>
          ) : <p className="text-sm text-muted-foreground">No posts on this Hub yet.</p>}
      </div>
      <Link href={`/b/${slug}`} className={quiet}>Open Hub<LuExternalLink aria-hidden="true" /></Link>
    </li>
  );
}

// ---- the views ----

function Head({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="font-heading text-3xl font-extrabold tracking-tight">{title}</h1><div className="flex flex-wrap gap-2">{children}</div></div>;
}
const GRID = "grid gap-x-5 gap-y-7 min-[560px]:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(250px,1fr))]";

function KitTile({ k, using, onUse }: { k: KitChoice; using: boolean; onUse: () => void }) {
  const l = useMemo(() => planLayouts(k.kit, formatById("post-16x9")!, parseAnnouncement("One brand. Every visual."), START_SEED).find((x) => x.pass), [k]);
  return (
    <li className="min-w-0">
      <div className="overflow-hidden rounded-2xl bg-card">{l ? <LayoutSvg layout={l} logoSrc={k.kit.logo.src} bg={{ imageUrl: null, palette: k.kit.colors.map((c) => c.value), seed: START_SEED }} label={`A post in the ${k.name} kit`} /> : <p className="grid aspect-video place-items-center p-4 text-center text-sm text-muted-foreground">No layout passes every check in this kit yet.</p>}</div>
      <div className="flex items-center gap-3 pt-2.5 pl-1">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold">{k.name}</h3>
          <p className="mt-1 flex gap-1">{k.kit.colors.map((c) => <span key={c.role} title={c.value} className="size-4 rounded-full ring-1 ring-white/20" style={{ background: c.value }} />)}</p>
        </div>
        <button type="button" aria-pressed={using} onClick={onUse} aria-label={`Use the ${k.name} kit for new designs`} className={cn(quiet, using && "bg-orange-400/15 text-orange-200 hover:bg-orange-400/20")}>{using ? "In use" : "Use"}</button>
      </div>
    </li>
  );
}

function KitsView({ choices, hasOwn, active, onUse, onImport }: { choices: KitChoice[]; hasOwn: boolean; active: string; onUse: (id: string) => void; onImport: (f: File) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const tiles = (list: KitChoice[]) => <ul className={GRID}>{list.map((k) => <KitTile key={k.id} k={k} using={k.id === active} onUse={() => onUse(k.id)} />)}</ul>;
  return (
    <>
      <Head title="Brand kits">
        <button type="button" onClick={() => file.current?.click()} className={quiet}><LuFileUp aria-hidden="true" />Import</button>
        {hasOwn && <button type="button" onClick={downloadKits} className={quiet}><LuFileDown aria-hidden="true" />Export all</button>}
        <Link href="/studio" className={go}>{hasOwn ? "Edit kits in Studio" : "Make your kit in Studio"}</Link>
        <input ref={file} type="file" accept="application/json,.json,.lumeo" aria-label="Import kits from a file" tabIndex={-1} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onImport(f); }} />
      </Head>
      <h2 className="mb-4 text-lg font-semibold">Your kits</h2>
      {hasOwn ? tiles(choices.filter((k) => k.own)) : <p className="max-w-xl text-[15px] text-muted-foreground">No kit of your own yet. <Link href="/studio" className={link}>Add your logo in Studio</Link> or paste your website there, and your kit shows up here.</p>}
      <h2 className="mt-12 mb-4 text-lg font-semibold">Ready-made</h2>
      {tiles(choices.filter((k) => !k.own))}
    </>
  );
}

function TemplatesView({ templates, kit }: { templates: MyTemplate[]; kit: KitChoice }) {
  const previews = useMemo(() => new Map(templates.map((t) => [t.id, templateLayout(t, kit.kit, exampleSentence(t))])), [templates, kit]);
  return (
    <>
      <Head title="Templates">
        <Link href="/community" className={quiet}><LuGlobe aria-hidden="true" />From the community</Link>
        <Link href="/audit" className={quiet}><LuFileUp aria-hidden="true" />From your own post</Link>
      </Head>
      {templates.length ? (
        <ul className={GRID}>
          {templates.map((t) => {
            const l = previews.get(t.id);
            return (
              <li key={t.id} className="min-w-0">
                <Link href={`/design#template=${t.id}`} aria-label={`Start a design from the ${t.name} template`} className="block overflow-hidden rounded-2xl bg-card transition-opacity hover:opacity-90">
                  {l ? <LayoutSvg layout={l} logoSrc={kit.kit.logo.src} bg={{ imageUrl: null, palette: kit.kit.colors.map((c) => c.value), seed: 1 }} label="" /> : <span className="grid aspect-video place-items-center p-4 text-sm text-muted-foreground">No preview for this kit.</span>}
                </Link>
                <div className="flex items-start gap-2 pt-2.5 pl-1">
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-[15px] font-semibold">{t.name}</h3>
                    <p className="text-[13px] text-muted-foreground">{formatById(t.format)?.name} · {t.source === "post" ? "read from your post" : t.source === "lumeo" ? "a Lumeo ad template" : t.source === "community" ? "from the community" : "saved from Design"}</p>
                    <p className="mt-1 flex flex-wrap gap-x-4 text-[13px]">
                      <Link href={`/studio?template=${t.id}`} className={cn(link, "py-1.5")}>Use in Studio</Link>
                      {t.source !== "lumeo" && t.source !== "community" && <Link href={`/community/share?template=${t.id}`} className={cn(link, "py-1.5")}>Share to community</Link>}
                    </p>
                  </div>
                  <button type="button" onClick={() => removeTemplate(t.id)} aria-label={`Delete the ${t.name} template`} className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-rose-300 md:size-9"><LuTrash2 aria-hidden="true" className="size-4" /></button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : <p className="max-w-xl text-[15px] text-muted-foreground">No templates yet. Drop one of your team&apos;s own posts in the <Link href="/audit" className={link}>brand audit</Link> and choose &quot;Make it my template&quot;. Lumeo reads its layout (an estimate), you fix it in Design, and it stays here for every future post.</p>}
    </>
  );
}

function HubView({ hubs }: { hubs: string[] }) {
  return (
    <>
      <Head title="Hub"><Link href="/hub" className={quiet}><LuGlobe aria-hidden="true" />{hubs.length ? "Manage your Hub" : "Publish your Hub"}</Link></Head>
      {hubs.length ? <ul className="space-y-3">{hubs.map((s) => <HubRow key={s} slug={s} />)}</ul>
        : <p className="max-w-xl text-[15px] text-muted-foreground">No Hub on this browser yet. <Link href="/hub" className={link}>Publish your official Hub</Link>: its on-brand and proof counts show up here.</p>}
    </>
  );
}

// ---- the frame around them ----

const VIEWS: { id: string; label: string; icon: IconType }[] = [
  { id: "designs", label: "Designs", icon: LuLayoutGrid }, { id: "kits", label: "Brand kits", icon: LuPalette }, { id: "templates", label: "Templates", icon: LuLayoutTemplate }, { id: "hub", label: "Hub", icon: LuGlobe },
];
const KIT_KEY = "lumeo.dashboard.kit";
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

export default function Dashboard() {
  const [local, setLocal] = useState<Local | null>(null);
  const [choices, setChoices] = useState<KitChoice[]>(() => kitChoices(null));
  const [kitId, setKitId] = useState<string | null>(null);
  const [view, setView] = useState("designs");
  const [open, setOpen] = useState<"new" | "account" | null>(null);
  const [wallet, setWallet] = useState<string | null>(null);
  const [sync, setSync] = useState<string | null>(null);
  const raw = useRef<string | null | undefined>(undefined);
  const refresh = useCallback(() => {
    setLocal(readLocal());
    const now = read(STUDIO_STORE_KEY);
    if (now !== raw.current) { raw.current = now; setChoices(kitChoices(now)); }
  }, []);

  useEffect(() => {
    refresh();
    setKitId(read(KIT_KEY));
    const go = () => { const id = window.location.hash.slice(1); setView(VIEWS.some((v) => v.id === id) ? id : "designs"); window.scrollTo(0, 0); };
    go();
    window.addEventListener("hashchange", go);
    window.addEventListener(LOCAL_CHANGE, refresh);
    window.addEventListener("storage", refresh);
    // Only a browser that signed in asks the server who it is; everyone else sends nothing.
    if (accountLocal()) {
      fetch("/api/auth/session", { cache: "no-store" }).then((r) => r.json()).then((j: { wallet?: string | null }) => {
        if (j.wallet) { setWallet(j.wallet); void syncOnce().then((r) => { setSync(r.state === "error" ? "Not saved to your account yet: will retry." : "Saved to your account."); refresh(); }); }
        else forgetSync();
      }).catch(() => setSync("Your account could not be reached."));
    }
    return () => { window.removeEventListener("hashchange", go); window.removeEventListener(LOCAL_CHANGE, refresh); window.removeEventListener("storage", refresh); };
  }, [refresh]);

  const kit = choices.find((c) => c.id === kitId) ?? choices.find((c) => c.id === activeKitId(raw.current ?? null)) ?? choices[0];
  const list = useDesigns(choices, !!local);
  const pickKit = (id: string) => { setKitId(id); try { localStorage.setItem(KIT_KEY, id); } catch { /* kept for this visit */ } };
  const importKits = (f: File) => void addKits(f).then((r) => { if (r.raw) { refresh(); pickKit(r.added!); window.dispatchEvent(new Event(LOCAL_CHANGE)); } toast(r.said); });
  async function out() { await signOutNow(); forgetSync(); setWallet(null); setSync(null); setOpen(null); }

  const kits = (className: string, align: "start" | "end") => (
    <KitSwitcher align={align} className={className} activeId={kit.id} onPick={pickKit} onImport={importKits} onExport={downloadKits}
      items={choices.map((c) => ({ id: c.id, name: c.name, kit: c.kit, group: c.own ? "Your kits" : "Ready-made" }))} />
  );
  const item = (v: (typeof VIEWS)[number], className: string) => (
    <a key={v.id} href={`#${v.id}`} aria-current={view === v.id ? "page" : undefined} className={cn("group text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:text-foreground", className)}>
      <v.icon aria-hidden="true" className="size-5 group-aria-[current=page]:text-orange-300" />{v.label}
      {v.id === "designs" && Array.isArray(list) && list.length > 0 && <span className="ml-auto text-[13px] text-muted-foreground max-md:hidden">{list.length}</span>}
    </a>
  );
  const tab = "flex h-full flex-col items-center justify-center gap-1 text-xs font-medium";

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[236px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-3 bg-card p-4 md:flex">
        <Wordmark className="mb-2 px-1.5" />
        {kits("h-11 w-full rounded-xl bg-accent px-3 text-sm ring-0", "start")}
        <button type="button" onClick={() => setOpen("new")} className={cn(go, "w-full")}><LuPlus aria-hidden="true" />New design</button>
        <nav aria-label="Workspace" className="mt-2 grid gap-0.5">
          {VIEWS.map((v) => item(v, "flex h-10 items-center gap-3 rounded-xl px-3 text-[15px] font-medium hover:bg-accent/60 aria-[current=page]:bg-accent"))}
        </nav>
        <div className="mt-auto grid gap-1">
          <Link href="/studio" className="flex h-10 items-center gap-3 rounded-xl px-3 text-[15px] font-medium text-muted-foreground hover:bg-accent/60 hover:text-foreground"><LuWandSparkles aria-hidden="true" className="size-5" />Studio</Link>
          <button type="button" onClick={() => setOpen("account")} className={cn(quiet, "w-full")}>{wallet ? <><LuCloud aria-hidden="true" className="!text-emerald-300" /><span className="font-mono text-[13px]">{shortAddress(wallet)}</span></> : <><LuWallet aria-hidden="true" />Sign in to sync kits</>}</button>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex items-center gap-2 bg-background/95 px-4 py-2 backdrop-blur md:hidden">
        <Wordmark className="mr-auto min-h-11" />
        {kits("h-11 w-36 rounded-xl bg-accent px-2.5 text-[13px] ring-0", "end")}
        <button type="button" aria-label={wallet ? "Your account" : "Sign in to sync kits"} onClick={() => setOpen("account")} className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent">{wallet ? <LuCloud aria-hidden="true" className="size-5 text-emerald-300" /> : <LuWallet aria-hidden="true" className="size-5 text-muted-foreground" />}</button>
      </header>

      <main className="mx-auto w-full max-w-[1440px] min-w-0 px-4 pt-3 pb-28 sm:px-6 md:pt-6 md:pb-16 xl:px-8">
        {view === "designs" ? <DesignsView kit={kit} list={list} ready={!!local} recent={local?.recent ?? []} />
          : !local ? null
          : view === "kits" ? <KitsView choices={choices} hasOwn={local.kits.length > 0} active={kit.id} onUse={pickKit} onImport={importKits} />
          : view === "templates" ? <TemplatesView templates={local.templates} kit={kit} />
          : <HubView hubs={local.hubs} />}
      </main>

      <nav aria-label="Workspace" className="fixed inset-x-0 bottom-0 z-40 grid h-[calc(66px+env(safe-area-inset-bottom))] grid-cols-5 items-center bg-card px-1 pb-[env(safe-area-inset-bottom)] md:hidden">
        {VIEWS.slice(0, 2).map((v) => item(v, tab))}
        <button type="button" aria-label="New design" onClick={() => setOpen("new")} className="grid h-12 w-14 place-items-center justify-self-center rounded-2xl bg-primary text-primary-foreground"><LuPlus aria-hidden="true" className="size-6" /></button>
        {VIEWS.slice(2).map((v) => item(v, tab))}
      </nav>

      {open === "new" && <NewDesign kit={kit} choices={choices} onClose={() => setOpen(null)} />}
      {open === "account" && (
        <Dialog title={wallet ? "Your account" : "Sign in"} onClose={() => setOpen(null)}>
          {wallet ? (
            <div className="space-y-4">
              <p className="text-[15px]">Signed in as <span className="font-mono">{shortAddress(wallet)}</span>. {sync}</p>
              <p className="text-sm text-muted-foreground">Kits, templates, recent posts and Hub links follow you to any device where you sign in. Designs stay in this browser.</p>
              <button type="button" onClick={out} className={quiet}><LuLogOut aria-hidden="true" />Sign out</button>
            </div>
          ) : <SignIn bare onSignedIn={(w) => { setWallet(w); setSync("Saved to your account."); refresh(); }} />}
        </Dialog>
      )}
    </div>
  );
}
