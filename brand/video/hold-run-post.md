# One $LUMEO holder, two ways in: hold for NVDA, run a node for $LUMEO: one post

Video: `brand/video/lumeo-hold-run.mp4` (1920 x 1080, 30 fps, 25 s, with sound). A second NVDA film for another day; film 22 (`lumeo-nvda-vault.mp4`) stays as it is.
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link in the main post; it goes in the first reply. No CA anywhere: not in the film, the post or the reply. Idlex is named but not tagged.

Where things stand: the NVDA vault is live on Robinhood Chain, but the distribute job isn't running yet, so the first epochs are still coming and nothing says NVDA has been paid. The node side is live: each verified Lumeo job on an Idlex GPU node counts in the hourly $LUMEO round, credited to the node wallet when it holds the hour's minimum. No amounts, no minimum figure, no cap, no pool size, no contract or vault address, no NVIDIA logo (NVDA only as ticker text). Don't add "earn", "yield" or "passive income".

## Main post (277 characters)

```
One $LUMEO holder, two ways in. NVDA first.

Hold above the minimum for a whole 6-hour epoch, or be whitelisted, and the NVDA vault on Robinhood Chain sends you a share. First epochs coming.

Run an Idlex GPU node too: each verified Lumeo job counts in the hourly $LUMEO round.
```

## First reply

```
lumeo.technology/idlex
```

## Where it comes from

- The film is drawn, not recorded. NVDA leads and is biggest: two hold shots (a whole epoch above the minimum, or the whitelist; then the vault on Robinhood Chain whose `distribute()` sends each wallet its share, marked "first epochs coming"), then one run shot (the same wallet running an Idlex GPU node, each verified Lumeo job one entry in the hourly $LUMEO round, the hour's minimum checked, the credit), then a split: NVDA for holding, wide; $LUMEO for running, narrow.
- The wallets (0x…a3f, 0x…2fa), the job tags and the holding line are made up. The tokens are for the picture only. They are not amounts, shares or the real minimum.
- No audit is claimed. Lumeo and Idlex are a collab; nothing is compared to anyone else's design.
- The look is "color fields": each part is one full-bleed flat colour ground (NVDA green for holding, violet for running) with the ticker set huge in outline behind crisp dark cards, and the glossy 3D coin as the only 3D. Every cut is a venetian blind closing in as twelve slats. The music is ours: `video/scripts/hold-run-music.mjs`, "Two ways in", 120 BPM in E, warm in the hold half, busier in the run half, a click per slat on every cut.

## Render it again

From `video/`:

```
node scripts/hold-run-music.mjs
npx remotion render src/index-hold-run.tsx HoldRun ../brand/video/lumeo-hold-run.mp4 --config=remotion.site.config.js --codec h264 --crf 10 --image-format=png --color-space=bt709 --gl=angle --concurrency=2
```
