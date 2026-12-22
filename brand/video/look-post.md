# First look: one post

Video: `brand/video/lumeo-look.mp4` (1920 x 1080, 30 fps, 25 s, with sound). Contact sheet: `lumeo-look-sheet.jpg`.
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link and no CA in the main post. Both go in the first reply.

## Main post (263 characters)

```
A button can sit right there in your post and still be the fifth thing anyone looks at.

Lumeo's First look estimates where eyes go in a frame, in order. In the video the Join now button comes 5th. It suggests one fix, Design applies it, and the button comes 1st.
```

## First reply

```
Check yours before you post: lumeo.technology/look

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Where it comes from

- The page is recorded on the live lumeo.technology by `video/scripts/record-look.mjs`, with the CA chip hidden. It starts in /design with the sample frame, adds a "Join now" button by Talk to edit and gives it the kit's background color, so the frame has a buried button to find. That setup is ours; say so if anyone asks.
- Everything after that is the page as it ran: the order (headline, supporting line, logo, area 1, button), the verdict, the fix ("give it your text color"), Apply it in Design, and the second check with the button 1st. The end card is the PNG the page saved.
- The logo went from 3rd to 4th after the fix. The card says so, and the film shows it. Don't claim the fix helped everything.
- It is an estimate from contrast, color, type size, edges, faces and position, not eye tracking. Use "estimates" in replies, never "shows where people look".
- The music is ours: `video/scripts/look-music.mjs`, 120 BPM. Each numbered box the page reveals gets a ping on the page's own clock.

## Render it again

From `video/`, with the recordings in `public/look/`:

```
node scripts/look-music.mjs
npx remotion render src/index-look.tsx Look ../brand/video/lumeo-look.mp4 --config=remotion.site.config.js --gl=angle --image-format=png --color-space=bt709
```
