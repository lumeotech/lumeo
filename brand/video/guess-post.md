# Guess the logo: one post

Video: `brand/video/lumeo-guess.mp4` (1920 x 1080, 30 fps, 25 s, with sound).
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link and no CA in the main post. Both go in the first reply.

## Main post (270 characters)

```
Robinhood Chain has more than 180 project logos on Lumeo's Hub. Could you name five from the logo alone?

Our new daily game hides one a day, the same one for everyone. It starts as a bare shape, and each wrong guess shows more: its colors, then pieces of it. Six tries.
```

## First reply

```
Play today's: lumeo.technology/guess

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Where it comes from

- The page is recorded on the live lumeo.technology by `video/scripts/record-guess.mjs`, with the CA chip hidden. The recording browser's clock is set to the evening of 22 Dec 2026 UTC, so it plays day #1 (HyperDex). That puzzle was over before this post goes out; the film never gives away a live answer. If anyone asks why the film says day #1, that is why.
- The three misses (Minerva, Sigil, Pons) are ours, picked to show the steps. Everything else is the page as it ran: the shape, the colors, the blocks, a quarter of the parts, the right name, the copied grid and HyperDex's Hub page.
- HyperDex's page is not claimed. The film shows its "Unclaimed. Made by Lumeo from public data" banner, and is cropped above the page's market figures. Don't tag HyperDex.
- "180+" (film) and "more than 180" (post): 184 Robinhood Chain Hub pages had a logo in /api/map on 23 Dec 2026, and the number grows as pages are listed, so both stay true.
- The music is ours: `video/scripts/guess-music.mjs`, 120 BPM, a flap rattle on every cut and a low two-note "miss" on each wrong guess, on the page's own clock.

## Render it again

From `video/`, with the recordings in `public/rec/guess/`:

```
node scripts/guess-music.mjs
npx remotion render src/index-guess.tsx Guess ../brand/video/lumeo-guess.mp4 --config=remotion.site.config.js --gl=angle --image-format=png --color-space=bt709 --concurrency=2
```
