# GIFs and logo stickers: one post

Video: `brand/video/lumeo-gif-stickers.mp4` (1920 x 1080, 30 fps, 25 s). Contact sheet: `lumeo-gif-stickers-sheet.jpg`.
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link and no CA in the main post. Both go in the first reply.

## Main post

```
Drop your logo in a group chat and it lands as a still picture in a white box.

You can send it as a moving sticker now. Pick a motion in the Lumeo editor (it draws itself in, pulses, or turns in 3D chrome) and save a see-through clip sized for Telegram stickers.

Your animated designs save as GIFs too, and you see the file size before you hit save.
```

## First reply

```
Open the Export tab: lumeo.technology/design

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Where it comes from

- Recorded on the live lumeo.technology/design on 21 Dec 2026 with `video/scripts/record-gif-stickers.mjs`, in the Lumeo sample kit. The takes and files stay in `video/public/gif-stickers/`, not committed; the script makes them again and saves their timings and sizes to `video/src/gif-stickers-takes.json`.
- Every GIF and sticker that plays in the video is a file the site saved: the GIF is 800 x 450, 12 fps, 1.4 MB (the panel said "about 1.4 MB" first); the Holo sticker is a 512 x 512 see-through WebM of 245 KB. Telegram's limit for video stickers is 256 KB (core.telegram.org/stickers).
- The chat around them is drawn for the video. A sticker has not been uploaded to Telegram's @Stickers bot yet.
- Music: the ecosystem film's track (`audio/lumeo-ecosystem.wav`), an original one.
- The CA was read from the live site's header chip on 21 Dec 2026.

## Render

From `video/`, after the recorder:

    npx remotion render src/index-gif-stickers.tsx GifStickers ../brand/video/lumeo-gif-stickers.mp4 --config remotion.site.config.js --codec h264 --crf 18 --gl=angle --concurrency=4
