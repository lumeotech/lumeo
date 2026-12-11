import { AD_TEMPLATES } from "./ad-templates.ts";
import { cardType, shareProblem, stripForShare, type Shared, type Tag } from "./community.ts";
import { planFrame } from "./design/adapt.ts";
import { emptyDoc } from "./design/model.ts";
import type { FormatId } from "./formats.ts";
import { SAMPLE_KIT } from "./kit.ts";
import { frameToTemplate, type MyTemplate } from "./my-templates.ts";
import { POST_TEMPLATES } from "./templates.ts";

/**
 * The designs the gallery opens with: Lumeo's own ad templates and built-in post templates, shared like anyone's
 * (stripped, then checked in both demo kits), credited to Lumeo. A design that fails the checks is left out.
 */
const AD_TAGS: Record<string, Tag[]> = {
  "Launch window": ["launch"], "Hero below": ["launch", "update"], "Big number": ["stat", "milestone"], Centered: ["update"], "Dark screenshot": ["launch", "partnership"],
};
const adTags = (name: string): Tag[] => AD_TAGS[name] ?? ["update"];

const POSTS: { id: string; format: FormatId; tags: Tag[] }[] = [
  { id: "release", format: "post-16x9", tags: ["launch", "update"] },
  { id: "update", format: "square", tags: ["update"] },
  { id: "event", format: "story", tags: ["event"] },
  { id: "milestone", format: "square", tags: ["milestone", "stat"] },
  { id: "recap", format: "post-16x9", tags: ["recap"] },
  { id: "docs", format: "x-banner", tags: ["docs"] },
  { id: "quote", format: "square", tags: ["quote"] },
  { id: "hiring", format: "story", tags: ["hiring"] },
  { id: "speed", format: "post-16x9", tags: ["stat"] },
  { id: "maintenance", format: "x-banner", tags: ["heads-up"] },
];

const seedId = (n: number) => `c_lumeo${String(n).padStart(5, "0")}`;
const AT = Date.UTC(2026, 11, 11);

export function seedDesigns(): Shared[] {
  const out: { title: string; tags: Tag[]; t: MyTemplate | null }[] = [];
  for (const a of AD_TEMPLATES) out.push({ title: a.name, tags: adTags(a.name), t: stripForShare(a, [SAMPLE_KIT.name], a.name) });
  for (const p of POSTS) {
    const pt = POST_TEMPLATES.find((x) => x.id === p.id);
    if (!pt) continue;
    const made = planFrame(emptyDoc(), SAMPLE_KIT, pt.sentence, p.format, { variant: pt.variant, scene: pt.style });
    const t = made && frameToTemplate(made.doc, SAMPLE_KIT, made.id, pt.name);
    out.push({ title: pt.name, tags: p.tags, t: t && stripForShare(t, [SAMPLE_KIT.name], pt.name) });
  }
  return out.flatMap(({ title, tags, t }, i) => (t && !shareProblem(t) ? [{
    id: seedId(i + 1), title, tags, type: cardType(t), format: t.format, credit: "Lumeo", hub: null, template: t, uses: 0,
    createdAt: new Date(AT - i * 60_000).toISOString(),
  }] : []));
}
