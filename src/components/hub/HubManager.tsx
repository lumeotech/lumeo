"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LuCheck, LuCopy, LuDownload, LuExternalLink, LuKeyRound, LuPlus, LuShieldCheck, LuTrash2 } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { STUDIO_STORE_KEY } from "@/lib/design/kits";
import { FORMATS, type FormatId } from "@/lib/formats";
import { isAddress } from "@/lib/agent";
import { cleanDomain, hashKey, MAX_REPOS, hubPath, MAX_LINKS, MAX_LOGO, MAX_POSTS, metaTag, newOwnerKey, OWNER_KEY, ownerRecord, slugFromDomain, slugProblem, txtName, type Hub, type HubContent, type HubKit, type HubLink } from "@/lib/hub";
import { SAMPLE_KIT } from "@/lib/kit";
import { readStore, type StoredKit } from "@/lib/studio-store";
import { cn } from "@/lib/utils";
import { RemixQueue } from "./Remix";

const KEYS = "lumeo.hub.keys";
const TEXT_FORMATS = FORMATS.filter((f) => f.text);
type PostRow = { tx: string; text: string; format: FormatId };

const savedKeys = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(KEYS) ?? "{}"); } catch { return {}; } };
const saveKey = (slug: string, key: string) => { try { localStorage.setItem(KEYS, JSON.stringify({ ...savedKeys(), [slug]: key })); } catch { /* the key file is the backup */ } };

function ownKits(): StoredKit[] {
  let raw: string | null = null;
  try { raw = localStorage.getItem(STUDIO_STORE_KEY); } catch { /* storage blocked */ }
  const sample: StoredKit = { id: "kit_sample", name: "Lumeo sample", colors: [...SAMPLE_KIT.colors.map((c) => c.value), "#7B3FE4"], useExtra: false, logo: { ...SAMPLE_KIT.logo, name: "lumeo-icon.svg" }, display: "display", body: "text" };
  return readStore(raw, null, { kit: sample, doc: { text: "", formatId: "post-16x9", style: "glow" } }).kits;
}

/** A logo as a data URL Hubs accept: SVGs as they are, PNGs scaled down to 1024 px when they are too large. */
async function hubLogo(k: StoredKit): Promise<HubKit["logo"]> {
  let src = k.logo.src;
  if (src.startsWith("/")) {
    const b = await (await fetch(src)).blob();
    src = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(b); });
  }
  if (src.length > MAX_LOGO && src.startsWith("data:image/png")) {
    const img = new Image(); img.src = src; await img.decode();
    const s = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    src = c.toDataURL("image/png");
  }
  return { src, aspect: k.logo.aspect, name: k.logo.name };
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="block space-y-1.5"><span className="text-sm font-medium">{label}</span>{children}{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}</label>;
}

function CopyLine({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-xl bg-black/40 px-3 py-2 ring-1 ring-white/10">
      <code className="min-w-0 flex-1 font-mono text-[11px] break-all text-foreground/90">{value}</code>
      <button type="button" aria-label={label} onClick={() => void navigator.clipboard.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })} className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-white/[0.08] hover:text-foreground">
        {done ? <LuCheck className="size-3.5 text-emerald-400" /> : <LuCopy className="size-3.5" />}
      </button>
    </div>
  );
}

const card = "space-y-4 rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-6 ring-1 ring-white/10";

/** /hub: make a Hub for your project, or open yours with its owner key and edit it. */
export default function HubManager() {
  const [kits, setKits] = useState<StoredKit[]>([]);
  const [kitId, setKitId] = useState("");
  const [loadedKit, setLoadedKit] = useState<HubKit | null>(null);
  const [domain, setDomain] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [links, setLinks] = useState<HubLink[]>([{ label: "Website", url: "" }]);
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [remix, setRemix] = useState(false);
  const [repos, setRepos] = useState("");
  const [deployer, setDeployer] = useState("");
  const [hey, setHey] = useState("");
  const [autopilot, setAutopilot] = useState(true);
  const [key, setKey] = useState("");
  const [keyHash, setKeyHash] = useState("");
  const [live, setLive] = useState<Hub | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [openSlug, setOpenSlug] = useState("");
  const [openKey, setOpenKey] = useState("");

  useEffect(() => { const k = ownKits(); setKits(k); setKitId(k[0]?.id ?? ""); }, []);
  useEffect(() => { if (key) void hashKey(key).then(setKeyHash); else setKeyHash(""); }, [key]);
  const clean = useMemo(() => cleanDomain(domain), [domain]);
  useEffect(() => { if (!slugTouched && clean) setSlug(slugFromDomain(clean)); }, [clean, slugTouched]);
  const slugErr = slug ? slugProblem(slug) : null;

  function makeKey() {
    if (!slug || slugErr) return setMsg({ ok: false, text: "Pick the Hub's name first." });
    const k = newOwnerKey();
    setKey(k);
    saveKey(slug, k);
  }
  function keyFile() {
    const blob = new Blob([`Lumeo Hub owner key\nHub: ${slug}\nDomain: ${clean ?? ""}\nKey: ${key}\n\nKeep this file private. Anyone with this key can edit the Hub. Lost it? Publish a new record on the domain and verify again.\n`], { type: "text/plain" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `lumeo-hub-${slug}-owner-key.txt`; a.click();
  }

  async function content(): Promise<HubContent | string> {
    let kit = loadedKit;
    const chosen = kits.find((k) => k.id === kitId);
    if (chosen && (!kit || kitId !== "__loaded")) kit = { name: chosen.name, colors: chosen.colors, useExtra: chosen.useExtra, display: chosen.display, body: chosen.body, logo: await hubLogo(chosen) };
    if (!kit) return "Pick a kit.";
    return { name, tagline, kit, links: links.filter((l) => l.url.trim()), posts: posts.filter((p) => p.tx.trim()).map((p) => ({ ...p, tx: p.tx.trim(), figure: "" })), remix,
      record: { repos: repos.split(/[\s,]+/).filter(Boolean), deployer: deployer.trim() || null, hey: hey.trim() || null, autopilot } };
  }

  async function send(action: "publish" | "update" | "remove") {
    setBusy(true); setMsg(null);
    try {
      const c = action === "remove" ? null : await content();
      if (typeof c === "string") return setMsg({ ok: false, text: c });
      const r = await fetch("/api/hub", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, slug, domain: clean ?? domain, key, content: c }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setMsg({ ok: false, text: j.error ?? `Failed (${r.status}).` });
      if (action === "remove") { setLive(null); return setMsg({ ok: true, text: "The Hub is down. Its name is free again." }); }
      setLive(j.hub as Hub);
      saveKey(slug, key);
      setMsg({ ok: true, text: action === "publish" ? `Published${j.via ? `: the owner record was found ${j.via === "dns" ? "in DNS" : "on the homepage"}` : ""}.` : "Saved." });
    } catch { setMsg({ ok: false, text: "Could not reach Lumeo. Check your connection." }); } finally { setBusy(false); }
  }

  async function openHub() {
    setBusy(true); setMsg(null);
    try {
      const s = openSlug.trim().toLowerCase();
      const k = (openKey.trim() || savedKeys()[s] || "").match(/lh_[A-Za-z0-9_-]{43}/)?.[0] ?? "";
      if (!OWNER_KEY.test(k)) return setMsg({ ok: false, text: "Paste the owner key (or its file's text). This browser has none saved for that Hub." });
      const r = await fetch(`/api/hub/${s}`, { cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setMsg({ ok: false, text: j.error ?? "No Hub with that name." });
      const h = j.hub as Hub;
      setLive(h); setSlug(h.slug); setSlugTouched(true); setDomain(h.domain); setName(h.name); setTagline(h.tagline);
      setLinks(h.links.length ? h.links : [{ label: "Website", url: "" }]); setPosts(h.posts.map(({ tx, text, format }) => ({ tx, text, format }))); setRemix(h.remix === true);
      setRepos(h.record.repos.join("\n")); setDeployer(h.record.deployer ?? ""); setHey(h.record.hey ?? ""); setAutopilot(h.record.autopilot);
      setLoadedKit(h.kit); setKitId("__loaded"); setKey(k);
      setMsg({ ok: true, text: "Opened. Edit below and save; the key is checked when you save." });
    } finally { setBusy(false); }
  }

  const ready = !!(clean && slug && !slugErr && name.trim() && key && keyHash);
  const dep = isAddress(deployer.trim()) ? deployer.trim().toLowerCase() : null;
  const record = keyHash ? ownerRecord(slug, keyHash, dep) : "";
  // A deployer is vouched for by the domain only: adding or changing it means verifying the domain again.
  const reverify = !!live && !!dep && dep !== live.record.deployer;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-6">
        <section className={card} aria-labelledby="h-project">
          <h2 id="h-project" className="font-heading text-xl font-extrabold tracking-tight">1 · Your project</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Domain" hint={domain && !clean ? "Your project's own domain, like orbit.xyz" : "You prove the Hub is yours on this domain."}><Input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="orbit.xyz" aria-label="Domain" disabled={!!live} /></Field>
            <Field label="Hub address" hint={slugErr ?? `lumeo.technology${hubPath(slug || "name")}`}><Input value={slug} onChange={(e) => { setSlug(e.target.value.toLowerCase()); setSlugTouched(true); }} placeholder="orbit" aria-label="Hub address" disabled={!!live} /></Field>
            <Field label="Project name"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Orbit" aria-label="Project name" /></Field>
            <Field label="One line about it" hint="Optional"><Input value={tagline} onChange={(e) => setTagline(e.target.value)} maxLength={120} placeholder="Trade in one tap on Robinhood Chain" aria-label="Tagline" /></Field>
          </div>
        </section>

        <section className={card} aria-labelledby="h-kit">
          <h2 id="h-kit" className="font-heading text-xl font-extrabold tracking-tight">2 · Brand kit</h2>
          <p className="text-sm text-muted-foreground">From your kits in this browser. Set the logo, colors and type in <Link href="/studio" className="underline underline-offset-2">Studio</Link> first.</p>
          <select value={kitId} onChange={(e) => setKitId(e.target.value)} aria-label="Kit" className="h-10 w-full rounded-xl bg-white/[0.05] px-3 text-sm ring-1 ring-white/10">
            {loadedKit && <option value="__loaded">The Hub&apos;s current kit ({loadedKit.name})</option>}
            {kits.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
          </select>
        </section>

        <section className={card} aria-labelledby="h-links">
          <h2 id="h-links" className="font-heading text-xl font-extrabold tracking-tight">3 · Official links</h2>
          {links.map((l, i) => (
            <div key={i} className="flex gap-2">
              <Input value={l.label} onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} maxLength={24} className="w-32" aria-label={`Link ${i + 1} label`} placeholder="X" />
              <Input value={l.url} onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} aria-label={`Link ${i + 1} address`} placeholder="https://x.com/orbit" />
              <Button variant="ghost" size="icon" aria-label={`Remove link ${i + 1}`} onClick={() => setLinks(links.filter((_, j) => j !== i))}><LuTrash2 /></Button>
            </div>
          ))}
          {links.length < MAX_LINKS && <Button variant="secondary" size="sm" className="rounded-full" onClick={() => setLinks([...links, { label: "", url: "" }])}><LuPlus />Add a link</Button>}
        </section>

        <section className={card} aria-labelledby="h-posts">
          <h2 id="h-posts" className="font-heading text-xl font-extrabold tracking-tight">4 · Checked posts</h2>
          <p className="text-sm text-muted-foreground">A Robinhood Chain transaction and the words of the visual. Lumeo shows a post only when its one figure is the transaction&apos;s exact figure, as Lumeo prints it (cut to two decimals, never rounded up). Add up to four at a time.</p>
          {posts.map((p, i) => (
            <div key={i} className="space-y-2 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/[0.06]">
              <Input value={p.tx} onChange={(e) => setPosts(posts.map((x, j) => (j === i ? { ...x, tx: e.target.value } : x)))} aria-label={`Post ${i + 1} transaction`} placeholder="0x… transaction hash" className="font-mono text-xs" />
              <div className="flex gap-2">
                <Input value={p.text} onChange={(e) => setPosts(posts.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} maxLength={160} aria-label={`Post ${i + 1} words`} placeholder="1,250,000 ORBIT moved to the treasury: on Robinhood Chain" />
                <select value={p.format} onChange={(e) => setPosts(posts.map((x, j) => (j === i ? { ...x, format: e.target.value as FormatId } : x)))} aria-label={`Post ${i + 1} format`} className="h-9 rounded-xl bg-white/[0.05] px-2 text-xs ring-1 ring-white/10">
                  {TEXT_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
                <Button variant="ghost" size="icon" aria-label={`Remove post ${i + 1}`} onClick={() => setPosts(posts.filter((_, j) => j !== i))}><LuTrash2 /></Button>
              </div>
            </div>
          ))}
          {posts.length < MAX_POSTS && <Button variant="secondary" size="sm" className="rounded-full" onClick={() => setPosts([...posts, { tx: "", text: "", format: "post-16x9" }])}><LuPlus />Add a post</Button>}
        </section>
        <section className={card} aria-labelledby="h-remix">
          <h2 id="h-remix" className="font-heading text-xl font-extrabold tracking-tight">5 · Community remix</h2>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" checked={remix} onChange={(e) => setRemix(e.target.checked)} className="mt-0.5 size-4 accent-orange-500" />
            <span>Let your community make posts and memes with this kit on the Hub. Every one passes the six checks in your kit, carries no links or addresses, and shows only after you approve it, with credit to who made it.</span>
          </label>
          {live && key && live.remix && <RemixQueue hub={live} ownerKey={key} />}
          {live && live.remix !== remix && <p className="text-xs text-amber-300">Save changes to {remix ? "open" : "close"} the Hub to community posts.</p>}
        </section>
        <section className={card} aria-labelledby="h-record">
          <h2 id="h-record" className="font-heading text-xl font-extrabold tracking-tight">6 · Build record and Autopilot</h2>
          <p className="text-sm text-muted-foreground">Your Hub shows what you ship, read from public sources: releases and commits of your GitHub repos, and contracts your deployer creates on Robinhood Chain. Each entry links to its source.</p>
          <Field label={`GitHub repos (up to ${MAX_REPOS})`} hint="owner/name or a github.com link, one per line. Public repos only.">
            <textarea value={repos} onChange={(e) => setRepos(e.target.value)} rows={2} placeholder="orbit-labs/app" aria-label="GitHub repos" className="w-full rounded-xl bg-white/[0.05] px-3 py-2 font-mono text-xs ring-1 ring-white/10" />
          </Field>
          <Field label="Deployer address" hint={deployer && !dep ? "A 0x address of 42 characters." : "Optional. Your domain's owner record names it too, so nobody can tie another address to your Hub."}>
            <Input value={deployer} onChange={(e) => setDeployer(e.target.value)} placeholder="0x…" aria-label="Deployer address" className="font-mono text-xs" />
          </Field>
          <Field label="HEY Research page" hint="Optional: a link to your project's page on heyresearch.xyz. Lumeo only links to it.">
            <Input value={hey} onChange={(e) => setHey(e.target.value)} placeholder="https://heyresearch.xyz/…" aria-label="HEY Research page" />
          </Field>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" checked={autopilot} onChange={(e) => setAutopilot(e.target.checked)} className="mt-0.5 size-4 accent-orange-500" />
            <span>Autopilot: when a new release or contract lands, make a draft post in this kit with its caption, in the Hub&apos;s Drafts tab. You edit, export and post it yourself; Lumeo never posts for you.</span>
          </label>
          {reverify && <p className="text-xs text-amber-300">A new deployer is added by verifying the domain again: update the owner record (step 7) and use Verify and publish.</p>}
        </section>
      </div>

      <aside className="space-y-6">
        {(!live || reverify) && (
          <section className={card} aria-labelledby="h-own">
            <h2 id="h-own" className="font-heading text-xl font-extrabold tracking-tight">7 · Prove it is yours</h2>
            {!key ? (
              <>
                <p className="text-sm text-muted-foreground">Make an owner key in this browser. Your domain then publishes its fingerprint, so nobody else can publish or edit a Hub for {clean ?? "your domain"}.</p>
                <Button className="w-full rounded-full" onClick={makeKey} disabled={!clean || !slug || !!slugErr}><LuKeyRound />Make the owner key</Button>
              </>
            ) : (
              <>
                <p className="text-sm">Add <b>one</b> of these, then verify:</p>
                <p className="text-xs text-muted-foreground">A DNS TXT record named</p>
                <CopyLine value={txtName(clean ?? "")} label="Copy the record name" />
                <p className="text-xs text-muted-foreground">with the value</p>
                <CopyLine value={record} label="Copy the record value" />
                <p className="text-xs text-muted-foreground">or this tag in the &lt;head&gt; of https://{clean}/</p>
                <CopyLine value={metaTag(slug, keyHash, dep)} label="Copy the meta tag" />
                <Button variant="secondary" size="sm" className="w-full rounded-full" onClick={keyFile}><LuDownload />Save the owner key file</Button>
                <p className="text-xs text-amber-300">Keep the key file private: it is the only way to edit the Hub without verifying the domain again.</p>
              </>
            )}
            <Button className="w-full rounded-full" disabled={!ready || busy} onClick={() => void send("publish")}><LuShieldCheck />{busy ? "Checking…" : "Verify and publish"}</Button>
          </section>
        )}
        {live && (
          <section className={card} aria-labelledby="h-live">
            <h2 id="h-live" className="font-heading text-xl font-extrabold tracking-tight">Your Hub is live</h2>
            <Button className="w-full rounded-full" asChild><Link href={hubPath(live.slug)}>Open {hubPath(live.slug)}<LuExternalLink /></Link></Button>
            <Button variant="secondary" className="w-full rounded-full" disabled={busy || !key} onClick={() => void send("update")}>{busy ? "Saving…" : "Save changes"}</Button>
            <Button variant="ghost" className="w-full rounded-full text-red-300 hover:text-red-200" disabled={busy || !key} onClick={() => { if (confirm(`Take down ${hubPath(live.slug)}? Its name becomes free again.`)) void send("remove"); }}><LuTrash2 />Take it down</Button>
          </section>
        )}
        {msg && <p role="status" className={cn("rounded-2xl p-4 text-sm ring-1", msg.ok ? "bg-emerald-500/10 text-emerald-200 ring-emerald-400/20" : "bg-red-500/10 text-red-200 ring-red-400/20")}>{msg.text}</p>}
        {!live && (
          <section className={card} aria-labelledby="h-open">
            <h2 id="h-open" className="font-heading text-lg font-extrabold tracking-tight">Already have a Hub?</h2>
            <Input value={openSlug} onChange={(e) => setOpenSlug(e.target.value)} placeholder="Hub address, like orbit" aria-label="Your Hub address" />
            <Input value={openKey} onChange={(e) => setOpenKey(e.target.value)} placeholder="Owner key (lh_…), if not saved here" aria-label="Owner key" type="password" />
            <Button variant="secondary" className="w-full rounded-full" disabled={busy || !openSlug.trim()} onClick={() => void openHub()}><LuKeyRound />Open to edit</Button>
          </section>
        )}
      </aside>
    </div>
  );
}
