# Build log posts for X (tech-update series)

Product only: no token, no ticker, no contract address, no tokenomics. No emoji. "GPU nodes" with no provider name.
Never GpuNode. Nothing here is posted by a session; the owner posts.

The studio header shows a contract-address chip; the recorder (`video/scripts/record-buildlog.mjs`) leaves that one
chip out (display: none) and changes nothing else on the page.

Each video comes from `video/src/BuildLogs.ts` (template `video/src/BuildLog.tsx`), rendered to
`brand/video/lumeo-buildlog-N.mp4`. While a file name ends in `-DRAFT`, the video has a DRAFT stamp and a dashed slot
for what is still to record: do not post it. A post is final only after the tech session's `update-N-shipped.md`
exists and the missing parts are recorded on lumeo.technology.

Posting order: 1, 7, 8, 2, 9, 3, 10, 4, 5, 6.

## 7. Colors from your logo

Video: `lumeo-buildlog-7.mp4`, 19 s, 16:9. Ready to post. Recorded on lumeo.technology on 2026-12-08, after
`update-7-shipped.md`: an invented test mark (`video/scripts/test-mark.svg`, not a real brand) dropped on the logo tile,
"Colors from your logo" applied (contrast 14.6:1), the first visual in that palette (6/6 checks).

Post:

```
Build log #7: colors from your logo.

Drop your logo into Lumeo Studio. It proposes a brand kit from the logo's own colors, worked out on your device, and keeps the text readable.

One click to apply. Your first visual is already in your palette.

lumeo.technology/studio
```

## 8. Batch: a week in one ZIP

Video: `lumeo-buildlog-8.mp4`, 22 s, 16:9. Ready to post. Recorded on lumeo.technology on 2026-12-08, after
`update-8-shipped.md`: the sample kit, Post image 16:9, the seven true lines from the note, "7 of 7 pass every check",
one ZIP downloaded. The last section shows the seven PNGs from that ZIP (resized copies in `buildlog/b8-zip/`).

Post:

```
Build log #8: a week in one ZIP.

Paste one announcement per line. Lumeo Studio turns each line into an on-brand visual, runs the brand checks on every one, and gives you the whole week as one ZIP.

lumeo.technology/studio
```

Thread reply:

```
In the video: seven lines in, seven visuals out, 7 of 7 pass every check, one download.

Same brand kit on every visual. PNG or JPG, at 1x or 2x.
```
