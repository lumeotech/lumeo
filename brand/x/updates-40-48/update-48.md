# Update 48: formats beyond X

Still: `brand/x/updates-40-48/update-48-formats.png` (1920x1080). It shows one post in every channel size, taken from real
Studio exports ("All formats", then "Download all as ZIP"), and nothing in it is mocked up.

Video (use this one): `brand/video/lumeo-every-channel-v2.mp4` (16:9, 1920x1080, 40 s, original music). It is the same
story in the house style of the Hub and bio films, maps to the bio line "One brand, every visual", and uses Lumeo's own
kit with the sentence "Update 48: one post, every channel". The engine lays out every post live. Figures from the code on
12 Dec 2026: 13 formats, all passing (6/6, the logo mark 4/4), and the ZIP holds 13 PNGs plus receipts.json (14 files).
Stills: `brand/video/every-channel/`. Source: `video/src/EveryChannelFilm.tsx`, entry `video/src/index-every-channel.tsx`,
music `video/scripts/every-channel-music.mjs`. Render: `cd video && npx remotion render src/index-every-channel.tsx
EveryChannelFilm ../brand/video/lumeo-every-channel-v2.mp4 --codec h264 --crf 18 --config=remotion.site.config.js`

Earlier cut (replaced by v2): `brand/video/lumeo-update-48-every-channel.mp4` (33 s, no sound). It uses the pixel look on warm
paper, like the update 42 video. The site's layout engine draws every post in it live (Orbit sample post, Midnight kit),
so each size shows the real layout and check count. Chapters: a plain 4:5 crop next to Lumeo's own 4:5, one frame re-laid
for each channel with its safe area, every size with its checks going into one ZIP, then the mark with the URL and the CA.
Source: `video/src/Update48Pixel.tsx`, entry `video/src/index-48p.tsx`.
Render: `cd video && npx remotion render src/index-48p.tsx Update48Pixel ../brand/video/lumeo-update-48-every-channel.mp4 --codec h264 --crf 18 --config=remotion.site.config.js`

Post the video or the still with the main post, not both.

The rule for the post: no URL and no CA in the main post. Both go in the first reply. A person posts it.

## Main post (with the video or the still)

```
One post, every channel: Lumeo now exports for X, LinkedIn, Instagram, Farcaster, Discord and Telegram.
Each size gets its own layout inside that app's safe area and passes the same six checks.
Export all gives you one ZIP with every size.
```

## First reply

```
Try it in the studio: lumeo.technology/studio

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Sizes in this update

| Format | Size | Safe area note |
| --- | --- | --- |
| LinkedIn post | 1200 × 627 | feed image |
| Instagram portrait | 1080 × 1350 (4:5) | sides kept inside the 3:4 grid view |
| Farcaster embed | 1200 × 800 (3:2) | the ratio Farcaster requires for mini app embeds |
| Discord banner | 960 × 540 | top kept clear of the server name |
| Telegram post | 1280 × 720 | largest side Telegram keeps without recompressing |
