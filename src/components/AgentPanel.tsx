"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LuBot, LuCheck, LuCopy, LuExternalLink, LuEye, LuLoaderCircle, LuPause, LuSparkles, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AGENT_CHAIN, isAddress, isTxHash, mergeQueue, txUrl, writeSentence, type AgentWrite, type Draft, type TokenInfo } from "@/lib/agent";
import { sourceOf, withProofLink, type ChainSource } from "@/lib/proof";
import { cn } from "@/lib/utils";

/**
 * Lumeo Agent v0 in the studio. It watches one token on Robinhood Chain while this page is open (or reads one past
 * transaction), and every burn or mint becomes a draft in the queue below. It never posts and never exports: "Use
 * draft" puts the sentence in the studio, where a person checks it and downloads it like any other design.
 * The queue and the watch are kept in this browser only.
 */

const KEY = "lumeo.agent.v1";
const POLL_MS = 30_000;
type Saved = { token: string; watching: boolean; next: number | null; info: TokenInfo | null; drafts: Draft[] };
const EMPTY: Saved = { token: "", watching: false, next: null, info: null, drafts: [] };

function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Saved> | null;
    if (!s) return EMPTY;
    return { token: typeof s.token === "string" ? s.token : "", watching: s.watching === true, next: typeof s.next === "number" ? s.next : null, info: s.info ?? null, drafts: Array.isArray(s.drafts) ? s.drafts.slice(0, 50) : [] };
  } catch {
    return EMPTY;
  }
}

async function ask(body: unknown) {
  const r = await fetch("/api/agent/events", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? `agent answered ${r.status}`);
  return j as { drafts: Draft[]; token?: TokenInfo; head?: number; next?: number; caughtUp?: boolean };
}

type Writes = { busy: boolean; options: AgentWrite[]; link: string | null; error: string | null };

/** `watchOnly` leaves out the introduction and the field for one past transaction, where the page has its own. */
export default function AgentPanel({ onUse: use, format, ai, watchOnly }: { onUse: (text: string, source: ChainSource, draft: Draft) => void; format: { id: string; name: string }; ai: boolean; watchOnly?: boolean }) {
  /** Every sentence the agent hands to the studio carries its chain source, for the proof line and the receipt. */
  const onUse = (text: string, d: Draft) => use(text, sourceOf(d), d);
  const [writes, setWrites] = useState<Record<string, Writes>>({});
  const [s, setS] = useState<Saved>(EMPTY);
  const [tx, setTx] = useState("");
  const [busy, setBusy] = useState<"watch" | "tx" | null>(null);
  const [checked, setChecked] = useState<{ at: number; head: number } | null>(null);
  const timer = useRef<number | null>(null);
  const live = useRef(s);
  live.current = s;

  useEffect(() => {
    setS(load());
    // Another tab (Studio or Design) approved or found something: take its queue, so neither writes an older one back.
    const other = (e: StorageEvent) => { if (e.key === KEY) setS(load()); };
    window.addEventListener("storage", other);
    return () => window.removeEventListener("storage", other);
  }, []);
  useEffect(() => { if (s !== EMPTY) localStorage.setItem(KEY, JSON.stringify(s)); }, [s]);

  const addDrafts = useCallback((incoming: Draft[]) => {
    const before = new Set(live.current.drafts.map((d) => d.id));
    const fresh = incoming.filter((d) => !before.has(d.id));
    setS((x) => ({ ...x, drafts: mergeQueue(x.drafts, incoming) }));
    return fresh.length;
  }, []);

  const tick = useCallback(async () => {
    const cur = live.current;
    if (!cur.watching || !isAddress(cur.token)) return;
    try {
      const j = await ask({ token: cur.token, ...(cur.next !== null ? { fromBlock: cur.next } : {}) });
      const n = addDrafts(j.drafts);
      if (n) toast.success(`The agent drafted ${n} new post${n > 1 ? "s" : ""}`, { description: "Waiting for your approval below." });
      setS((x) => ({ ...x, next: j.next ?? x.next, info: j.token ?? x.info }));
      setChecked({ at: Date.now(), head: j.head ?? 0 });
      timer.current = window.setTimeout(() => void tick(), j.caughtUp ? POLL_MS : 1_500);
    } catch (e) {
      toast.error(`Agent: ${(e as Error).message}`);
      timer.current = window.setTimeout(() => void tick(), POLL_MS * 2);
    }
  }, [addDrafts]);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (s.watching) void tick();
    return () => { if (timer.current) clearTimeout(timer.current); };
    // Restart only when the watch is switched or the token changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.watching, s.token]);

  async function startWatch() {
    if (!isAddress(s.token)) return void toast.error("Paste a token contract address (0x and 40 hex characters).");
    setBusy("watch");
    try {
      const j = await ask({ token: s.token });
      setS((x) => ({ ...x, watching: true, info: j.token ?? null, next: j.next ?? null }));
      setChecked({ at: Date.now(), head: j.head ?? 0 });
      toast.success(`Watching ${j.token?.symbol || "the token"}`, { description: "New burns and mints become drafts here while this page is open." });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function readTx() {
    if (!isTxHash(tx.trim())) return void toast.error("Paste a transaction hash (0x and 64 hex characters).");
    setBusy("tx");
    try {
      const j = await ask({ tx: tx.trim(), ...(isAddress(s.token) ? { token: s.token } : {}) });
      const n = addDrafts(j.drafts);
      if (!j.drafts.length) toast("No burn or mint in that transaction.");
      else toast.success(n ? `${n} draft${n > 1 ? "s" : ""} added` : "Already in the queue");
      setTx("");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function write(d: Draft) {
    setWrites((w) => ({ ...w, [d.id]: { busy: true, options: [], link: null, error: null } }));
    try {
      const r = await fetch("/api/agent/write", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tx: d.tx, id: d.id, format: format.id }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? `the AI answered ${r.status}`);
      setWrites((w) => ({ ...w, [d.id]: { busy: false, options: j.options, link: j.link, error: null } }));
    } catch (e) {
      setWrites((w) => ({ ...w, [d.id]: { busy: false, options: [], link: null, error: (e as Error).message } }));
    }
  }

  async function copyPost(o: AgentWrite, tx: string) {
    try {
      await navigator.clipboard.writeText(withProofLink(o.post, tx));
      toast.success("Post text copied", { description: "It ends with the proof link. Nothing was posted: you post it yourself." });
    } catch {
      toast.error("Could not copy. Select the text and copy it by hand.");
    }
  }

  const setStatus = (id: string, status: Draft["status"]) => setS((x) => ({ ...x, drafts: x.drafts.map((d) => (d.id === id ? { ...d, status } : d)) }));
  const waiting = s.drafts.filter((d) => d.status === "waiting");
  const shown = s.drafts.filter((d) => d.status !== "dismissed");

  return (
    <div className="space-y-3">
      {watchOnly ? <p className="text-[13px] leading-snug text-muted-foreground">Every burn or mint becomes a draft here while this page is open. Nothing is posted: you approve a draft and it becomes a frame.</p> : <div className="flex items-start gap-2.5 rounded-2xl bg-violet-400/[0.06] p-3 ring-1 ring-violet-400/20">
        <LuBot className="mt-0.5 size-4 shrink-0 text-violet-300" />
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">Agent.</span> It reads {AGENT_CHAIN.name}: every burn or mint of your token becomes a draft here, with the figure copied from the chain.{ai ? " The AI can write each draft three ways; any option that changes the figure is dropped." : ""} <span className="text-foreground">It never posts.</span> You approve a draft, then export it like any design.
        </p>
      </div>}

      <div className="space-y-1.5">
        <label htmlFor="agent-token" className="text-[11px] text-muted-foreground">Token to watch</label>
        <div className="flex gap-1.5">
          <Input id="agent-token" value={s.token} spellCheck={false} disabled={s.watching} onChange={(e) => setS((x) => ({ ...x, token: e.target.value.trim(), next: null, info: null }))} placeholder="0x… token contract"
            className="h-9 border-0 bg-white/[0.05] font-mono text-[11px] ring-1 ring-white/10" />
          {s.watching ? (
            <Button variant="secondary" className="h-9 shrink-0 rounded-full bg-white/[0.06] px-3 text-xs ring-1 ring-white/10" onClick={() => setS((x) => ({ ...x, watching: false }))}><LuPause />Stop</Button>
          ) : (
            <Button className="h-9 shrink-0 rounded-full px-3 text-xs" onClick={() => void startWatch()} disabled={busy === "watch"}>{busy === "watch" ? <LuLoaderCircle className="animate-spin" /> : <LuEye />}Watch</Button>
          )}
        </div>
        {s.watching && (
          <p className="flex items-center gap-1.5 font-mono text-[10px] text-emerald-300">
            <span className="size-1.5 rounded-full bg-emerald-400 motion-safe:animate-pulse" />
            Watching {s.info?.symbol || "token"}{checked ? ` · block ${checked.head.toLocaleString("en-US")}` : ""} · while this page is open
          </p>
        )}
      </div>

      {!watchOnly && <div className="space-y-1.5">
        <label htmlFor="agent-tx" className="text-[11px] text-muted-foreground">Or read one past transaction</label>
        <div className="flex gap-1.5">
          <Input id="agent-tx" value={tx} spellCheck={false} onChange={(e) => setTx(e.target.value)} placeholder="0x… transaction hash" className="h-9 border-0 bg-white/[0.05] font-mono text-[11px] ring-1 ring-white/10" />
          <Button variant="secondary" className="h-9 shrink-0 rounded-full bg-white/[0.06] px-3 text-xs ring-1 ring-white/10" onClick={() => void readTx()} disabled={busy === "tx"}>{busy === "tx" ? <LuLoaderCircle className="animate-spin" /> : null}Read</Button>
        </div>
      </div>}

      <div className="space-y-2">
        <p className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Approval queue</span>
          <span className="font-mono">{waiting.length} waiting</span>
        </p>
        {!shown.length && <p className="rounded-2xl bg-white/[0.02] p-3 text-center text-[11px] text-muted-foreground ring-1 ring-white/10">No drafts yet.</p>}
        {shown.map((d) => (
          <div key={d.id} className={cn("space-y-1.5 rounded-2xl p-3 ring-1", d.status === "approved" ? "bg-emerald-400/[0.05] ring-emerald-400/20" : "bg-white/[0.03] ring-white/10")}>
            <div className="flex items-center justify-between gap-2">
              <span className={cn("rounded-full px-2 py-0.5 font-mono text-[9px] tracking-wider uppercase", d.kind === "burn" ? "bg-orange-400/10 text-orange-300" : "bg-sky-400/10 text-sky-300")}>{d.kind}</span>
              <a href={txUrl(d.tx)} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground hover:text-foreground">block {d.block.toLocaleString("en-US")}<LuExternalLink className="size-3" /></a>
            </div>
            <p className="text-[13px] leading-snug font-medium">{d.text}</p>
            <p className="font-mono text-[10px] break-all text-muted-foreground" title="The exact amount on-chain; the visual shows it cut to two decimals, never rounded up">exact: {d.exact} {d.token.symbol}</p>
            {d.status === "waiting" ? (
              <div className="flex gap-1.5 pt-0.5">
                <Button className="h-8 flex-1 rounded-full text-xs" onClick={() => { setStatus(d.id, "approved"); onUse(d.text, d); toast.success("Draft approved", { description: "Check it, then download." }); }}><LuCheck />Approve and use</Button>
                <Button variant="secondary" className="h-8 rounded-full bg-white/[0.06] px-3 text-xs ring-1 ring-white/10" onClick={() => setStatus(d.id, "dismissed")} aria-label="Dismiss this draft"><LuX /></Button>
              </div>
            ) : (
              <p className="flex items-center gap-1 text-[11px] text-emerald-300"><LuCheck className="size-3" />Approved · <button type="button" className="underline underline-offset-2" onClick={() => onUse(d.text, d)}>use again</button></p>
            )}
            {d.status === "waiting" && ai && <Options d={d} w={writes[d.id]} format={format.name} onWrite={() => void write(d)} onPick={(o) => { const t = writeSentence(o); setS((x) => ({ ...x, drafts: x.drafts.map((y) => (y.id === d.id ? { ...y, status: "approved", text: t } : y)) })); onUse(t, d); toast.success("Draft approved", { description: "Check it, then download." }); }} onCopy={(o) => void copyPost(o, d.tx)} />}
          </div>
        ))}
      </div>
    </div>
  );
}

function Options({ d, w, format, onWrite, onPick, onCopy }: { d: Draft; w: Writes | undefined; format: string; onWrite: () => void; onPick: (o: AgentWrite) => void; onCopy: (o: AgentWrite) => void }) {
  if (!w || (!w.busy && !w.options.length)) {
    return (
      <div className="space-y-1">
        <Button variant="secondary" className="h-8 w-full rounded-full bg-violet-400/10 text-xs text-violet-200 ring-1 ring-violet-400/25 hover:bg-violet-400/15" onClick={onWrite} aria-label={`Write the ${d.kind} draft three ways with AI`}>
          <LuSparkles />Write it 3 ways for {format}
        </Button>
        {w?.error && <p className="text-[10px] text-amber-300">{w.error}</p>}
      </div>
    );
  }
  if (w.busy) return <p className="flex items-center gap-1.5 text-[11px] text-violet-200"><LuLoaderCircle className="size-3 animate-spin" />Writing three options, figure locked to {d.figure}…</p>;
  return (
    <div className="space-y-1.5">
      <p className="text-[10px] text-muted-foreground">AI options · each kept only because it carries {d.figure} exactly</p>
      {w.options.map((o, i) => (
        <div key={i} className="space-y-1.5 rounded-xl bg-violet-400/[0.05] p-2.5 ring-1 ring-violet-400/15">
          <span className="font-mono text-[9px] tracking-wider text-violet-300 uppercase">{o.angle}</span>
          <p className="text-[12px] leading-snug font-medium">{writeSentence(o)}</p>
          <p className="rounded-lg bg-black/25 p-2 text-[11px] leading-snug whitespace-pre-line text-muted-foreground"><span className="mb-0.5 block font-mono text-[9px] tracking-wider uppercase">Post text</span>{o.post}</p>
          <div className="flex gap-1.5">
            <Button className="h-7 flex-1 rounded-full text-[11px]" onClick={() => onPick(o)}><LuCheck />Approve and use</Button>
            <Button variant="secondary" className="h-7 rounded-full bg-white/[0.06] px-2.5 text-[11px] ring-1 ring-white/10" onClick={() => onCopy(o)}><LuCopy />Copy post</Button>
          </div>
        </div>
      ))}
    </div>
  );
}
