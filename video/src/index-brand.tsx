// Entry for the Studio's brand video templates (update 49), drawn with the site's own code in four starter kits.
// Stills: npx remotion still src/index-brand.tsx BrandAnnouncement out/brand-announcement.png --frame=178 --public-dir=../public --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot, staticFile } from "remotion";
import { BrandVideo } from "../../src/components/brand-video/BrandVideo";
import { BV_FORMATS, planBrandVideo, sampleFor, type BvFormatId, type BvTemplate, type Partner } from "../../src/lib/brand-video.ts";
import { SAMPLE_KIT, type Kit } from "../../src/lib/kit.ts";
import { STARTER_KITS } from "../../src/lib/starter-kits.ts";
import { DISPLAY, MONO, TEXT } from "./Ad";

const ROLES = ["ground", "accent", "text", "extra"] as const;
const kitOf = (id: string): Kit => {
  const s = STARTER_KITS.find((k) => k.id === id)!;
  return { ...SAMPLE_KIT, name: s.name, logo: { src: staticFile(s.logo.src.slice(1)), aspect: s.logo.aspect }, colors: s.colors.map((value, i) => ({ role: ROLES[i], value })), type: { display: s.display, text: s.body } };
};
const FONT_VARS = { "--font-display": DISPLAY, "--font-text": TEXT, "--font-jetbrains": MONO } as React.CSSProperties;

type Props = { kit: string; template: BvTemplate; format: BvFormatId; partner?: Partner };
const Brand: React.FC<Props> = ({ kit, template, format, partner }) => (
  <div style={{ ...FONT_VARS, position: "absolute", inset: 0 }}>
    <BrandVideo plan={planBrandVideo(kitOf(kit), { template, sentence: sampleFor(template, kitOf(kit).name), format, partner })} />
  </div>
);

const NOVA: Partner = { name: "Nova", logo: { src: staticFile("kits/ocean.svg"), aspect: 1 } };
const ALL: [string, Props][] = [
  ["BrandAnnouncement", { kit: "midnight", template: "announcement", format: "16x9" }],
  ["BrandStat", { kit: "neon", template: "stat", format: "16x9" }],
  ["BrandUpdate", { kit: "paper", template: "update", format: "16x9" }],
  ["BrandCollab", { kit: "forest", template: "collab", format: "16x9", partner: NOVA }],
  ["BrandStatSquare", { kit: "neon", template: "stat", format: "square" }],
  ["BrandUpdateStory", { kit: "paper", template: "update", format: "story" }],
];

const Root: React.FC = () => (
  <>
    {ALL.map(([id, p]) => {
      const f = BV_FORMATS.find((x) => x.id === p.format)!;
      return <Composition key={id} id={id} component={Brand} defaultProps={p} durationInFrames={270} fps={30} width={f.width} height={f.height} />;
    })}
  </>
);

registerRoot(Root);
