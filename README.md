# Lumeo

Visual studio for token projects. **One brand. Every visual.** In development: nothing here is live.

Next.js (App Router, TypeScript). Routes:

| Route | What |
|---|---|
| `/` | Landing page (port of the static `site/index.html`) |
| `/docs` | Technical docs (port of `site/docs.html`) |
| `/studio` | Developer preview of the pipeline (not linked from the site, `noindex`) |
| `POST /api/generate` | GPU nodes first: serves a cached verified job or files one (daily quota per access code), returns at once; Workers AI only as the labelled fallback; mock without either |
| `GET /api/generate/{id}` | One short read of a Studio job from the job store (the network is asked only while it runs); names the retry of a failed job |
| `/compute` | Public compute status: models, nodes online, backgrounds Lumeo rendered, median time, latest receipts |
| `/compute/r/{id}` | Public receipt of one GPU-node background: job, request, times, output SHA-256, in-browser hash check |
| `GET /api/compute/output?u=` | Same-origin pass-through of an GpuNode output image (allowlisted URLs only) |
| `GET /api/compute/status` | Mode, renderer order, image models, nodes online, Lumeo's jobs (count, median time, latest receipts) |
| `POST /api/compute/webhook` | Signed GpuNode job webhook (HMAC-SHA256, 5 min tolerance); settles the job in the store |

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
| `GPUNODE_WEBHOOK_SECRET` | The `whsec_…` shown once when setting the webhook on /build, URL `https://<domain>/api/compute/webhook` |
| `GPUNODE_OUTPUT_HOST` | The one blob store host the network serves outputs from, when not on the base URL |
| `LUMEO_ACCESS_CODE` | Required for live generation, so only the team can spend the Compute Pass from `/studio`; one code = one team for the quota |
| `GPU_DAILY_JOBS` / `GPU_DAILY_TOTAL` | New GPU jobs a UTC day per access code (default 40) and in all (default 200). Cache hits and retries are free of quota |
| `WORKERS_AI` | `off` turns the Workers AI fallback off |

`NEXT_PUBLIC_LUMEO_CA` (public) is the $LUMEO contract address shown and copyable in the hero; empty = "Incoming".

UI: Tailwind v4 + shadcn/ui (radix-nova, neutral), lucide icons; brand fonts and the Sunset gradient from the brief.

### Job store and receipts

`src/server/compute/jobs.ts` (logic, tested in `tests/gpu-jobs.test.ts`) and `store.ts` (Neon table `lumeo_gpu_jobs`, `db/009_gpu_jobs.sql`, created on first use). The cache key is the SHA-256 of the exact params a GPU sees, so a verified job is served again for the same palette, size and seed (Studio sends seeds in order, not random ones). The webhook and the studio's poll both settle a job: once verified, Lumeo fetches the output and stores its SHA-256; a failed, disputed or refunded job is filed again once, then the studio keeps the drawn background. Studio shows "Rendered on GPU nodes, verified" with a link to `/compute/r/{id}` next to the download, and the file's receipt carries the job, model and receipt link. Backgrounds use SD 1.5 (SDXL only when the studio sees SDXL nodes online), and a verified SD 1.5 background is upscaled once more on the network (Real-ESRGAN x4 at 2x or 4x, at most 2048 × 2048; `GPU_UPSCALE=off` skips it). The upscale's input is the output the network already shows in its public Explorer. Receipts link the job on the network's Explorer. Workers AI renders only when GPU nodes are not configured, cannot take the job (empty Compute Pass, daily cap, no node online) or have not answered after 45 s (the studio then asks for the fallback), and is labelled so in the studio, the API answer and the receipt (`background.source: "workers-ai"`).

Not built yet: x402 payment (needs a paying wallet on the server), brand check on real pixels.

## Develop

```
npm install
npm run dev
npm test      # engine, prices, webhook signatures
npm run build
```
