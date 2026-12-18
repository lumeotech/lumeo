# Lumeo

[![Lumeo on HEY Research Lab](https://heyresearch.xyz/api/badge/lumeo)](https://heyresearch.xyz/project/lumeo?utm_source=badge&utm_medium=readme)

**Brand in the browser. One brand, every visual.**

Lumeo is a brand studio for teams that post every day. You set a logo, colors and type once. Then one sentence becomes
a post in every format, and each layout has to pass six brand checks before it can be downloaded. Figures from
Robinhood Chain carry a QR code that reads the chain again.

Live at [lumeo.technology](https://lumeo.technology), as a preview: it works today and still changes. What is open and
what is not yet is listed in the [docs](https://lumeo.technology/docs#status).

The official $LUMEO contract on Robinhood Chain is `0x5be717bedbd31be918e7ba830da24b851055454d`. Other tokens use the
same ticker; only this address is Lumeo's. Releases, with their dates, are on the
[releases page](https://github.com/lumeotech/lumeo/releases); the public API is described in
[OpenAPI](https://lumeo.technology/openapi.json).

Built with Next.js (App Router, TypeScript) and deployed on Cloudflare Workers with OpenNext.

| Route | What |
|---|---|
| `/` | Home |
| `/studio` | The studio: kit, sentence, formats, checks and export |
| `/design` | The layer editor |
| `/dashboard` | Your designs, kits and templates; wallet sign-in is optional |
| `/docs`, `/privacy` | Docs, and what is stored where |
| `/try`, `/p/{tx}`, `/check` | Make a visual from a transaction, its proof page, and checking an image |
| `/hub`, `/b/{name}`, `/hub/robinhood` | Official brand pages, and claimable pages for Robinhood Chain projects |
| `/compute`, `/compute/r/{id}` | Public compute status, and the receipt of one GPU-rendered background |
| `POST /api/v1/layouts` | The layout engine over HTTP, no key needed (see the [API docs](https://lumeo.technology/docs#api)) |
| `POST /api/mcp` | Remote MCP server for Claude, ChatGPT and other clients (see the [MCP docs](https://lumeo.technology/docs#mcp)) |
| `POST /api/generate` | Team only: files a GPU background job, or serves a cached verified one; Workers AI only as the labelled fallback; mock without either |
| `GET /api/generate/{id}` | One short read of a job from the job store; names the retry of a failed job |
| `GET /api/github?repo=owner/name` | A public repo's newest releases and commits as post sentences; `GITHUB_TOKEN` is optional |
| `GET /api/compute/output?u=` | Same-origin pass-through of a GpuNode output image (allowlisted URLs only) |
| `GET /api/compute/status` | Mode, renderer order, image models, nodes online, Lumeo's jobs |
| `POST /api/compute/webhook` | Signed GpuNode job webhook (HMAC-SHA256, 5 min tolerance); settles the job in the store |

## Pipeline

1. **Parse** (`src/lib/parse.ts`): headline, supporting line, figures kept exactly as typed.
2. **Plan** (`src/lib/layout.ts`): several deterministic compositions per format (the logo mark is the logo on a solid ground).
3. **Background**: drawn in the browser from the kit's colors. With the team's access code it can be a GPU job instead (`src/lib/background.ts`): only color names, size and seed go to the GPU. The prompt asks for an empty abstract scene; the negative prompt rules out text and logos.
4. **Compose**: logo and text are vector layers from the kit, drawn over the background. The model never draws them. Same plan renders to SVG (preview) and canvas (PNG download), in the browser.
5. **Check**: logo integrity, clear space, color accuracy, text contrast (worst case over any pixel under the scrim), safe area, text limits. Failing layouts can't be downloaded.

Without an account, the logo stays in the browser. Signed in, kits are saved to the account with their logos; a published Hub shows its kit and logo files. See [Privacy](https://lumeo.technology/privacy).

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

`NEXT_PUBLIC_LUMEO_CA` (public) is the $LUMEO contract address shown and copyable on the site; empty = "Incoming".

UI: Tailwind v4 + shadcn/ui (radix-nova, neutral), lucide icons; brand fonts and the Sunset gradient from the brief.

### Job store and receipts

`src/server/compute/jobs.ts` (logic, tested in `tests/gpu-jobs.test.ts`) and `store.ts` (Neon table `lumeo_gpu_jobs`, `db/009_gpu_jobs.sql`, created on first use). The cache key is the SHA-256 of the exact params a GPU sees, so a verified job is served again for the same palette, size and seed (Studio sends seeds in order, not random ones). The webhook and the studio's poll both settle a job: once verified, Lumeo fetches the output and stores its SHA-256; a failed, disputed or refunded job is filed again once, then the studio keeps the drawn background. Studio shows "Rendered on GPU nodes, verified" with a link to `/compute/r/{id}` next to the download, and the file's receipt carries the job, model and receipt link. Backgrounds use SD 1.5 (SDXL only when the studio sees SDXL nodes online), and a verified SD 1.5 background is upscaled once more on the network (Real-ESRGAN x4 at 2x or 4x, at most 2048 × 2048; `GPU_UPSCALE=off` skips it). The upscale's input is the output the network already shows in its public Explorer. Receipts link the job on the network's Explorer. Workers AI renders only when GPU nodes are not configured, cannot take the job (empty Compute Pass, daily cap, no node online) or have not answered after 45 s (the studio then asks for the fallback), and is labelled so in the studio, the API answer and the receipt (`background.source: "workers-ai"`).

Not built yet: x402 payment (needs a paying wallet on the server), brand check on real pixels.

## Develop

```
npm install
npm run dev
npm test
npm run build
```
