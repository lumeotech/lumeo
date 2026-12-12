"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";
import { LuSave } from "react-icons/lu";
import { nextSpot } from "@/lib/design/adapt";
import type { Doc, FrameNode } from "@/lib/design/model";
import type { Kit } from "@/lib/kit";
import { AD_TEMPLATES } from "@/lib/ad-templates";
import { exampleSentence, frameToTemplate, templateLayout, templateToFrame, type MyTemplate } from "@/lib/my-templates";
import { addTemplate, loadTemplates, LOCAL_CHANGE } from "../account/local";
import { Pick, Picks } from "./Pick";

/**
 * My templates in /design (update 37): save the selected frame as a template of this team (geometry and kit roles
 * only, never its pictures), and start a new frame from one, with the sentence typed in Write or the template's own words.
 */
export default function MyTemplatesPanel({ doc, kit, frameId, idea, onAdd, head, posts }: { doc: Doc; kit: Kit; frameId: string | null; idea: string; onAdd: (r: { doc: Doc; id: string }) => void; head: ReactNode; posts: ReactNode }) {
  const [list, setList] = useState<MyTemplate[]>([]);
  const [name, setName] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const frame = frameId ? (doc.nodes[frameId] as FrameNode | undefined) : undefined;
  useEffect(() => {
    const read = () => setList(loadTemplates());
    read();
    window.addEventListener(LOCAL_CHANGE, read);
    window.addEventListener("storage", read);
    return () => { window.removeEventListener(LOCAL_CHANGE, read); window.removeEventListener("storage", read); };
  }, []);
  useEffect(() => { setName(frame?.name.replace(/^Remade · /, "").slice(0, 40) ?? ""); setNote(null); }, [frameId, frame?.name]);

  function save() {
    if (!frameId) return;
    const t = frameToTemplate(doc, kit, frameId, name);
    if (!t) { setNote("Only a frame in an X format can be a template."); return; }
    // Saving again under the same name replaces that template.
    const same = list.find((x) => x.name.toLowerCase() === t.name.toLowerCase());
    const kept = same ? { ...t, id: same.id } : t;
    if (!addTemplate(kept)) { setNote("This browser's storage is full: the template was not saved."); return; }
    setSaved(kept.id);
    setNote(`Saved as “${t.name}”. It is in Studio and here under My templates.`);
  }
  function use(t: MyTemplate) {
    const r = templateToFrame(doc, kit, t, idea.trim().length >= 4 ? idea : exampleSentence(t), nextSpot(doc), t.name);
    if (!r) { setNote("That sentence does not fit this template."); return; }
    onAdd(r);
  }

  const words = useDeferredValue(idea.trim().length >= 4 ? idea : "");
  const drawn = (ts: MyTemplate[]) => ts.map((t) => ({ t, l: (words && templateLayout(t, kit, words)) || templateLayout(t, kit, exampleSentence(t)) }));
  const ads = useMemo(() => drawn(AD_TEMPLATES), [kit, words]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = useMemo(() => drawn(list), [kit, words, list]); // eslint-disable-line react-hooks/exhaustive-deps
  const title = "text-[13px] font-semibold";
  return (
    <div className="grid grid-cols-1 gap-5 px-4 pt-1 pb-5">
      <section className="grid grid-cols-1 gap-3">
        <h3 className={title}>Yours</h3>
        {mine.length > 0 && <Picks>{mine.map(({ t, l }) => <Pick key={t.id} l={l} kit={kit} name={t.name} label={`Add a frame from your template ${t.name}`} onPick={() => use(t)} />)}</Picks>}
        {frame?.format ? (
          <div className="flex gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-label="Template name" placeholder="Template name"
              className="h-9 min-w-0 flex-1 rounded-lg bg-white/[0.06] px-3 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-orange-400/70 max-md:h-11" />
            <button type="button" onClick={save} title="Save the selected frame as a template" className="flex h-9 shrink-0 items-center gap-2 rounded-lg bg-white/[0.07] px-3 text-[13px] font-medium hover:bg-white/[0.12] max-md:h-11"><LuSave aria-hidden="true" className="size-4" />Save this frame</button>
          </div>
        ) : <p className={hint}>Select a frame in an X format to save it as a template.</p>}
        {note && <p role="status" className="text-[13px] text-orange-200">{note}</p>}
        <details className={hint}><summary className="cursor-pointer hover:text-foreground">What a template keeps</summary><p className="mt-1.5">Where the headline, supporting line, figure, logo and photo go, in your kit. Name a text “Headline slot”, “Supporting line slot” or “Figure slot” in Layers to choose which words go where. Your words and pictures are not kept.</p></details>
      </section>
      <section className="grid grid-cols-1 gap-3"><h3 className={title}>Posts</h3>{head}{posts}</section>
      <section className="grid grid-cols-1 gap-3"><h3 className={title}>Ads</h3>
        <Picks>{ads.map(({ t, l }) => <Pick key={t.id} l={l} kit={kit} name={t.name} label={`Add a frame from the ${t.name} ad template`} onPick={() => use(t)} />)}</Picks>
        <p className={hint}>These and your own templates say the sentence in Write, when there is one.</p>
      </section>
      <p className={hint}><Link href="/community" className="text-orange-300 underline underline-offset-2">Community designs</Link>: take a layout another team shared, or <Link href={saved ? `/community/share?template=${saved}` : "/community/share"} className="text-orange-300 underline underline-offset-2">share one of yours</Link>. Only the layout is shared, never your brand or words.</p>
    </div>
  );
}

const hint = "text-[13px] leading-snug text-muted-foreground";
