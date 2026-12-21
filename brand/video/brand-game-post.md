# Brand game: one post

Video: `brand/video/lumeo-brand-game.mp4` (1920 x 1080, 60 fps, 25 s, with sound). Contact sheet: `lumeo-brand-game-sheet.jpg`.
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link and no CA in the main post. Both go in the first reply.

## Main post

```
People scroll past logos all day, so we made ours something you play.

It swings in front of a wall and you tap when it lines up with the opening cut in its shape. You get 40 seconds, and later walls add openings that are almost right.

Load your own brand and the walls and colors change to match. Write what the end screen says, copy one link, and anyone can play it on a phone.
```

## First reply

```
Play ours or make one from your logo: lumeo.technology/play

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Where it comes from

- All gameplay was recorded on the live lumeo.technology/play on 22 Dec 2026 with `video/scripts/record-brand-game.mjs`. A script played it, so the scores in the film are not a person's.
- The script steps the page's clock one film frame at a time. To land the walls on the beat, the game runs up to 13 % faster or slower between two walls, by 3 or 5 game steps a frame in place of 4 right after a hit.
- Brands in the film: the Lumeo sample, then the ready-made kits Signal, Neon, Midnight, Forest and, on the phone, Candy. The phone is a drawn frame around the page at 390 x 844, not a real device.
- The painted walls, the coin and the end card are drawn for the film. The contract chip in the site's header was hidden while recording.
- The music was written for the film by `video/scripts/brand-game-music.mjs` and is not the game's own sound. The breaks it plays are listed in `video/src/brand-game-beats.json`, which the picture uses too.

## Making it again

From `video/`. The takes go to `video/public/brand-game/`, which is not committed; their timings are in `video/src/brand-game-takes.json`.

```
node scripts/record-brand-game.mjs "<path to chrome>"
node scripts/brand-game-music.mjs
npx remotion render src/index-brand-game.tsx BrandGame ../brand/video/lumeo-brand-game.mp4 --config=remotion.site.config.js --codec h264 --crf 18 --image-format=png --color-space=bt709 --gl=angle --concurrency=4
```
