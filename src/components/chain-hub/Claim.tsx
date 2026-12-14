"use client";

import { useEffect, useRef, useState } from "react";
import { LuCheck, LuCopy, LuDownload, LuGlobe, LuLoaderCircle, LuTrash2, LuUpload, LuWallet, LuX } from "react-icons/lu";
import { FaGithub, FaXTwitter } from "react-icons/fa6";
import { findWallets, signInWith, walletHint, type SignInStep } from "@/components/account/wallet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { claimCode, claimDomain, claimMetaTag, claimPostText, claimRecord, type ChainProject } from "@/lib/chain-hub";
import { hashKey, MAX_LINKS, MAX_LOGO, newOwnerKey, txtName, type HubKit, type HubLink } from "@/lib/hub";
import type { FontKey } from "@/lib/kit";
import { CLAIM_FILE, newClaimFileUrl, repoOf } from "@/lib/repo-posts";
import { cn } from "@/lib/utils";

const KEYS = "lumeo.chainhub.keys";
const keys = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(KEYS) ?? "{}"); } catch { return {}; } };
export const savedKey = (token: string): string | null => keys()[token] ?? null;
const saveKey = (token: string, key: string | null) => {
  try { const k = keys(); if (key) k[token] = key; else delete k[token]; localStorage.setItem(KEYS, JSON.stringify(k)); } catch { /* the key file is the backup */ }
};

const box = "space-y-5 rounded-xl border border-white/15 bg-card p-5 sm:p-6";
const tab = (on: boolean) => cn("inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm ring-1 transition", on ? "bg-white text-black ring-white" : "text-muted-foreground ring-white/10 hover:text-foreground hover:ring-white/25");

export async function send(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const r = await fetch("/api/chain-hub", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new Error(String(j.error ?? "The server did not answer."));
  return j;
}

function CopyLine({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-xl bg-black/40 px-3 py-2 ring-1 ring-white/10">
      <code className="min-w-0 flex-1 font-mono text-[11px] break-all text-foreground/90">{value}</code>
      <button type="button" aria-label={label} onClick={() => void navigator.clipboard.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })} className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-white/[0.08] hover:text-foreground">
        {done ? <LuCheck className="size-4 text-emerald-400" /> : <LuCopy className="size-4" />}
      </button>
    </div>
  );
}

function Head({ title, sub, onClose }: { title: string; sub: string; onClose: () => void }) {
  return (
    <div className="flex items-start gap-4">
      <div className="min-w-0 flex-1 space-y-1"><h2 className="font-heading text-2xl font-extrabold tracking-tight">{title}</h2><p className="text-sm text-muted-foreground">{sub}</p></div>
      <button type="button" aria-label="Close" onClick={onClose} className="grid size-10 place-items-center rounded-full text-muted-foreground ring-1 ring-white/10 hover:text-foreground"><LuX className="size-4" /></button>
    </div>
  );
}

type Method = "domain" | "x" | "github" | "wallet";

/**
 * Claim (or, with mode "remove", take down) a page: this browser makes an owner key, the team proves the brand is
 * theirs one way, and Lumeo binds the key's SHA-256 to the page. The key never leaves the browser except in requests.
 */
export function ClaimPanel({ project: p, mode = "claim", onClose, onClaimed, onRemoved }: {
  project: ChainProject; mode?: "claim" | "remove"; onClose: () => void;
  onClaimed?: (p: ChainProject, key: string) => void; onRemoved?: () => void;
}) {
  const domain = claimDomain(p.links);
  const [method, setMethod] = useState<Method>(domain ? "domain" : p.links.x ? "x" : "wallet");
  const [key, setKey] = useState("");
  const [hash, setHash] = useState("");
  const [post, setPost] = useState("");
  const [repo, setRepo] = useState("");
  /** The repo's default branch, once GitHub named it: the link that makes the file needs it. */
  const [branch, setBranch] = useState<string | null>(null);
  const repoName = repoOf(repo);
  useEffect(() => {
    setBranch(null);
    if (!repoName) return;
    const ac = new AbortController(), t = setTimeout(() => void fetch(`/api/github?repo=${encodeURIComponent(repoName)}`, { signal: ac.signal }).then((r) => (r.ok ? r.json() : null)).then((j) => setBranch((j as { branch?: string } | null)?.branch ?? null), () => {}), 500);
    return () => { clearTimeout(t); ac.abort(); };
  }, [repoName]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ name: string; step: SignInStep } | null>(null);
  const attempt = useRef<AbortController | null>(null);
  useEffect(() => () => attempt.current?.abort(), []); // closing the form stops waiting for the wallet
  useEffect(() => {
    const k = savedKey(p.token) ?? newOwnerKey();
    setKey(k);
    void hashKey(k).then(setHash);
  }, [p.token]);

  const go = async () => {
    setBusy(true); setError(null);
    try {
      if (method === "wallet") {
        const ws = await findWallets();
        if (!ws.length) throw new Error("No browser wallet found on this page. Open it in a browser with your wallet.");
        attempt.current = new AbortController();
        await signInWith(ws[0], attempt.current.signal, (step) => setAsking({ name: ws[0].name, step }));
      }
      const j = await send({ action: mode === "claim" ? "claim" : "takedown", token: p.token, key, method, post, repo });
      if (mode === "claim") { saveKey(p.token, key); onClaimed?.(j.project as ChainProject, key); } else { saveKey(p.token, null); onRemoved?.(); }
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); setAsking(null); }
  };
  const keyFile = () => {
    const a = document.createElement("a");
    a.href = `data:text/plain;charset=utf-8,${encodeURIComponent(`Lumeo owner key for ${p.name} (${p.token})\n${key}\nKeep it private: it edits and removes the page.\n`)}`;
    a.download = `lumeo-owner-key-${p.symbol || p.token.slice(2, 8)}.txt`; a.click();
  };
  const name = p.team?.name ?? p.name;
  const postText = hash ? claimPostText(name, hash) : "";

  return (
    <section id="claim" aria-label={mode === "claim" ? "Claim this brand" : "Prove it and remove the page"} className={box}>
      <Head title={mode === "claim" ? `Claim ${name}` : `Remove ${name}'s page now`} onClose={onClose}
        sub={mode === "claim" ? "Prove you run the project one way. Then you set the kit, lock it and decide what the page shows." : "Prove you run the project one way, and the page goes at once. Lumeo will not list the token again."} />
      <div className="space-y-2">
        <p className="text-sm font-medium">1. Your owner key</p>
        <p className="text-xs text-muted-foreground">Made in this browser. Lumeo only ever stores its SHA-256. Keep the file: it is how you edit the page from another device.</p>
        <div className="flex flex-wrap items-center gap-2"><div className="min-w-0 flex-1"><CopyLine value={key} label="Copy the owner key" /></div><Button variant="secondary" className="h-10 rounded-lg px-4" onClick={keyFile} disabled={!key}><LuDownload />Key file</Button></div>
      </div>
      <div className="space-y-3">
        <p className="text-sm font-medium">2. One proof</p>
        <div role="tablist" aria-label="Proof" className="flex flex-wrap gap-2">
          <button type="button" role="tab" aria-selected={method === "domain"} disabled={!domain} onClick={() => setMethod("domain")} className={cn(tab(method === "domain"), !domain && "opacity-40")}><LuGlobe className="size-4" />Website{domain ? ` (${domain})` : ""}</button>
          <button type="button" role="tab" aria-selected={method === "x"} disabled={!p.links.x} onClick={() => setMethod("x")} className={cn(tab(method === "x"), !p.links.x && "opacity-40")}><FaXTwitter className="size-3.5" />X post{p.links.x ? ` (@${p.links.x})` : ""}</button>
          <button type="button" role="tab" aria-selected={method === "github"} disabled={!domain} onClick={() => setMethod("github")} className={cn(tab(method === "github"), !domain && "opacity-40")}><FaGithub className="size-4" />GitHub repo</button>
          <button type="button" role="tab" aria-selected={method === "wallet"} onClick={() => setMethod("wallet")} className={tab(method === "wallet")}><LuWallet className="size-4" />Wallet</button>
        </div>
        {(!domain || !p.links.x) && <p className="text-xs text-muted-foreground">Website, X and GitHub proofs use the links the team listed on DEX Screener{!domain && !p.links.x ? "; there are none" : ""}.</p>}
        {method === "domain" && domain && hash && (
          <div className="space-y-2 text-sm">
            <p>Add this TXT record at <code className="font-mono text-orange-200">{txtName(domain)}</code>:</p>
            <CopyLine value={claimRecord(p.token, hash)} label="Copy the TXT value" />
            <p className="text-muted-foreground">Or put this tag in the &lt;head&gt; of https://{domain}/:</p>
            <CopyLine value={claimMetaTag(p.token, hash)} label="Copy the meta tag" />
          </div>
        )}
        {method === "x" && p.links.x && hash && (
          <div className="space-y-2 text-sm">
            <p>Post this from <span className="font-medium">@{p.links.x}</span> (the code {claimCode(hash)} is what counts; the words around it can change):</p>
            <CopyLine value={postText} label="Copy the post" />
            <a href={`https://x.com/intent/post?text=${encodeURIComponent(postText)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-card px-4 text-sm ring-1 ring-white/10 hover:ring-white/25"><FaXTwitter className="size-3.5" />Open it on X</a>
            <label className="block space-y-1.5 pt-2"><span className="text-sm font-medium">Link to the post</span><Input value={post} onChange={(e) => setPost(e.target.value)} placeholder={`https://x.com/${p.links.x}/status/…`} spellCheck={false} /></label>
          </div>
        )}
        {method === "github" && domain && hash && (
          <div className="space-y-2 text-sm">
            <label className="block space-y-1.5"><span className="text-sm font-medium">Your repo</span><Input value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="github.com/you/repo" spellCheck={false} autoCapitalize="off" /></label>
            <p className="pt-2">Commit a file named <code className="font-mono text-orange-200">{CLAIM_FILE}</code> with this line to the repo&apos;s default branch:</p>
            <CopyLine value={claimRecord(p.token, hash)} label="Copy the claim line" />
            {repoName && branch && <a href={newClaimFileUrl(repoName, branch, claimRecord(p.token, hash))} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-card px-4 text-sm ring-1 ring-white/10 hover:ring-white/25"><FaGithub className="size-4" />Make the file on GitHub</a>}
            <p className="text-muted-foreground">The repo must be public, and https://{domain}/ has to link to its GitHub account. After that, every push updates the post on this page.</p>
          </div>
        )}
        {method === "wallet" && (
          <p className="text-sm text-muted-foreground">Sign one message with {p.launch ? <>the wallet that launched the token on Pons (<code className="font-mono text-foreground">{p.launch.wallet.slice(0, 6)}…{p.launch.wallet.slice(-4)}</code>)</> : "the wallet the token's owner() names"}{p.launch ? ", or the token's owner()" : ""}. It is a sign-in message only: no transaction, no approval.</p>
        )}
      </div>
      <p role="status" className="text-sm empty:hidden">{asking && asking.step !== "check" ? walletHint(asking) : ""}</p>
      {error && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200 ring-1 ring-red-400/25">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button className="h-10 rounded-lg px-4" disabled={busy || !hash || (method === "x" && !post.trim()) || (method === "github" && !repoName)} onClick={() => void go()} variant={mode === "remove" ? "destructive" : "default"}>
          {busy ? <LuLoaderCircle className="animate-spin" /> : method === "wallet" ? <LuWallet /> : <LuCheck />}
          {mode === "claim" ? (method === "wallet" ? "Sign in and claim" : "Check and claim") : (method === "wallet" ? "Sign in and remove" : "Check and remove")}
        </Button>
        <Button variant="ghost" className="h-10 rounded-lg px-4" onClick={onClose}>Cancel</Button>
      </div>
    </section>
  );
}

/** Takedown: at once with the owner key or a proof; otherwise a request the Lumeo team reviews. */
export function TakedownPanel({ project: p, ownerKey, onClose, onRemoved }: { project: ChainProject; ownerKey: string | null; onClose: () => void; onRemoved: () => void }) {
  const [prove, setProve] = useState(false);
  const [reason, setReason] = useState("");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const name = p.team?.name ?? p.name;
  const go = async (body: Record<string, unknown>) => {
    setBusy(true); setError(null);
    try {
      const j = await send({ action: "takedown", token: p.token, ...body });
      if (j.removed) { saveKey(p.token, null); onRemoved(); } else setSent(true);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  if (prove) return <ClaimPanel project={p} mode="remove" onClose={() => setProve(false)} onRemoved={onRemoved} />;
  return (
    <section id="remove" aria-label="Remove this page" className={box}>
      <Head title={`Remove ${name}'s page`} onClose={onClose} sub={ownerKey ? "You hold this page's owner key in this browser." : "If you run the project, prove it and the page goes at once. Anyone else can ask, and the Lumeo team reviews the request."} />
      {ownerKey ? (
        <Button variant="destructive" className="h-10 rounded-lg px-4" disabled={busy} onClick={() => void go({ key: ownerKey })}>{busy ? <LuLoaderCircle className="animate-spin" /> : <LuTrash2 />}Remove the page now</Button>
      ) : sent ? (
        <p role="status" className="rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-100 ring-1 ring-emerald-400/25">Request sent. The Lumeo team will look at it; the page stays up until then.</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <p className="text-sm font-medium">I run {name}</p>
            <p className="text-sm text-muted-foreground">Prove it with your website, X account, GitHub repo or launch wallet, the same way as a claim.</p>
            <Button variant="secondary" className="h-10 rounded-lg px-4" onClick={() => setProve(true)}>Prove it and remove now</Button>
          </div>
          <div className="space-y-3">
            <label className="block space-y-1.5"><span className="text-sm font-medium">Why should it go?</span>
              <textarea aria-label="Why should it go?" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} className="w-full rounded-xl bg-black/30 px-3 py-2 text-sm ring-1 ring-white/10 outline-none focus-visible:ring-2 focus-visible:ring-orange-300/60" /></label>
            <label className="block space-y-1.5"><span className="text-sm font-medium">How to reach you (optional)</span><Input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={120} placeholder="email or X handle" /></label>
            <Button variant="secondary" className="h-10 rounded-lg px-4" disabled={busy || reason.trim().length < 5} onClick={() => void go({ reason, contact })}>{busy ? <LuLoaderCircle className="animate-spin" /> : null}Send request</Button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200 ring-1 ring-red-400/25">{error}</p>}
    </section>
  );
}

const ROLES = ["Background", "Accent", "Text", "Extra"];
const FACES: [FontKey, string][] = [["display", "Bricolage Grotesque"], ["text", "Instrument Sans"], ["mono", "JetBrains Mono"]];
const DEFAULT_KIT: HubKit = { name: "", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"], useExtra: false, display: "display", body: "text", logo: { src: "", aspect: 1, name: "" } };

/** The team's page: name, tagline, the locked kit (from the draft to start) and its links. */
export function TeamEditor({ project: p, ownerKey, start, onClose, onSaved }: { project: ChainProject; ownerKey: string; start: HubKit | null; onClose: () => void; onSaved: (p: ChainProject) => void }) {
  const first = p.team?.kit ?? start ?? DEFAULT_KIT;
  const [name, setName] = useState(p.team?.name ?? p.name);
  const [tagline, setTagline] = useState(p.team?.tagline ?? "");
  const [colors, setColors] = useState<string[]>([...first.colors, ...DEFAULT_KIT.colors].slice(0, 4));
  const [useExtra, setUseExtra] = useState(first.useExtra);
  const [display, setDisplay] = useState<FontKey>(first.display);
  const [body, setBody] = useState<FontKey>(first.body);
  const [logo, setLogo] = useState(first.logo);
  const [links, setLinks] = useState<HubLink[]>(p.team?.links ?? [
    ...(p.links.website ? [{ label: "Website", url: p.links.website }] : []), ...(p.links.x ? [{ label: "X", url: `https://x.com/${p.links.x}` }] : []),
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(svg\+xml|png)$/.test(f.type)) { setError("The logo must be an SVG or PNG."); return; }
    const r = new FileReader();
    r.onload = () => {
      const src = String(r.result);
      if (src.length > MAX_LOGO) { setError(`The logo is too large (at most ${Math.round(MAX_LOGO / 1000)} kB as stored). Use an SVG or a smaller PNG.`); return; }
      const img = new Image();
      img.onload = () => { setLogo({ src, aspect: img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1, name: f.name.slice(0, 80) }); setError(null); };
      img.src = src;
    };
    r.readAsDataURL(f);
  };
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const kit: HubKit = { name, colors: colors.slice(0, useExtra ? 4 : 3), useExtra, display, body, logo };
      const j = await send({ action: "update", token: p.token, key: ownerKey, content: { name, tagline, kit, links: links.filter((l) => l.url.trim()) } });
      onSaved(j.project as ChainProject);
      onClose();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <section aria-label="Edit the page" className={box}>
      <Head title="Your page" onClose={onClose} sub="What you save here is the kit the page shows, locked: Lumeo's reader never changes it again." />
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-4">
          <label className="block space-y-1.5"><span className="text-sm font-medium">Name</span><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} /></label>
          <label className="block space-y-1.5"><span className="text-sm font-medium">Tagline</span><Input value={tagline} onChange={(e) => setTagline(e.target.value)} maxLength={120} /></label>
          <div className="space-y-1.5">
            <span className="text-sm font-medium">Logo</span>
            <div className="flex items-center gap-3">
              <div className="grid size-16 place-items-center rounded-2xl p-2 ring-1 ring-white/10" style={{ background: colors[0] }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {logo.src ? <img src={logo.src} alt="Logo" className="max-h-12 w-auto max-w-full object-contain" /> : null}
              </div>
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-card px-4 text-sm ring-1 ring-white/10 hover:ring-white/25 focus-within:ring-2 focus-within:ring-orange-300/60">
                <LuUpload className="size-4" />Upload SVG or PNG<input type="file" accept="image/svg+xml,image/png" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
              </label>
            </div>
          </div>
          <div className="space-y-2">
            <span className="text-sm font-medium">Links</span>
            {links.map((l, i) => (
              <div key={i} className="flex gap-2">
                <Input aria-label={`Link ${i + 1} label`} value={l.label} onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} className="w-28" maxLength={24} />
                <Input aria-label={`Link ${i + 1} address`} value={l.url} onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} placeholder="https://" />
                <button type="button" aria-label={`Remove link ${i + 1}`} onClick={() => setLinks(links.filter((_, j) => j !== i))} className="grid size-10 shrink-0 place-items-center rounded-md text-muted-foreground hover:text-foreground"><LuX className="size-4" /></button>
              </div>
            ))}
            {links.length < MAX_LINKS && <Button size="sm" variant="ghost" className="h-10 rounded-lg px-4" onClick={() => setLinks([...links, { label: "", url: "" }])}>Add a link</Button>}
          </div>
        </div>
        <div className="space-y-4">
          <div className="space-y-2">
            <span className="text-sm font-medium">Colors</span>
            {colors.map((c, i) => (i < 3 || useExtra) && (
              <label key={i} className="flex items-center gap-3">
                <input type="color" value={c} onChange={(e) => setColors(colors.map((x, j) => (j === i ? e.target.value.toUpperCase() : x)))} className="size-10 shrink-0 cursor-pointer rounded-lg bg-transparent" aria-label={`${ROLES[i]} color`} />
                <span className="w-24 text-sm text-muted-foreground">{ROLES[i]}</span>
                <Input value={c} onChange={(e) => setColors(colors.map((x, j) => (j === i ? e.target.value : x)))} className="font-mono" maxLength={7} aria-label={`${ROLES[i]} hex`} />
              </label>
            ))}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={useExtra} onChange={(e) => setUseExtra(e.target.checked)} className="size-4" />Use a fourth color</label>
          </div>
          {(["Headlines", "Text"] as const).map((label) => (
            <label key={label} className="block space-y-1.5"><span className="text-sm font-medium">{label}</span>
              <select value={label === "Headlines" ? display : body} onChange={(e) => (label === "Headlines" ? setDisplay : setBody)(e.target.value as FontKey)} className="h-10 w-full rounded-md bg-black/30 px-3 text-sm ring-1 ring-white/10">
                {FACES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
              </select>
            </label>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200 ring-1 ring-red-400/25">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button className="h-10 rounded-lg px-4" disabled={busy || !logo.src} onClick={() => void save()}>{busy ? <LuLoaderCircle className="animate-spin" /> : <LuCheck />}Save and lock the kit</Button>
        <Button variant="ghost" className="h-10 rounded-lg px-4" onClick={onClose}>Close</Button>
      </div>
    </section>
  );
}
