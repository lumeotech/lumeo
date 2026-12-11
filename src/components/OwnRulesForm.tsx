"use client";

import { useState } from "react";
import { LuListChecks } from "react-icons/lu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { OwnRules } from "@/lib/kit";
import { cleanOwnRules, MAX_MIN_LOGO, parseBanned } from "@/lib/own-rules";

const field = "h-8 border-0 bg-white/[0.05] text-xs ring-1 ring-white/10";

/**
 * The team's own rules next to the kit (update 40). Each post runs them as a seventh check; Auto-fix in the editor
 * adds a missing disclaimer and grows a small logo. Mount with key={kit id} so the fields follow the kit.
 */
export default function OwnRulesForm({ rules, onChange }: { rules: OwnRules | undefined; onChange: (r: OwnRules | undefined) => void }) {
  const r = rules ?? { banned: [], disclaimer: "", handle: "", minLogo: 0 };
  // The fields keep what is typed (spaces, commas); the kit saves the cleaned rules as they are typed.
  const [draft, setDraft] = useState({ banned: r.banned.join(", "), disclaimer: r.disclaimer, handle: r.handle ? `@${r.handle}` : "" });
  const type = (key: keyof typeof draft, value: string, patch: Partial<OwnRules>) => { setDraft((d) => ({ ...d, [key]: value })); save(patch); };
  const save = (patch: Partial<OwnRules>) => onChange(cleanOwnRules({ ...r, ...patch }) ?? undefined);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><LuListChecks className="size-3.5" />Your rules</p>
        <span className="font-mono text-[10px] text-muted-foreground">{rules ? "7th check on" : "off"}</span>
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">Every post is checked against these. Leave a field empty to skip it.</p>
      <div className="space-y-1">
        <Label htmlFor="rule-banned" className="text-[11px] font-normal text-muted-foreground">Banned words</Label>
        <Input id="rule-banned" value={draft.banned} maxLength={600} placeholder="moon, guaranteed, 100x" className={field}
          onChange={(e) => type("banned", e.target.value, { banned: parseBanned(e.target.value) })} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="rule-line" className="text-[11px] font-normal text-muted-foreground">Line every post carries</Label>
        <Input id="rule-line" value={draft.disclaimer} maxLength={80} placeholder="Not financial advice" className={field} onChange={(e) => type("disclaimer", e.target.value, { disclaimer: e.target.value })} />
      </div>
      <div className="grid grid-cols-[1fr_96px] gap-2">
        <div className="space-y-1">
          <Label htmlFor="rule-handle" className="text-[11px] font-normal text-muted-foreground">Handle to mention</Label>
          <Input id="rule-handle" value={draft.handle} maxLength={31} placeholder="@yourteam" className={field} onChange={(e) => type("handle", e.target.value, { handle: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="rule-logo" className="text-[11px] font-normal text-muted-foreground">Logo min. width</Label>
          <div className="relative">
            <Input id="rule-logo" type="number" inputMode="numeric" min={0} max={MAX_MIN_LOGO} value={r.minLogo || ""} placeholder="0" className={`${field} pr-6`}
              onChange={(e) => save({ minLogo: Number(e.target.value) })} aria-describedby="rule-logo-unit" />
            <span id="rule-logo-unit" className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[11px] text-muted-foreground">%</span>
          </div>
        </div>
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">Auto-fix adds a missing line and grows a small logo. Banned words and the handle stay yours to fix.</p>
    </div>
  );
}
