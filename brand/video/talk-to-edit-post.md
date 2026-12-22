# Talk to edit: one post

Video: `brand/video/lumeo-talk-to-edit.mp4` (1920 x 1080, 30 fps, 25 s, with sound).
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link and no CA in the main post. Both go in the first reply.

## Main post

```
How much of design is hunting for the right menu?

Lumeo's editor now takes spoken edits. Hold M and say:
"make the headline bigger"
"move the logo to the top right"
"make it a story"

If a change would fail one of your brand checks, it's refused, and you're told which check.
```

## First reply

```
Try it on your own design: lumeo.technology/design

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Where it comes from

- Every take was recorded on the live lumeo.technology/design on 22 Dec 2026 with `video/scripts/record-talk-to-edit.mjs`, on the design the page opens with (the Lumeo sample kit, the Stack frame).
- The changes were typed into the voice box, not spoken: a headless browser has no microphone. Typed and spoken changes take the same path on the page. The words beside each take and the answers under them are the page's own, shortened; the refused move ("move the logo to the bottom left") was refused live.
- Typing plays 1.8 times faster than it was recorded. After "add a line", the editor zooms in to show the new line and the take zooms back out; that part plays 2.2 times faster.
- The coin, the lavender ground, the bars and the end card are drawn for the film. The contract chip in the site's header was hidden while recording.
- The music was written for the film by `video/scripts/talk-to-edit-music.mjs`. It reads the same timeline as the picture (`video/src/talk-to-edit-plan.ts`), so a tick plays for each typed key and a chime on the frame each answer lands.

## Making it again

From `video/`. The takes go to `video/public/talk-to-edit/`, which is not committed; their timings are in `video/src/talk-to-edit-plan.ts`.

```
node scripts/record-talk-to-edit.mjs "<playwright-core dir>" "<path to chrome>" "<path to ffmpeg>" public/talk-to-edit
node scripts/talk-to-edit-music.mjs
npx remotion render src/index-talk-to-edit.tsx TalkToEdit ../brand/video/lumeo-talk-to-edit.mp4 --config=remotion.site.config.js --codec h264 --crf 18 --image-format=png --color-space=bt709 --gl=angle --timeout=120000
```
