"use client";

import { Suspense, lazy, useMemo, useState } from "react";
import { LuCheck, LuLoader } from "react-icons/lu";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { FORMATS } from "@/lib/formats";
import { palette } from "@/lib/kit";
import { planLayouts } from "@/lib/layout";
import { parseAnnouncement } from "@/lib/parse";
import { SAMPLE_POSTS } from "@/lib/samples";
import { cn } from "@/lib/utils";
import LayoutSvg from "./LayoutSvg";
import { checksPassed } from "./motion/AdjustScene";
import { useMounted } from "./motion/useMounted";

const AdjustPlayer = lazy(() => import("./motion/AdjustPlayer"));

const PREVIEW_W: Record<string, string> = { "x-banner": "100%", "post-16x9": "86%", square: "52%", "dex-header": "100%", "token-logo": "44%", story: "30%", "link-preview": "82%", "linkedin-banner": "100%" };

/** "Formats built in": pick a format to see the sample kit laid out in it, with its safe area if wanted. */
export default function FormatPicker() {
  const [picked, setPicked] = useState(0);
  const [guides, setGuides] = useState(true);
  const f = FORMATS[picked];
  const kit = SAMPLE_POSTS[0];
  const layout = useMemo(() => {
    const p = f.text ? parseAnnouncement(f.sample) : null;
    return planLayouts(kit, f, p, 3)[0];
  }, [f, kit]);
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const mounted = useMounted();
  const [passed, setPassed] = useState(0);
  const bg = { imageUrl: null, palette: palette(kit), seed: 3 };
  const still = <LayoutSvg layout={layout} logoSrc={kit.logo.src} bg={bg} showGuides={guides} label={`${f.name} sample layout`} />;
  const done = passed >= layout.checks.length;

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <div className="flex flex-col gap-2" role="radiogroup" aria-label="Format">
        {FORMATS.map((x, i) => (
          <button
            key={x.id}
            type="button"
            role="radio"
            aria-checked={i === picked}
            onClick={() => { setPicked(i); setPassed(0); }}
            className={cn(
              "flex items-center justify-between rounded-xl px-4 py-3.5 text-left text-[15px] font-medium transition",
              i === picked ? "bg-foreground text-background shadow-md" : "bg-card text-foreground shadow-sm ring-1 ring-white/10 hover:bg-white/[0.08]",
            )}
          >
            <span>{x.name}</span>
            <span className={cn("font-mono text-xs", i === picked ? "text-background/60" : "text-muted-foreground")}>{x.size}</span>
          </button>
        ))}
      </div>

      <Card className="gap-0 border-0 bg-card py-0 shadow-sm ring-1 ring-white/10">
        <CardContent className="flex flex-col gap-5 p-5 sm:p-6">
          <div className="flex min-h-[280px] flex-col items-center justify-center gap-4 rounded-xl bg-dots p-4 sm:p-8">
            <div className="w-full overflow-hidden rounded-md shadow-md ring-1 ring-white/10 transition-[max-width] duration-500 ease-out" style={{ maxWidth: PREVIEW_W[f.id] }}>
              {mounted ? (
                <Suspense fallback={still}>
                  <AdjustPlayer key={f.id} layout={layout} logoSrc={kit.logo.src} palette={bg.palette} seed={bg.seed} guides={guides} label={`${f.name} sample layout, assembled by the layout engine`} onFrame={(fr) => setPassed(checksPassed(fr))} />
                </Suspense>
              ) : still}
            </div>
            <ul className="flex flex-wrap justify-center gap-1.5" aria-label="Brand checks">
              <li className={cn("flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10px] tracking-wider uppercase transition-colors", done ? "bg-emerald-400/15 text-emerald-300" : "bg-white/[0.06] text-muted-foreground")}>
                {done ? <LuCheck className="size-3" /> : <LuLoader className="size-3 motion-safe:animate-spin" />}
                {done ? `${layout.checks.length}/${layout.checks.length} checks pass` : "Adjusting"}
              </li>
              {layout.checks.map((c, i) => (
                <li key={c.name} className={cn("flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] ring-1 transition-all duration-300", i < passed ? "bg-white/[0.06] text-foreground ring-emerald-400/30" : "text-muted-foreground/50 ring-white/5")}>
                  <LuCheck className={cn("size-3 transition-all duration-300", i < passed ? "scale-100 text-emerald-400 opacity-100" : "scale-50 opacity-0")} />
                  {c.name}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-lg font-semibold">{f.name} · {f.size}</p>
              <p className="text-sm text-muted-foreground" aria-live="polite">{f.use}</p>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox id="guides" checked={guides} onCheckedChange={(v) => setGuides(v === true)} />
              <Label htmlFor="guides" className="text-sm font-normal text-muted-foreground">Show safe area and clear space</Label>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {[
              ["Render size", `${f.width} × ${f.height}`],
              ["Safe area", `${pct(f.safe.top)} / ${pct(f.safe.right)} / ${pct(f.safe.bottom)} / ${pct(f.safe.left)}`],
              ["Headline limit", f.text ? `${f.maxChars} characters` : "Mark only"],
              ["Size source", f.id === "x-banner" || f.id === "link-preview" || f.id === "linkedin-banner" ? "Fixed size" : f.id === "dex-header" || f.id === "token-logo" ? "Ratio, not verified yet" : "Ratio"],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg bg-white/[0.04] px-3 py-2.5">
                <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">{k}</dt>
                <dd className="mt-0.5 font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-muted-foreground">Sample kit with a mock background. Green: safe area. Red: logo clear space.</p>
        </CardContent>
      </Card>
    </div>
  );
}
