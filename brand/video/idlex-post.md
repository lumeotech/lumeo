# Lumeo × Idlex: one post

Video: `brand/video/lumeo-idlex.mp4` (1920 x 1080, 30 fps, 25 s, with sound).
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link and no CA in the main post. Both go in the first reply. Idlex is named but not tagged.

## Main post (272 characters)

```
Where does an AI picture get drawn? Most tools never say.

Lumeo and Idlex are in a collab: our pictures are drawn on Idlex GPU nodes. Each job goes to a node, gets checked and is sealed on Robinhood Chain. A new page shows the live figures, and each one opens its source.
```

## First reply

```
See the figures: lumeo.technology/idlex

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Where it comes from

- The page shots were recorded on the live lumeo.technology/idlex on 23 Dec 2026 by `video/scripts/record-idlex.mjs`, in a real Chrome, with the CA chip in the site's header hidden and the page's one-minute refresh turned off so the figures hold still. The figures are the ones the page showed then: Lumeo's own API, Idlex's status route and the dated onchain read the page links to.
- Idlex reported its network as "degraded" while the takes were made, so the page's calm amber line ("some background work running behind") is in the film. That is the page working as built.
- The proof shot is zoomed and faded at the bottom, so it ends above the "what holders and node owners get" cards. No amounts, payouts or pool figures are in the film or the post.
- The phone is a drawn frame around the page at 390 x 844, not a real device.
- The coin, the bucket-by-bucket cuts and the end card are drawn for the film. The music is ours: `video/scripts/idlex-music.mjs`, 120 BPM in A minor, a rising cascade of clicks on every cut.

## Render it again

From `video/`, with the takes in `public/idlex/` (`node scripts/record-idlex.mjs` records them again):

```
node scripts/idlex-music.mjs
npx remotion render src/index-idlex-collab.tsx IdlexCollab ../brand/video/lumeo-idlex.mp4 --config=remotion.site.config.js --codec h264 --crf 18 --image-format=png --color-space=bt709 --gl=angle --concurrency=2
```
