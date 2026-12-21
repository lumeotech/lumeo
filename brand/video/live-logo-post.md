# Play your logo a song (/live): the post

Video: `brand/video/lumeo-live-logo.mp4` (1920 x 1080, 60 fps, 25 s, with sound). Contact sheet: `lumeo-live-logo-sheet.jpg`.
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link and no CA in the main post. Both go in the first reply.

## Main post

```
Why does a logo sit still when the music starts?

Drop a track into Lumeo and yours moves to it. In one scene the bass rolls through chrome, in another every column of tiles jumps to its own pitch. There are five, all in your brand's colors.

You can save it as a 1080p MP4 with the song in it. The one playing here is our own demo track.
```

## First reply

```
Try it with your own song or the mic, no sign-up: lumeo.technology/live

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Where it comes from

- Recorded on the live lumeo.technology/live on 21 Dec 2026 with `video/scripts/record-live-logo.mjs`. The takes stay in `video/public/live-logo/`, not committed; the script makes them again.
- The full-frame scenes, the five brands and the three shapes are 13 MP4s the page saved itself with Save MP4. The two views of the page are real-time takes.
- The soundtrack is one stretch of the page's demo track (`src/lib/live/demo.ts`), written by our own code. Each clip plays at its own place in that song.
- The brands are Lumeo's ready-made sample kits.
- Tried on the live site as well: a song from a file, the mic (Chrome's test microphone, not a real room) and a mic recording. The sound was not uploaded.
- Not tried: a real microphone, real phones, Safari, Firefox, a 60 s video.
- The CA is the one on the live site.
