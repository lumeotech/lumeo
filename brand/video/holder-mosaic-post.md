# Design canvas holder mosaic: one post

Video: `brand/video/lumeo-holder-mosaic.mp4` (1920 x 1080, 30 fps, 25 s, with sound).
Post between 20:00 and 23:00 WIB (8 to 11 AM ET), only after the holder mosaic is deployed. No link in the main post; it goes in the first reply. No CA anywhere: not in the film, the post or the reply.

## Main post

```
Your token page says 412 holders. That number is all anyone ever sees of them.

The Lumeo design canvas can now read your token's holders on Robinhood Chain and draw your logo out of them, one dot per wallet, in your brand kit. Refresh it and new holders show up as new dots.
```

275 characters.

## First reply

```
lumeo.technology/design
```

## What the post claims, and where it works

- Materials > Holder mosaic in /design takes a token contract, reads its Transfer logs in the browser and draws the kit logo (or a word) with one dot per current holder, in the kit's colors. Refresh on the layer reads only the blocks since the last read, and new holders fill new cells.
- The whole history comes from Robinhood Chain's own RPC. Where that RPC can't be reached (some networks block it, and it rate limits), the panel falls back to the last 6 hours from Daybreak and says so on the layer. Past 1,200 holders it draws the most recently active ones and says that too.
- No address, balance or amount is printed. A signed-in wallet that holds gets a ringed dot, named only as 0x…abcd.

## Where the film comes from

- The dots sit where the site's own `maskCells` (`src/lib/holder-mosaic.ts`) puts them, in the made-up mark: Pinto, a P whose bowl is a full ring. 412 holders fill it, then one more joins. Kit: ink navy, mint, cool white, a sun yellow.
- The look is "bead wall": a deep ink stage lit from a low, crisp horizon line, a perforated pegboard that fades with the light, grain and a vignette. Every holder is a glossy glass bead with a highlight and a soft shadow, panels are frosted glass with an edge light, the camera pushes slowly with parallax, things land on springs, and each cut is a dot-matrix wipe. The glossy 3D coin is the only 3D.
- Story: the coin under "Your holders are the brand. / Your posts never show them."; $PINTO is read and loose specks fly in as the P, one bead per holder; Refresh, and a new bead falls into an empty cell ("+1 holder"); the layer drops into a post in the Pinto kit; the end card says "Your holders, / drawn as your logo." with lumeo.technology/design.
- No CA, prices, amounts, charts or real project names. The music is ours: `video/scripts/holder-mosaic-music.mjs`, "Bead Wall", 112 BPM in E, a shower of glass beads as the holders land, a bell for the new holder, a thump for the drop.

## Render it again

From `video/`:

```
node scripts/holder-mosaic-music.mjs
npx remotion render src/index-holder-mosaic.tsx HolderMosaic ../brand/video/lumeo-holder-mosaic.mp4 --codec h264 --crf 10 --image-format=png --color-space=bt709 --concurrency=2
```
