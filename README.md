# Lumeo

Visual studio for token projects. **One brand. Every visual.** In development: nothing here is live.

Next.js (App Router, TypeScript). Routes:

| Route | What |
|---|---|
| `/` | Landing page (port of the static `site/index.html`) |
| `/docs` | Technical docs (port of `site/docs.html`) |
| `/studio` | Developer preview of the pipeline (not linked from the site, `noindex`) |
| `POST /api/generate` | Files a background job on GpuNode (or mock), returns at once |
| `GET /api/generate/{id}` | One short read of the job's state |
| `GET /api/gpunode/output?u=` | Same-origin pass-through of an GpuNode output image (allowlisted URLs only) |
| `GET /api/gpunode/status` | Mode, image models and nodes online |
| `POST /api/gpunode/webhook` | Signed GpuNode job webhook (HMAC-SHA256, 5 min tolerance) |

## Pipeline

1. **Parse** (`src/lib/parse.ts`): headline, supporting line, figures kept exactly as typed.
2. **Plan** (`src/lib/layout.ts`): three deterministic compositions per format (stack, center, panel; token logo = mark on solid ground).
3. **Generate** (`src/lib/background.ts`): only palette, size and seed go to the GPU. The prompt asks for an empty abstract scene; the negative prompt rules out text and logos.
4. **Compose**: logo and text are vector layers from the kit, drawn over the background. The model never draws them. Same plan renders to SVG (preview) and canvas (PNG download), in the browser.
5. **Check**: logo integrity, clear space, color accuracy, text contrast (worst case over any pixel under the scrim), safe area, text limits. Failing layouts can't be downloaded.

The logo never leaves the browser.

## Compute: GpuNode

`src/lib/gpunode.ts` (server-only). Jobs go to GpuNode's native job API, `POST /api/network/jobs` with `Authorization: Bearer key_…`, which answers immediately with a job id. Lumeo never holds a function open while a GPU works (the OpenAI-compatible `/v1/images/generations` waits up to two minutes inside the request, so it isn't used here). Cost: SDXL listed 0.012 USDG per 1024² at 25 steps (wide formats use 1024×768 = 0.009), SD 1.5 0.004 USDG per 512² at 20 steps; charged from the Compute Pass only once verified, within the key's per-epoch cap.

### Env (server only, never `NEXT_PUBLIC_`)

| Var | |
|---|---|
| `GPUNODE_API_KEY` | Builder key from gpu.invalid/build. Empty → **mock mode** (no GpuNode call, nothing charged, clearly labelled). |
| `GPUNODE_BASE_URL` | Default `https://gpu.invalid` |
| `GPUNODE_WEBHOOK_SECRET` | The `whsec_…` shown once when setting the webhook on /build, URL `https://<domain>/api/gpunode/webhook` |
| `LUMEO_ACCESS_CODE` | Required for live generation, so only the team can spend the Compute Pass from `/studio` |

`NEXT_PUBLIC_LUMEO_CA` (public) is the $LUMEO contract address shown and copyable in the hero; empty = "Incoming".

UI: Tailwind v4 + shadcn/ui (radix-nova, neutral), lucide icons; brand fonts and the Sunset gradient from the brief.

Not built yet: a job store (the webhook verifies and logs; the studio polls), x402 payment (needs a paying wallet on the server), brand check on real pixels.

## Develop

```
npm install
npm run dev
npm test      # engine, prices, webhook signatures
npm run build
```
