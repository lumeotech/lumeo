"use client";

/** Draws every picture in /public/materials. Not a page of the site: draw-materials.mjs puts it in the dev server for one run. */
import { useEffect, useState } from "react";
import { createStage } from "@/components/brand-board/stage";
import { materialColors } from "@/lib/brand-board";
import { hashText, makeRecipe, markOrder, readVibe } from "@/lib/brand-material";
import { kitFromStored } from "@/lib/design/kits";
import { SAMPLE_KIT } from "@/lib/kit";
import { STARTER_KITS } from "@/lib/starter-kits";

/** The brand board's takes used for each kit, in order. The number of them is TAKES in src/lib/materials.ts. */
const PICKS: Record<string, number[]> = {
  lumeo: [2, 3, 1, 6], midnight: [4, 7, 3], paper: [4, 3, 1], neon: [2, 5, 4], forest: [1, 3, 4], signal: [8, 5, 6], sunset: [2, 3, 6], ocean: [2, 5, 1], mono: [1, 6, 4], candy: [4, 5, 2], lime: [1, 4, 2],
};
/** The home page's kits open on a wider part of their first take, where more of the kit's colors show. */
const HOME = ["midnight", "paper", "neon", "forest", "sunset"];
const N = 960;

async function orderOf(src: string) {
  const img = new Image(), n = 96, ctx = Object.assign(document.createElement("canvas"), { width: n, height: n }).getContext("2d")!;
  img.src = src;
  await img.decode();
  const k = Math.min(n / (img.naturalWidth || n), n / (img.naturalHeight || n)) * 0.94, w = (img.naturalWidth || n) * k, h = (img.naturalHeight || n) * k;
  ctx.drawImage(img, (n - w) / 2, (n - h) / 2, w, h);
  return markOrder(ctx.getImageData(0, 0, n, n).data, n);
}

export default function Page() {
  const [out, setOut] = useState<[string, string][]>([]);
  useEffect(() => {
    (async () => {
      const done: [string, string][] = [];
      for (const [id, takes] of Object.entries(PICKS)) {
        const s = STARTER_KITS.find((k) => k.id === id), kit = s ? kitFromStored({ ...s, useExtra: true }) : SAMPLE_KIT;
        const vibe = readVibe(kit, { typed: "", markOrder: await orderOf(kit.logo.src) });
        takes.forEach((take, i) => {
          const wide = i === 0 && HOME.includes(id), stage = createStage(materialColors(kit), makeRecipe(kit, vibe, take, ""), hashText(kit.name) + take);
          const c = Object.assign(document.createElement("canvas"), { width: N, height: N }), x = c.getContext("2d")!;
          const [at] = stage.draw([{ w: wide ? 1000 : 480, h: wide ? 640 : 480, look: { at: 0.3, zoom: wide ? 0.9775 : 1.75, turn: 0.2 } }], 0.1, 4);
          x.imageSmoothingQuality = "high";
          if (wide) x.drawImage(stage.canvas, at.x + 2100, at.y + 560, 1440, 1440, 0, 0, N, N);
          else x.drawImage(stage.canvas, at.x, at.y, 1920, 1920, 0, 0, N, N);
          done.push([`${id}-${i + 1}`, c.toDataURL("image/png")]);
          stage.dispose();
        });
      }
      setOut(done);
    })();
  }, []);
  // eslint-disable-next-line @next/next/no-img-element
  return <main data-ready={out.length ? 1 : 0}>{out.map(([id, src]) => <img key={id} id={id} src={src} alt="" width={240} />)}</main>;
}
