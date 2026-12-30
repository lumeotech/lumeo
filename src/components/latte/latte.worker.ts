import { latteStencil, milkShape, type CupMm, type Shape } from "@/lib/latte";
import type { Mark } from "@/lib/logo-mark";

/** Readies a logo for milk and works out its stencils off the page's own thread, so the pour never waits for them. */
export type LatteAsk = { id: number; mark: Mark } | { id: number; mm: CupMm };
export type LatteAnswer = { id: number; shape?: Shape; stencil?: ReturnType<typeof latteStencil>; error?: string };
const post = postMessage as unknown as (message: LatteAnswer) => void;
let shape: Shape | null = null;

onmessage = ({ data }: MessageEvent<LatteAsk>) => {
  const { id } = data;
  try {
    if ("mark" in data) { shape = milkShape(data.mark); post({ id, shape }); }
    else if (!shape) throw new Error("There is no logo yet.");
    else post({ id, stencil: latteStencil(shape, data.mm) });
  } catch (e) { post({ id, error: (e as Error).message }); }
};
