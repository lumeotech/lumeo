# Holo card: one post

Video: `brand/video/lumeo-holo.mp4` (1920 x 1080, 30 fps, 25 s, with sound).
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link and no CA in the main post. Both go in the first reply.

## Main post

```
A poster gets half a second in the feed. One that moves when you tilt it gets a second look.

Lumeo now prints your brand kit as a holo card: chrome logo, your font, your words. Tilt the phone and the foil changes color with the angle. Send the link and it tilts on theirs too.
```

## First reply

```
Make one from your kit: lumeo.technology/holo

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Where it comes from

- Every card in the film was recorded on the live lumeo.technology/holo on 22 Dec 2026 with `video/scripts/record-holo.mjs`, in a real Chrome drawing on the GPU, with the contract chip in the site's header hidden.
- The mouse is real input sent to the page. The arrow is drawn on top because a headless screenshot has none.
- The phone is a drawn frame around the page at 390 x 844, not a real device. The tilt readings were sent to the page's own handler by the script, after it tapped "Tilt with your phone" with the permission granted. The drawn phone leans by the same readings.
- Kits: the Lumeo sample (an own kit, opened through the maker's own full-screen link), then the ready-made Neon, Signal, Midnight and Forest.
- The coin, the foil bands at the cuts and the end card are drawn for the film. The music was written for it by `video/scripts/holo-music.mjs`.

## Making it again

From `video/`. The takes go to `video/public/holo/`, which is not committed; their marks are in `video/src/holo-takes.json`.

```
node scripts/record-holo.mjs "<path to chrome>"
node scripts/holo-music.mjs
npx remotion render src/index-holo.tsx Holo ../brand/video/lumeo-holo.mp4 --config=remotion.site.config.js --codec h264 --crf 18 --image-format=png --color-space=bt709 --gl=angle --concurrency=4
```
