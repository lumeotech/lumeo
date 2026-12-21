# Brand type: one post

Video: `brand/video/lumeo-brand-type.mp4` (1920 x 1080, 30 fps, 25 s, with sound). Contact sheet: `lumeo-brand-type-sheet.jpg`.
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link and no CA in the main post. Both go in the first reply.

## Main post

```
You paid for a logo nobody else has. Then you posted it next to the same font as every other brand.

Lumeo now draws a font from the logo itself. Round logo, round letters. A logo made of separate pieces gets a slit through every letter. Drag it bolder or wider, give it a name and download the file.

The big lines after the opening are set in fonts it made.
```

## First reply

```
Try it with your logo: lumeo.technology/type

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Where it comes from

- The page is recorded on the live lumeo.technology/type by `video/scripts/record-type.mjs`, with the CA chip hidden. The five logos are Lumeo's own and four of the site's sample kits.
- The reasons in the color bars are the page's own, shortened. Each one is set in the font the page made for that logo.
- "Lumeo Loud" is the file saved on screen. The window after it is Windows' own font viewer with that file open. The font was not installed for the shot.
- The letters the cuts go through, and the black letters on the end card, are outlines read from the saved files. The white letters in the opening are Arial.
- The music is ours: `video/scripts/type-music.mjs`, 120 BPM. Every cut is on a beat.

Do not say in replies that the font works in /design, or that it has accented letters.

## Render it again

From `video/`, with the recordings in `public/type/`:

```
node scripts/type-music.mjs
npx remotion render src/index-brand-type.tsx BrandType out/lumeo-brand-type.mp4 --config=remotion.site.config.js --codec h264 --crf 17 --audio-bitrate 256k --gl=angle
```
