"use client";

import { FORMATS } from "@/lib/formats";
import { SAMPLE_KIT, type ColorRole, type Kit } from "@/lib/kit";
import { planLayouts } from "@/lib/layout";
import { parseAnnouncement } from "@/lib/parse";
import { proofLine, proofUrl, type Proof } from "@/lib/proof";
import { STARTER_KITS } from "@/lib/starter-kits";
import { layoutToBlob } from "../render";

/** The same past burn /try opens with: public, on Robinhood Chain. */
export const EXAMPLE_TX = "0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13";
const ROLES: ColorRole[] = ["ground", "accent", "text", "extra"];

/** The figure with one digit changed (the second one), the way a doctored screenshot changes it. */
export function doctor(figure: string): string {
  let seen = 0;
  return figure.replace(/\d/g, (d) => (++seen === 2 ? String((Number(d) + 6) % 10) : d));
}

/**
 * A demo image for /check, drawn in this browser: the example burn as /try draws it (Midnight kit, post image, proof
 * line and QR), honest, or with its figure doctored while the real QR stays. Nothing is uploaded or saved.
 */
export async function exampleImage(kind: "real" | "doctored"): Promise<Blob> {
  const r = await fetch(`/api/proof/${EXAMPLE_TX}`);
  if (!r.ok) throw new Error(`the chain could not be read (${r.status})`);
  const e = ((await r.json()) as Proof).events[0];
  if (!e) throw new Error("the example has no burn");
  const sentence = kind === "real" ? e.sentence : e.sentence.replace(e.figure, doctor(e.figure));
  const starter = STARTER_KITS[0];
  const kit: Kit = {
    ...SAMPLE_KIT, name: starter.name, ticker: "",
    logo: { src: starter.logo.src, aspect: starter.logo.aspect },
    colors: starter.colors.map((value, i) => ({ role: ROLES[i], value })),
    type: { display: starter.display, text: starter.body },
  };
  const format = FORMATS.find((f) => f.id === "post-16x9")!;
  const layout = planLayouts(kit, format, parseAnnouncement(sentence), 3, { proof: proofLine(e.tx), qr: proofUrl(e.tx) }).find((l) => l.pass);
  if (!layout) throw new Error("no layout passed the checks");
  return layoutToBlob(layout, kit.logo.src, { imageUrl: null, palette: starter.colors, seed: 3, style: "glow" });
}
