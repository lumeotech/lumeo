# Studio data cards: Self-reported vs read from the chain: one post

Video: `brand/video/lumeo-data-cards.mp4` (1920 x 1080, 30 fps, 25 s, with sound).
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link in the main post; it goes in the first reply. No CA anywhere: not in the film, the post or the reply. The tweet text was written by the owner's side; don't change it.

## Main post

```
Anyone can type any number into a card.

In Lumeo Studio, typed figures carry a Self-reported badge. Stats cards read the chain instead: a token's volume, transfers or active addresses over the last hour, with a QR that counts the same blocks again.
```

## First reply

```
lumeo.technology/studio
```

## Where it comes from

- The film is drawn, not recorded: a recorded Stats card would show a real token, and the film uses a made-up one (Fennel, $FNL). The cards are drawn as Studio builds them (`src/lib/cards.ts`, `src/lib/data-cards.ts`): the maker's mark, the kicker, the big figure, the line under it, the bars per block range with the second half brighter, the UTC footer, and the proof line. A typed Milestone gets the solid "Self-reported" pill with "Not checked onchain: typed by its maker" and no QR; the pill then runs through its fixed wording in other languages (`src/lib/card-languages.ts`: Spanish, Japanese, German). The Stats card gets "Checked on Robinhood Chain: lumeo.technology/chart · blocks …" and a QR.
- The QR is a real code for `https://lumeo.technology/chart`, drawn by the site's own encoder (`src/lib/qr.ts`). The phone shows /chart reading the same blocks again and matching the card.
- The token, the typed 8,200,000, the 4,812 transfers, the +12.4% and the block range are made up. No prices, no trading charts, no CA.
- The look is "cobalt desk": a lit cobalt ground with a fine dot grid, grain and a vignette; the cards and the form large in frame in glossy material with an edge light, a passing sheen, soft shadows and a reflection on the desk; a slow camera push with parallax between layers; and every cut a card flip (the frame turns edge-on and the next shot turns face up). The glossy 3D coin is the only 3D. The music is ours: `video/scripts/data-cards-music.mjs`, "Recount", 120 BPM in G, a key click per typed digit, a stamp for the badge, ticks while blocks are read and recounted, and a chord on the match.

## Render it again

From `video/`:

```
node scripts/data-cards-music.mjs
npx remotion render src/index-data-cards.tsx DataCards ../brand/video/lumeo-data-cards.mp4 --config=remotion.site.config.js --codec h264 --crf 10 --image-format=png --color-space=bt709 --gl=angle --concurrency=2
```
