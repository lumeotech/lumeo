# Rebrand all: one post

Video: `brand/video/lumeo-rebrand.mp4` (1920 x 1080, 30 fps, 25 s, with sound).
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link and no CA in the main post. Both go in the first reply.

## Main post

```
Most rebrands stop at the logo file. Every old post is still in the old colors.

Lumeo now moves all your saved designs to the new kit at once: colors by role, the new logo where the old one sat, the new font. Each is checked again, and the old versions stay for undo.
```

268 characters.

## First reply

```
Bring yours over: lumeo.technology/rebrand

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Where it comes from

- The page is recorded on the live lumeo.technology/rebrand by `video/scripts/record-rebrand.mjs`, with the CA chip hidden. A fresh browser gets one kit, "Orbit", and six designs made with it in /design. Then the kit is changed in place, the way a team does it in Studio, and /rebrand is filmed.
- The "Fix" and "Apply to all" presses, the check results and the "old versions kept" row are the page's own.
- The post in the picture scene is one of those six designs, exported as a PNG from /design. The "after" is the file /rebrand handed back. The note above it is the page's own text.
- The card is the "Old vs new card" PNG the page saved.
- The two grounds in the opening and on the end card are the two kits' grounds. The coin is the 3D Lumeo coin.
- The music is ours: `video/scripts/rebrand-music.mjs`, 120 BPM. Every cut is on a beat.

Don't say in replies that it reads words in a picture or sets them in the new font. A picture keeps its words in the old typeface, and the page says so.

## Render it again

From `video/`, with the recordings in `public/rebrand/`:

```
node scripts/rebrand-music.mjs
npx remotion render src/index-rebrand.tsx Rebrand out/lumeo-rebrand.mp4 --config=remotion.site.config.js --gl=angle --image-format=png --color-space=bt709 --codec h264 --crf 17 --audio-bitrate 256k
```
