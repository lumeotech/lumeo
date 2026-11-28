# Lumeo models: training plan

Status: **in development**. The layout ranker can be retrained today from stored events. The background LoRA is set up here, but it needs GPU jobs that can train, and the network does not offer those yet. Nothing in this folder is deployed (`/training` is in `.vercelignore`).

## The approach: small models with narrow jobs

Lumeo does not train a big model from scratch. It uses small models for narrow jobs on top of the deterministic layout engine. The model suggests; the engine and the six brand checks decide.

| Model | Size | Job | Trained from | Where it runs |
|---|---|---|---|---|
| Layout ranker | 12 weights | Orders the candidate layouts so the likely keeper comes first | Opt-in studio events: layouts shown, the one kept, edits | Browser (`src/lib/ranker.ts`) |
| Background LoRA | ~20–200 MB | On-brand abstract backgrounds from a palette | Renders Lumeo made itself that passed review | GPU nodes, with the image job |
| Per-brand LoRA (later) | ~20–200 MB each | One brand's own visual style | That brand's own assets, private to its workspace | GPU nodes |

Logos are never used as training data. They belong to their owners, and a model could learn to reproduce them.

## 1. Layout ranker (works now)

1. Create the table once on the database behind `DATABASE_URL`, from `db/001_events.sql`.
2. Studio visitors who tick **Help improve Lumeo** send an anonymous record on each download to `/api/events`. Without `DATABASE_URL`, events are accepted and dropped.
3. Export the records and train:
   ```
   psql "$DATABASE_URL" -c "\copy (select payload from lumeo_events where kind = 'download' order by id) to 'events.jsonl'"
   node scripts/train-ranker.mjs events.jsonl
   ```
   The script needs at least 50 preference pairs. It holds back 20 % of them and writes new weights only if they beat the current ones on that held-out part.
4. Commit `src/lib/ranker-weights.json` and deploy.

## 2. Background LoRA (needs fine-tune jobs on the GPU network)

1. **Collect.** Keep background renders that pass review, each with a sidecar `{ "palette": [...], "source": "lumeo-render" }`. Anything else is skipped.
2. **Prepare.**
   ```
   node --experimental-strip-types training/prepare_dataset.ts approved/ dataset/
   ```
   This writes `metadata.jsonl` with captions built from the palette's color names, plus the trigger phrase `lumeo style`.
3. **Train.** Use the diffusers example `train_text_to_image_lora_sdxl.py`, with the settings in `job.lora.json` (rank 16, 1024 px, 2000 steps, fp16). One run fits on a single 16–24 GB GPU.
4. **On the network.** `job.lora.json` is the proposed new job kind, `lora-finetune`. It runs in chunks of 250 steps, uploads a checkpoint after every chunk so any node can resume, and is verified by a second node that renders fixed probe prompts. The network has to add this job kind first; that work happens in the network's own repository, not here.
5. **Use.** Background jobs name the LoRA; the job payload stays palette, size and seed, and still carries no logo and no text.

## 3. Rules

- Licenses: SDXL is under CreativeML Open RAIL++-M, which allows commercial use with use restrictions. Check every base model's license before training on it.
- Data: opt-in only. No logos, colors or sentences in events. Keep events for twelve months at most. See `/privacy`.
- Every model output still passes through the six brand checks before anyone can export it.
