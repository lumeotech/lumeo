# Collab: one post

Video: `brand/video/lumeo-collab.mp4` (1920 x 1080, 30 fps, 25 s, with sound).
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link and no CA in the main post. Both go in the first reply.

## Main post (265 characters)

```
Two projects announce a partnership. One posts a dark lockup, the other a pastel one, and neither logo looks right.

Now one team puts both brands into Lumeo, picks a lockup and sends the other team a link. Both get the same post in three sizes and a 6 second clip.
```

## First reply

```
Try it with your next partner: lumeo.technology/collab

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Where it comes from

- The page is recorded on the live lumeo.technology/collab by `video/scripts/record-collab.mjs`, with the CA chip hidden. Lumeo's side is the Lumeo sample kit. The partner, Forest, is the site's own Forest sample mark, added as a logo file with two colors, so no account or Hub is involved.
- The clip and the three posts in the "three sizes" scene are the files the page saved (the clip in Chrome coins, the posts in Tiles).
- "Their team" is a second, fresh browser that opened the link copied from the first one. Both windows in that scene are frames from the recordings.
- The music is ours: `video/scripts/collab-film-music.mjs`, 120 BPM. Every cut lands on a beat.
- The look: teal and magenta grounds meeting on a chrome seam; every cut is two halves sliding in from the top and bottom and locking on it.

There are no Hubs on the live site yet, so the film shows no verified mark. Do not say in replies that the film shows a verified Hub. A logo sent through the link is a small picture (up to 160 pixels wide); a side with a Hub keeps its full logo.

## Render it again

From `video/`, with the recordings in `public/rec/collab/`:

```
node scripts/collab-film-music.mjs
npx remotion render src/index-collab-film.tsx CollabFilm out/lumeo-collab.mp4 --config=remotion.site.config.js --gl=angle --image-format=png --color-space=bt709 --codec h264 --crf 17 --audio-bitrate 256k
```
