"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LuLayoutTemplate, LuSave } from "react-icons/lu";
import { nextSpot } from "@/lib/design/adapt";
import type { Doc, FrameNode } from "@/lib/design/model";
import { formatById } from "@/lib/formats";
import type { Kit } from "@/lib/kit";
import { AD_TEMPLATES } from "@/lib/ad-templates";
import { exampleSentence, frameToTemplate, templateLayout, templateToFrame, type MyTemplate } from "@/lib/my-templates";
import LayoutSvg from "../LayoutSvg";
import { addTemplate, loadTemplates, LOCAL_CHANGE } from "../account/local";
import { Section } from "./Panels";

/**
 * My templates in /design (update 37): save the selected frame as a template of this team (geometry and kit roles
 * only, never its pictures), and start a new frame from one, with the sentence typed below or the template's own words.
 */
export default function MyTemplatesPanel({ doc, kit, frameId, idea, onAdd }: { doc: Doc; kit: Kit; frameId: string | null; idea: string; onAdd: (r: { doc: Doc; id: string }) => void }) {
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

  return (
    <>
    <AdTemplates kit={kit} onUse={use} />
    <Section title="My templates">
      {list.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {list.map((t) => (
            <button key={t.id} type="button" onClick={() => use(t)} title={`${formatById(t.format)?.name}: a new frame with ${idea.trim().length >= 4 ? "the sentence below" : "its own words"}`}
              className="inline-flex items-center gap-1 rounded-full bg-orange-400/10 px-2.5 py-1 text-[11px] text-orange-100 ring-1 ring-orange-400/30 transition hover:bg-orange-400/20">
              <LuLayoutTemplate aria-hidden="true" className="size-3" />{t.name}
            </button>
          ))}
        </div>
      )}
      {frame?.format ? (
        <div className="flex gap-1.5">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-label="Template name" placeholder="Template name"
            className="h-8 min-w-0 flex-1 rounded-md bg-white/[0.05] px-2 text-xs ring-1 ring-white/10 outline-none focus:ring-orange-400/50" />
          <button type="button" onClick={save} className="flex h-8 items-center gap-1.5 rounded-md bg-orange-500/90 px-2.5 text-xs font-medium text-black hover:bg-orange-400"><LuSave aria-hidden="true" className="size-3.5" />Save as my template</button>
        </div>
      ) : <p className="text-[11px] text-muted-foreground">Select a frame in an X format to save it as a template.</p>}
      {note && <p role="status" className="text-[11px] text-orange-200">{note}</p>}
      <p className="text-[11px] text-muted-foreground"><Link href="/community" className="text-orange-300 hover:underline">Community designs</Link>: take a layout another team shared, or <Link href={saved ? `/community/share?template=${saved}` : "/community/share"} className="text-orange-300 hover:underline">share one of yours</Link> (the layout only, never your brand or words).</p>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        A template keeps where the headline, supporting line, figure, logo and photo go, in your kit. Name the texts “Headline slot”, “Supporting line slot” or “Figure slot” in Layers to choose which words go where. Pictures are not kept: they become a photo slot.
      </p>
    </Section>
    </>
  );
}

/** Lumeo's ad templates, drawn in this kit with their own words, so the choice is made by looking. */
function AdTemplates({ kit, onUse }: { kit: Kit; onUse: (t: MyTemplate) => void }) {
  const previews = useMemo(() => AD_TEMPLATES.map((t) => ({ t, l: templateLayout(t, kit, exampleSentence(t)) })), [kit]);
  const palette = kit.colors.map((c) => c.value);
  return (
    <Section title="Ad templates">
      <div className="grid grid-cols-2 gap-2">
        {previews.map(({ t, l }) => (
          <button key={t.id} type="button" onClick={() => onUse(t)} aria-label={`New frame from the ${t.name} ad template`}
            className="group space-y-1 rounded-lg p-1 text-left ring-1 ring-white/10 transition hover:bg-white/[0.04] hover:ring-orange-400/40 focus-visible:ring-orange-400/60 focus-visible:outline-none">
            <div className="overflow-hidden rounded-md">
              {l ? <LayoutSvg layout={l} logoSrc={kit.logo.src} bg={{ imageUrl: null, palette, seed: 1 }} label={`${t.name} preview`} /> : <div className="aspect-video bg-white/[0.04]" />}
            </div>
            <span className="block truncate px-0.5 text-[11px] text-muted-foreground group-hover:text-foreground">{t.name}</span>
          </button>
        ))}
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Drawn like a product site: a header, a medium-weight headline with a second tone, a button for the link, ribbons in your colors or your own product shot. The sentence below fills the slots; every part stays editable, and the six checks still apply.
      </p>
    </Section>
  );
}
