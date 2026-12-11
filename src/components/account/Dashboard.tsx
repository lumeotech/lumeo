"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { LuCircleCheck, LuCircleX, LuCloud, LuExternalLink, LuLayoutTemplate, LuLoaderCircle, LuLogOut, LuPenTool, LuShare2, LuShieldCheck, LuSparkles, LuTrash2, LuWallet } from "react-icons/lu";
import { shortAddress, type Recent } from "@/lib/account";
import { kitFromStored } from "@/lib/design/kits";
import { formatById } from "@/lib/formats";
import type { Hub } from "@/lib/hub";
import { SAMPLE_KIT } from "@/lib/kit";
import { exampleSentence, templateLayout, type MyTemplate } from "@/lib/my-templates";
import type { Remix } from "@/lib/remix";
import type { StoredKit } from "@/lib/studio-store";
import { trustPosts, trustStats, trustWords } from "@/lib/trust";
import { cn } from "@/lib/utils";
import LayoutSvg from "../LayoutSvg";
import { SIGNED_IN } from "./AccountSync";
import { accountLocal, hubSlugs, loadRecent, loadTemplates, LOCAL_CHANGE, ownKits, removeTemplate } from "./local";
import { forgetSync, mergeOnSignIn, syncOnce } from "./sync";
import { findWallets, signInWith, signOutNow, type WalletOption } from "./wallet";

/**
 * /dashboard (update 37): what belongs to this team in one place: brand kits, My templates, recent posts and cards,
 * and its Hub with the two counts from the Hub panel. Signed out it shows what this browser holds; signing in with a
 * wallet (one signed message) keeps the same things in an account so they follow the team to other devices.
 */

type Local = { kits: StoredKit[]; templates: MyTemplate[]; recent: Recent[]; hubs: string[] };
const readLocal = (): Local => ({ kits: ownKits(), templates: loadTemplates(), recent: loadRecent(), hubs: hubSlugs() });
const card = "rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10";
const ago = (t: number) => new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function SectionHead({ title, count, children }: { title: string; count?: number; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <h2 className="font-heading text-2xl font-extrabold tracking-tight">{title}{count !== undefined && <span className="ml-2 font-mono text-sm font-normal text-muted-foreground">{count}</span>}</h2>
      {children}
    </div>
  );
}

export function SignIn({ onSignedIn }: { onSignedIn: (wallet: string) => void }) {
  const [wallets, setWallets] = useState<WalletOption[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { void findWallets().then(setWallets); }, []);
  async function go(w: WalletOption) {
    setBusy(w.id); setError(null);
    try {
      const wallet = await signInWith(w);
      await mergeOnSignIn(wallet);
      window.dispatchEvent(new Event(SIGNED_IN));
      onSignedIn(wallet);
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }
  return (
    <div className={cn(card, "space-y-3")}>
      <div className="flex items-start gap-3">
        <LuWallet aria-hidden="true" className="mt-1 size-5 shrink-0 text-orange-300" />
        <div className="space-y-1">
          <p className="font-medium">Sign in to keep your kits and templates on every device</p>
          <p className="text-sm text-muted-foreground">Optional. Your wallet signs one message that proves you hold it. No transaction, no approval, no token permission, and Lumeo never asks for a key. The session lasts a day.</p>
        </div>
      </div>
      {wallets === null ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><LuLoaderCircle aria-hidden="true" className="size-4 animate-spin" />Looking for a browser wallet…</p>
        : wallets.length ? (
          <div className="flex flex-wrap gap-2">
            {wallets.map((w) => (
              <button key={w.id} type="button" onClick={() => go(w)} disabled={!!busy}
                className="inline-flex h-10 min-w-44 items-center gap-2 rounded-lg bg-orange-400/15 px-3 text-sm font-medium text-orange-100 ring-1 ring-orange-400/30 transition hover:bg-orange-400/25 disabled:opacity-50">
                {busy === w.id ? <LuLoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : w.icon ? <img src={w.icon} alt="" className="size-5 rounded" /> : <LuWallet aria-hidden="true" className="size-4" />}
                Sign in with {w.name}
              </button>
            ))}
          </div>
        ) : <p className="text-sm text-muted-foreground">No browser wallet on this page. Open it in your wallet app&apos;s browser, or keep going without an account: everything below still works on this device.</p>}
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
      <Link href={`/b/${slug}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/[0.06] px-3 text-sm ring-1 ring-white/10 hover:bg-white/[0.1]">Open Hub<LuExternalLink aria-hidden="true" className="size-3.5" /></Link>
    </li>
  );
}

export default function Dashboard() {
  const [local, setLocal] = useState<Local | null>(null);
  const [wallet, setWallet] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [sync, setSync] = useState<string | null>(null);
  const refresh = useCallback(() => setLocal(readLocal()), []);

  useEffect(() => {
    refresh();
    window.addEventListener(LOCAL_CHANGE, refresh);
    window.addEventListener("storage", refresh);
    const a = accountLocal();
    // Only a browser that signed in asks the server who it is; everyone else sends nothing.
    if (a?.merged) {
      fetch("/api/auth/session", { cache: "no-store" }).then((r) => r.json()).then((j: { wallet?: string | null }) => {
        if (j.wallet) { setWallet(j.wallet); void syncOnce().then((r) => { setSync(r.state === "error" ? "Not saved to your account yet: will retry." : "Saved to your account."); refresh(); }); }
        else forgetSync();
      }).catch(() => setSync("Your account could not be reached.")).finally(() => setChecked(true));
    } else setChecked(true);
    return () => { window.removeEventListener(LOCAL_CHANGE, refresh); window.removeEventListener("storage", refresh); };
  }, [refresh]);

  const kit = useMemo(() => (local?.kits[0] ? kitFromStored(local.kits[0]) : SAMPLE_KIT), [local]);
  const previews = useMemo(() => new Map((local?.templates ?? []).map((t) => [t.id, templateLayout(t, kit, exampleSentence(t))])), [local, kit]);
  const palette = kit.colors.map((c) => c.value);

  async function out() {
    await signOutNow();
    forgetSync();
    setWallet(null);
    setSync(null);
  }

  if (!local || !checked) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><LuLoaderCircle aria-hidden="true" className="size-4 animate-spin" />Opening your dashboard…</p>;

  return (
    <div className="space-y-12">
      {wallet ? (
        <div className={cn(card, "flex flex-wrap items-center justify-between gap-3")}>
          <div className="flex items-center gap-3">
            <LuCloud aria-hidden="true" className="size-5 text-emerald-300" />
            <div>
              <p className="font-medium">Signed in as <span className="font-mono">{shortAddress(wallet)}</span></p>
              <p className="text-sm text-muted-foreground">{sync ?? "Kits, templates, recent posts and Hub links follow you to any device where you sign in."}</p>
            </div>
          </div>
          <button type="button" onClick={out} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/[0.06] px-3 text-sm ring-1 ring-white/10 hover:bg-white/[0.1]"><LuLogOut aria-hidden="true" className="size-4" />Sign out</button>
        </div>
      ) : <SignIn onSignedIn={(w) => { setWallet(w); setSync("Saved to your account."); refresh(); }} />}

      <section className="space-y-4" aria-label="Brand kits">
        <SectionHead title="Brand kits" count={local.kits.length}><Link href="/studio" className="text-sm text-orange-300 hover:underline">Edit kits in Studio</Link></SectionHead>
        {local.kits.length ? (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {local.kits.map((k) => (
              <li key={k.id} className={cn(card, "flex items-center gap-3")}>
                <span className="grid size-12 shrink-0 place-items-center rounded-xl" style={{ background: k.colors[0] }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={k.logo.src} alt="" className="max-h-8 max-w-8 object-contain" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-medium">{k.name}</p>
                  <div className="mt-1 flex gap-1">{k.colors.slice(0, k.useExtra ? 4 : 3).map((c) => <span key={c} title={c} className="size-4 rounded-full ring-1 ring-white/20" style={{ background: c }} />)}</div>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className={cn(card, "text-sm text-muted-foreground")}>No kit of your own yet. <Link href="/studio" className="text-orange-300 hover:underline">Add your logo in Studio</Link> and it shows up here.</p>}
      </section>

      <section className="space-y-4" aria-label="My templates">
        <SectionHead title="My templates" count={local.templates.length}><span className="flex gap-4"><Link href="/community" className="text-sm text-orange-300 hover:underline">Take one from the community</Link><Link href="/audit" className="text-sm text-orange-300 hover:underline">Make one from your own post</Link></span></SectionHead>
        {local.templates.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {local.templates.map((t) => {
              const l = previews.get(t.id);
              return (
                <li key={t.id} className={cn(card, "space-y-3")}>
                  <div className="overflow-hidden rounded-lg ring-1 ring-white/10">
                    {l ? <LayoutSvg layout={l} logoSrc={kit.logo.src} bg={{ imageUrl: null, palette, seed: 1 }} label={`${t.name} template preview`} /> : <p className="p-6 text-sm text-muted-foreground">No preview for this kit.</p>}
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{t.name}</p>
                      <p className="text-xs text-muted-foreground">{formatById(t.format)?.name} · {t.source === "post" ? "read from your post" : t.source === "lumeo" ? "a Lumeo ad template" : t.source === "community" ? "from the community" : "saved from Design"}</p>
                    </div>
                    <button type="button" onClick={() => removeTemplate(t.id)} aria-label={`Delete the ${t.name} template`} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-white/[0.06] hover:text-rose-300"><LuTrash2 aria-hidden="true" className="size-4" /></button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/studio?template=${t.id}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-orange-400/15 px-2.5 text-xs font-medium text-orange-200 ring-1 ring-orange-400/30 hover:bg-orange-400/25"><LuSparkles aria-hidden="true" className="size-3.5" />Use in Studio</Link>
                    <Link href={`/design#template=${t.id}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/[0.06] px-2.5 text-xs ring-1 ring-white/10 hover:bg-white/[0.1]"><LuPenTool aria-hidden="true" className="size-3.5" />Open in Design</Link>
                    {t.source !== "lumeo" && t.source !== "community" && <Link href={`/community/share?template=${t.id}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/[0.06] px-2.5 text-xs ring-1 ring-white/10 hover:bg-white/[0.1]"><LuShare2 aria-hidden="true" className="size-3.5" />Share to community</Link>}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className={cn(card, "flex items-start gap-3 text-sm text-muted-foreground")}>
            <LuLayoutTemplate aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-orange-300" />
            <p>Drop one of your team&apos;s own posts in the <Link href="/audit" className="text-orange-300 hover:underline">brand audit</Link> and choose &quot;Make it my template&quot;. Lumeo reads its layout (an estimate), you fix it in Design, and it stays here for every future post.</p>
          </div>
        )}
      </section>

      <section className="space-y-4" aria-label="Recent posts and cards">
        <SectionHead title="Recent posts and cards" count={local.recent.length} />
        {local.recent.length ? (
          <ul className="divide-y divide-white/10 overflow-hidden rounded-2xl ring-1 ring-white/10">
            {local.recent.map((r) => (
              <li key={`${r.at}-${r.file}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-white/[0.02] px-4 py-3 text-sm">
                {r.pass ? <LuCircleCheck aria-label="All six checks passed" className="size-4 shrink-0 text-emerald-300" /> : <LuCircleX aria-label="A check failed" className="size-4 shrink-0 text-rose-300" />}
                <span className="min-w-0 flex-1 truncate">{r.text || r.file}</span>
                <span className="text-xs text-muted-foreground">{r.kind === "card" ? "Card" : "Post"} · {formatById(r.format)?.name ?? r.format} · {r.kit}</span>
                <span className="font-mono text-xs text-muted-foreground">{ago(r.at)}</span>
              </li>
            ))}
          </ul>
        ) : <p className={cn(card, "text-sm text-muted-foreground")}>Posts and cards you download from Studio, Design and the card studio show up here (their words and receipt, never the image).</p>}
      </section>

      <section className="space-y-4" aria-label="Hub">
        <SectionHead title="Hub" count={local.hubs.length} />
        {local.hubs.length ? <ul className="space-y-3">{local.hubs.map((s) => <HubRow key={s} slug={s} />)}</ul>
          : <p className={cn(card, "text-sm text-muted-foreground")}>No Hub on this browser yet. <Link href="/hub" className="text-orange-300 hover:underline">Publish your official Hub</Link>: its on-brand and proof counts show up here.</p>}
      </section>
    </div>
  );
}
