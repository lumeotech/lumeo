# Crew photos: one post

Video: `brand/video/lumeo-crew.mp4` (1920 x 1080, 30 fps, 25 s, with sound).
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link and no CA in the main post. Both go in the first reply.

## Main post

```
Five people, five profile pictures: one by a window, one in a dark bedroom, one against a brick wall. Side by side they look like strangers.

Now the lead sends one link, everyone takes a photo on their phone, and each comes back in the brand colors with the same ring and logo.
```

## First reply

```
Make your crew's: lumeo.technology/crew

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Where it comes from

- The five people are drawn (`video/scripts/crew-faces.js`) and made up: Ava, Kenji, Zara, Tom and Priya. No real person's face is in the film.
- The page is recorded on the live lumeo.technology/crew by `video/scripts/record-crew.mjs`, with the CA chip hidden. The lead's laptop picks the Ocean kit and names the crew; the phone opens the join link the page copied, and its camera is Kenji's drawn dark room fed in as a fake camera. The wall take drops the profile pictures the page saved.
- The five ringed pictures, the team wall and the team header on the end card are the files the page saved during the recording, not mock-ups.
- The music is ours: `video/scripts/crew-music.mjs`, 120 BPM. Every iris cut has a shutter on it, and the phone's countdown has its beeps.

If someone asks: the pictures are made in the browser and Lumeo stores no photos, names or crews. Each member sends their file to the lead themselves.

## Render it again

From `video/`, with the recordings in `public/crew/` (`node scripts/record-crew.mjs ...` makes them):

```
node scripts/crew-music.mjs
npx remotion render src/index-crew.tsx Crew out/lumeo-crew.mp4 --config=remotion.site.config.js --codec h264 --crf 17 --audio-bitrate 256k --gl=angle --image-format=png --color-space=bt709
```
