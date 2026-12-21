# Brand sound: one post

Video: `brand/video/lumeo-brand-sound.mp4` (1920 x 1080, 30 fps, 25 s, with sound). Contact sheet: `lumeo-brand-sound-sheet.jpg`.
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link and no CA in the main post. Both go in the first reply.

## Main post

```
What does your logo sound like?

Ours goes up and comes back down, because that's its shape. The outline of the logo is the melody, the main color sets the key and the font picks the instrument.

Pick your brand kit, press the logo and listen. If you like it, save it as a WAV or as a video with the sound already in it.
```

## First reply

```
Press play on yours: lumeo.technology/sound

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Where it comes from

- Recorded on the live lumeo.technology/sound on 21 Dec 2026 with `video/scripts/record-sound.mjs`. The takes and files stay in `video/public/sound/`, not committed; the script makes them again and saves their timings and notes to `video/src/sound-takes.json`.
- Every sound is a WAV the page saved, and there is no other music. The film is silent until the logo is pressed, on purpose.
- Lumeo is the sample kit, mood Bright, take 1: D F G F D in G minor, on glass mallets.
- Midnight is the ready-made kit saved as an own kit with its display font set to the text face, which makes it a felt piano: A B B (the middle one low) in B minor. As it ships, Midnight plays on glass mallets too.
- The logo pictures in the note scene, the two-brand scene and the end card are the MP4s the page saved. The film cuts the two or three seconds the page takes to compose a new kit, and speeds up the second the first press needs to wake the audio device.
- The turntable, the note names and the curve are drawn for the film. The note names and times are the site's own composer's.
- The CA was read from the live site's header chip on 21 Dec 2026.

## Changing the sound

The picture and the sound are rendered apart, so a new mix does not need a new picture. From `video/`:

1. Same notes, other WAVs: put them in `public/sound/files/` under the same names and run the last two commands below.
2. Another mood or take: add it to the recorder, for example `calm:2 bright:1` (Lumeo, then Midnight), and run all three. The notes drive the picture too.

```
npx remotion render src/index-brand-sound.tsx BrandSound out/sound-picture.mp4 --props='{"sound":false}' --muted --config=remotion.site.config.js --codec h264 --crf 17 --gl=angle --concurrency=3
npx remotion render src/index-brand-sound.tsx BrandSound out/sound-layer.wav --codec wav --config=remotion.site.config.js --gl=angle --concurrency=3
ffmpeg -i out/sound-picture.mp4 -i out/sound-layer.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -shortest ../brand/video/lumeo-brand-sound.mp4
```
