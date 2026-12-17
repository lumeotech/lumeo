"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Player } from "@remotion/player";
import { LuCheck, LuImagePlus, LuVideo, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { BV_FORMATS, BV_KEY_FRAMES, BV_LABEL, BV_TEMPLATES, planBrandVideo, sampleFor, type BvFormatId, type BvTemplate, type Partner } from "@/lib/brand-video";
import type { Kit } from "@/lib/kit";
import { MAX_TEXT } from "@/lib/parse";
import type { StoredKit } from "@/lib/studio-store";
import { cn } from "@/lib/utils";
import { slug } from "../export";
import { BrandVideo } from "./BrandVideo";
import { EXPORT_ON, exportVideo } from "./export-video";
import GpuAssist from "./GpuAssist";
import SeriesStudio from "./SeriesStudio";
import { ActionBar, Preview, SIDE, SIDE_BODY, SIDE_FOOT, SPLIT, STAGE, STAGE_BAR, STAGE_CHECKS } from "../studio/Shell";

const NOTE: Record<BvTemplate, string> = {
  announcement: "Your mark, then the headline huge on two lines, the second in your accent.",
  stat: "The first clear number in the sentence, revealed big, exactly as you wrote it.",
  update: "A title before the colon, then each item after it with a tick.",
  collab: "Your mark × your partner's, then the news.",
};

/** Reads an uploaded partner logo as a data URL with its proportions; it is drawn as is, never redrawn. */
function readLogo(file: File): Promise<{ src: string; aspect: number }> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(new Error("Could not read that file."));
    r.onload = () => {
      const src = String(r.result);
      const img = new Image();
      img.onload = () => resolve({ src, aspect: img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1 });
      img.onerror = () => reject(new Error("That file is not an image this browser can show."));
      img.src = src;
    };
    r.readAsDataURL(file);
  });
}

/**
 * Studio's Brand video mode (update 49): pick a template, write one sentence, and the video plays here in your kit
 * with Remotion's Player, so every edit is free. The checks ran on the key frames before it plays. Export renders the
 * same composition to MP4 in this browser (Remotion's web renderer, WebCodecs): nothing is uploaded.
 */
/** Series first (update 49b): set a format up once, then each video only fills slots. Quick video is the one-off. */
export default function BrandVideoStudio({ access = "", ...props }: { kit: Kit; stored: StoredKit; access?: string }) {
  const [mode, setMode] = useState<"series" | "quick">("series");
  const modes = (
    <div className="grid grid-cols-2 gap-1 rounded-full bg-white/[0.04] p-1 ring-1 ring-white/10" role="radiogroup" aria-label="Brand video mode">
      {([["series", "Series"], ["quick", "Quick video"]] as const).map(([id, label]) => (
        <button key={id} type="button" role="radio" aria-checked={mode === id} onClick={() => setMode(id)}
          className={cn("min-h-8 rounded-full text-xs transition", mode === id ? "bg-white text-black" : "text-muted-foreground hover:text-foreground")}>{label}</button>
      ))}
    </div>
  );
  return mode === "series" ? <SeriesStudio {...props} modes={modes} /> : <QuickVideo {...props} access={access} modes={modes} />;
}

function QuickVideo({ kit, stored, access, modes }: { kit: Kit; stored: StoredKit; access: string; modes: ReactNode }) {
  const [template, setTemplate] = useState<BvTemplate>("announcement");
  const [sentence, setSentence] = useState(() => sampleFor("announcement", kit.name));
  const [touched, setTouched] = useState(false);
  const [format, setFormat] = useState<BvFormatId>("16x9");
  const [partner, setPartner] = useState<Partner>({ name: "", logo: null });
  const [rec, setRec] = useState<number | null>(null);
  // What GPU nodes made for this video: a scene under it and a voice-over (same-origin addresses).
  const [picture, setPicture] = useState<string | null>(null);
  const [voice, setVoice] = useState<string | null>(null);

  const plan = useMemo(() => planBrandVideo(kit, { template, sentence, format, partner: template === "collab" ? partner : null }), [kit, template, sentence, format, partner]);

  function pick(t: BvTemplate) {
    setTemplate(t);
    if (!touched) setSentence(sampleFor(t, kit.name));
  }

  async function onPartnerLogo(file: File | undefined) {
    if (!file) return;
    if (file.size > 2_000_000) { toast.error("That logo is over 2 MB. Use a smaller SVG or PNG."); return; }
    try { setPartner((p) => ({ ...p, logo: null })); const logo = await readLogo(file); setPartner((p) => ({ ...p, logo })); } catch (e) { toast.error((e as Error).message); }
  }

  async function exportMp4() {
    setRec(0);
    try {
      await exportVideo("brand-video", BrandVideo, { plan, picture, voice }, plan, `${slug(stored.name)}-${template}-${format}.mp4`, setRec);
      toast.success("Downloaded", { description: `${plan.width} × ${plan.height} MP4, ${plan.frames / plan.fps} s, made in this browser` });
    } catch (e) {
      toast.error("The video could not be made in this browser", { description: (e as Error).message });
    } finally { setRec(null); }
  }

  return (
    <div className={SPLIT}>
      <section aria-label="Video" className={STAGE}>
        <div className={STAGE_BAR}>
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Video format">
            {BV_FORMATS.map((f) => (
              <button key={f.id} type="button" role="radio" aria-checked={format === f.id} onClick={() => setFormat(f.id)}
                className={cn("min-h-8 rounded-full px-3 py-1 text-xs ring-1 transition", format === f.id ? "bg-orange-400/15 text-orange-200 ring-orange-400/40" : "text-muted-foreground ring-white/10 hover:bg-white/[0.06] hover:text-foreground")}>
                {f.label}
              </button>
            ))}
          </div>
          <span className="ml-auto font-mono text-[10px] text-muted-foreground">{plan.width} × {plan.height} · {plan.frames / plan.fps} s</span>
        </div>
        {plan.error ? (
          <Preview ratio={1} empty><span className="max-w-sm">{plan.error}</span></Preview>
        ) : (
          <Preview ratio={plan.width / plan.height}>
            <div className="overflow-hidden rounded-lg ring-1 ring-white/10">
              <Player component={BrandVideo} inputProps={{ plan, picture, voice }} durationInFrames={plan.frames} fps={plan.fps} compositionWidth={plan.width} compositionHeight={plan.height}
                controls loop clickToPlay style={{ width: "100%", aspectRatio: `${plan.width} / ${plan.height}` }} />
            </div>
          </Preview>
        )}
        <div id="checks" className={STAGE_CHECKS}>
          <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Checked on frames {BV_KEY_FRAMES.map((k) => k.frame).join(", ")}, where each scene is at rest</p>
          {plan.checks.map((c) => (
            <p key={c.name} className="flex items-start gap-1.5 text-[11px]">
              {c.pass ? <LuCheck className="mt-0.5 size-3 shrink-0 text-emerald-400" aria-label="passes" /> : <LuX className="mt-0.5 size-3 shrink-0 text-red-400" aria-label="fails" />}
              <span><span className="font-medium">{c.name}</span> <span className="text-muted-foreground">{c.detail}</span></span>
            </p>
          ))}
        </div>
      </section>

      <aside aria-label="Brand video" className={SIDE}>
        <div className={SIDE_BODY}>
        {modes}
        <div className="space-y-2">
          <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase" id="bv-template">Template</p>
          <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-labelledby="bv-template">
            {BV_TEMPLATES.map((t) => (
              <button key={t} type="button" role="radio" aria-checked={template === t} onClick={() => pick(t)}
                className={cn("min-h-9 rounded-lg px-2 py-1.5 text-xs ring-1 transition", template === t ? "bg-white text-black ring-white" : "text-muted-foreground ring-white/10 hover:bg-white/[0.06] hover:text-foreground")}>
                {BV_LABEL[t]}
              </button>
            ))}
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">{NOTE[template]}</p>
        </div>

        <label className="block space-y-1 text-[10px] text-muted-foreground">
          <span className="flex justify-between"><span>One sentence</span><span className="font-mono">{sentence.length}/{MAX_TEXT}</span></span>
          <textarea value={sentence} maxLength={MAX_TEXT} rows={3} onChange={(e) => { setSentence(e.target.value); setTouched(true); setVoice(null); }}
            className="w-full resize-none rounded-md bg-white/[0.05] px-2 py-1.5 text-sm text-foreground ring-1 ring-white/10 outline-none focus:ring-orange-400/50" />
        </label>

        {template === "collab" && (
          <div className="space-y-2 border-t border-white/10 pt-4">
            <label className="block space-y-1 text-[10px] text-muted-foreground">Partner name
              <input value={partner.name} maxLength={40} placeholder="Read from &quot;You × Partner&quot; when empty" onChange={(e) => setPartner((p) => ({ ...p, name: e.target.value }))}
                className="h-8 w-full rounded-md bg-white/[0.05] px-2 text-xs text-foreground ring-1 ring-white/10 outline-none focus:ring-orange-400/50" />
            </label>
            <div className="flex items-center gap-2">
              <label className="flex min-h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full text-xs ring-1 ring-white/15 transition hover:bg-white/[0.06] focus-within:ring-orange-400/50">
                <LuImagePlus className="size-3.5" aria-hidden />{partner.logo ? "Replace partner logo" : "Partner logo (optional)"}
                <input type="file" accept="image/svg+xml,image/png,image/webp,image/jpeg" className="sr-only" onChange={(e) => { void onPartnerLogo(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
              {partner.logo && <button type="button" onClick={() => setPartner((p) => ({ ...p, logo: null }))} className="min-h-8 rounded-full px-2 text-[11px] text-muted-foreground hover:text-foreground">Remove</button>}
            </div>
            <p className="text-[10px] leading-relaxed text-muted-foreground">Shown as uploaded, on a white tile. Without one, the partner&apos;s name stands in.</p>
          </div>
        )}

        {!plan.error && <GpuAssist access={access} template={template} sentence={sentence} format={format} picture={picture} voice={voice}
          onPicture={setPicture} onVoice={setVoice} onSentence={(s) => { setSentence(s); setTouched(true); setVoice(null); }} />}

        </div>
        <div className={SIDE_FOOT} role="group" aria-label="Export">
          <ActionBar passed={plan.checks.filter((c) => c.pass).length} total={plan.checks.length}>
            <button type="button" disabled={!plan.pass || rec !== null || !EXPORT_ON} onClick={() => void exportMp4()} aria-live="polite"
              className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-white text-sm font-medium text-black transition hover:bg-white/90 disabled:opacity-40 lg:h-10">
              <LuVideo className="size-4" aria-hidden />{rec === null ? "Export MP4" : `Making the video… ${Math.round(rec * 100)}%`}
            </button>
          </ActionBar>
          <p className="text-[10px] leading-relaxed text-muted-foreground">
            {!EXPORT_ON ? "MP4 export is coming soon. The preview above is the exact video." : !plan.pass ? "Export opens once every check passes." : "Made in this browser, frame by frame. Nothing is uploaded. Needs a recent Chrome, Edge, Firefox or Safari."}
          </p>
        </div>
      </aside>
    </div>
  );
}
