import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { WORKERS_AI_MODEL, fluxImage, fluxInput, type ImageJobParams } from "./background.ts";

/**
 * Workers AI, the labelled fallback renderer. GPU nodes always go first; the Worker's AI binding (wrangler.jsonc "ai")
 * runs FLUX.1 schnell only when GPU nodes are not configured or could not take the job. Its renders are labelled as
 * Workers AI everywhere and never get a GPU-node receipt. Only the prompt (palette names and a style) leaves the
 * server. WORKERS_AI=off turns it off; outside the Worker (next dev, tests) there is no binding.
 */
type Ai = { run(model: string, input: unknown): Promise<unknown> };

export class WorkersAiError extends Error {}

export function workersAi(): Ai | null {
  if (process.env.WORKERS_AI?.trim() === "off") return null;
  try {
    const ai = (getCloudflareContext().env as { AI?: Ai }).AI;
    return ai && typeof ai.run === "function" ? ai : null;
  } catch {
    return null;
  }
}

/** One background as a data: URL (JPEG, 1024²). Throws WorkersAiError when the model fails or answers something else. */
export async function renderWithWorkersAi(ai: Ai, params: Pick<ImageJobParams, "prompt">): Promise<string> {
  let out: unknown;
  try {
    out = await ai.run(WORKERS_AI_MODEL, fluxInput(params));
  } catch (e) {
    throw new WorkersAiError((e as Error).message?.slice(0, 200) || "Workers AI failed");
  }
  const image = fluxImage(out);
  if (!image) throw new WorkersAiError("Workers AI did not answer with a JPEG");
  return `data:image/jpeg;base64,${image}`;
}
