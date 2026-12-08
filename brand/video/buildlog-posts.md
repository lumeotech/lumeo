# Tech-update posts for X

No "Build log #N" anywhere: not in the videos, not in the posts. The title of the update carries the post.

Product only: no token, no ticker, no contract address, no tokenomics. No emoji. "GPU nodes" with no provider name.
Never GpuNode. Nothing here is posted by a session; the owner posts.

The studio header shows a contract-address chip; the recorder (`video/scripts/record-buildlog.mjs`) leaves that one
chip out (display: none) and changes nothing else on the page.

Each video comes from `video/src/BuildLogs.ts` (template `video/src/BuildLog.tsx`), rendered to
`brand/video/lumeo-buildlog-N.mp4`. While a file name ends in `-DRAFT`, the video has a DRAFT stamp and a dashed slot
for what is still to record: do not post it. A post is final only after the tech session's `update-N-shipped.md`
exists and the missing parts are recorded on lumeo.technology.

Posting order: 1, 7, 8, 2, 9, 3, 10, 4, 5, 6.

## 1. The AI art director is live

Video: `lumeo-buildlog-1.mp4`, 29 s, 16:9. Ready to post. Recorded on lumeo.technology on 2026-12-08, after
`update-1-shipped.md` (deploy b732211b): the brief from the note, three directions back in about 6 s ("2.0" and "40%"
kept), "Use this direction", the editor's "Review my design" (score 78, suggestions 6/6), Apply (header stays
"On brand"), and a request for neon green #39FF14 that the assistant turns down. Waits are sped up and the badge says
by how much. The AI's answers vary per run; the video shows this run. Replaces the Live AI video
(`lumeo-live-ai-16x9.mp4`), which was not recorded in production.

Post:

```
The AI art director is live in Lumeo Studio.

Write one rough line. Get three directions back, every number kept exactly as you wrote it.

Then the AI assistant reviews your design, suggests fixes, and stays inside your brand kit.

lumeo.technology/studio
```

Thread reply:

```
Recorded on lumeo.technology: one brief in, three directions out, a review whose suggestions each pass the brand checks, and a neon color the assistant turns down because it is not in the kit.

Answers vary per run.
```

## 7. Colors from your logo

Video: `lumeo-buildlog-7.mp4`, 19 s, 16:9. Ready to post. Recorded on lumeo.technology on 2026-12-08, after
`update-7-shipped.md`: an invented test mark (`video/scripts/test-mark.svg`, not a real brand) dropped on the logo tile,
"Colors from your logo" applied (contrast 14.6:1), the first visual in that palette (6/6 checks).

Post:

```
New in Lumeo Studio: colors from your logo.

Drop your logo in. It proposes a brand kit from the logo's own colors, worked out on your device, and keeps the text readable.

One click to apply. Your first visual is already in your palette.

lumeo.technology/studio
```

## 8. Batch: a week in one ZIP

Video: `lumeo-buildlog-8.mp4`, 22 s, 16:9. Ready to post. Recorded on lumeo.technology on 2026-12-08, after
`update-8-shipped.md`: the sample kit, Post image 16:9, the seven true lines from the note, "7 of 7 pass every check",
one ZIP downloaded. The last section shows the seven PNGs from that ZIP (resized copies in `buildlog/b8-zip/`).

Post:

```
A week of posts, one ZIP.

Paste one announcement per line. Lumeo Studio turns each line into an on-brand visual, runs the brand checks on every one, and gives you the whole week as one ZIP.

lumeo.technology/studio
```

Thread reply:

```
In the video: seven lines in, seven visuals out, 7 of 7 pass every check, one download.

Same brand kit on every visual. PNG or JPG, at 1x or 2x.
```

## 9. Six checks and Auto-fix

Video: `lumeo-buildlog-9.mp4`, 19 s, 16:9. Ready to post. Recorded on lumeo.technology on 2026-12-08, after
`update-9-shipped.md`: sample kit, Post image, "Six brand checks on every layout"; the headline dragged across the safe
area ("2 to fix": Text contrast and Safe area, each with its reason), then Auto-fix ("Fixed: every check passes", 6/6).

Post:

```
Six brand checks on every layout in Lumeo Studio: logo, clear space, color, contrast, safe area, text limits.

Break a rule and the editor tells you which one, and why. One click on Auto-fix puts it back on brand.

lumeo.technology/studio
```

## 10. Short video in the browser

Video: `lumeo-buildlog-10.mp4`, 20 s, 16:9. Ready to post. Recorded on lumeo.technology on 2026-12-08, after
`update-10-shipped.md`: Video, 5 s, Rise, Download video (about 7 s, "Downloaded 1600 × 900 MP4 · 5 s"); the second
section plays that exported MP4. The claim is only that the video is encoded in the browser, not that the site has no
server.

Post:

```
Short video, made in your browser.

In Lumeo Studio, pick Video, a length and an intro, then download. The MP4 is encoded in your browser, frame by frame, and every frame after the intro is the checked layout.

lumeo.technology/studio
```

## 3. API v1 public

Video: `lumeo-buildlog-3.mp4`, 24 s, 16:9. Ready to post. Recorded on lumeo.technology on 2026-12-08, after
`update-3-shipped.md`. The terminal is drawn as a page on lumeo.technology; the request in it is real: the /docs curl
block with a true Lumeo sentence in place of the docs' invented sample (200 OK, image/svg+xml, post-16x9-stack-3,
2.6 KB, 160 ms). The second section is that post.svg, opened as returned. The third is /docs#api with its Copy button.
No key on screen; keys are given by hand, so the post does not promise self-serve higher limits.

Post:

```
Lumeo API v1 is public.

One sentence in, an on-brand visual out, over HTTP: the same engine and the same six brand checks as the studio. No sign-up to try it.

Copy-paste request: lumeo.technology/docs
```

## 4. Ready-made kits

Video: `lumeo-buildlog-4.mp4`, 16:9. Ready to post. Recorded on lumeo.technology on 2026-12-08, after
`update-4-shipped.md`: one true sentence ("Five ready-made kits, one click each") through Midnight, Paper, Neon, Forest
and Signal, one click each; every kit showed "3 of 3 layouts pass". The kit marks are invented samples, not anyone's logo.

Post:

```
Five ready-made kits in Lumeo Studio: Midnight, Paper, Neon, Forest and Signal.

One click adds a kit, then make it yours: drop your logo, change any color. Each kit passes the six brand checks in every format.

lumeo.technology/studio
```

## 5. Agent v0: the agent drafts, you approve

Video: `lumeo-buildlog-5.mp4`, 16:9. Recorded on lumeo.technology on 2026-12-08, after `update-5-shipped.md`: a real past
burn transaction pasted into "Or read one past transaction"; the draft appeared in 1.6 s (BURN, block 132,269,773);
"Approve and use" put it in the studio, 3 of 3 layouts pass. No contract address on screen (the token field stays
empty); the transaction hash is typed. Owner's call before posting: the draft and the canvas show the token's name and
the burned amount as read from the chain ("91,435,455.49 LUMEO burned"). The post text names neither.
The agent has no AI model in v0 (a fixed sentence per event), so neither the video nor the post says a model wrote it.

Post:

```
Lumeo agent v0: an on-chain event becomes a draft.

A burn or mint of your token on Robinhood Chain lands in the studio's approval queue, with the figure copied from the chain. It never posts: a person approves it.

lumeo.technology/studio
```

## 6. Render receipts

Video: `lumeo-buildlog-6.mp4`, 16:9. Ready to post. Recorded on lumeo.technology on 2026-12-08, after
`update-6-shipped.md`: "Download PNG", the receipt card (SHA-256 55a0b63e…e69e536e, 6/6 checks), "Check a file" with the
same PNG ("Matches the receipt") and with a copy changed by one byte ("No receipt matches this file"). The terminal is
drawn as a page; the hash in it is the downloaded PNG's own SHA-256, computed from the file (what sha256sum prints), and
it matches the card. Receipts are hashes made in the browser: not on-chain, not signed.

Post:

```
Every download from Lumeo Studio now comes with a receipt.

The file's SHA-256, its layout and its six checks. Check a file in the browser or with sha256sum: change one byte and it no longer matches.

lumeo.technology/studio
```

## Draft: 2 (not live yet, do not post)

Not built yet: it waits on the owner's compute secrets and a team-only or public decision in the tech session. The
draft video (`lumeo-buildlog-2-DRAFT.mp4`) says "In the works · not live yet", carries a DRAFT stamp, and shows a
dashed slot for what to record once the tech session writes `update-2-shipped.md`. The only real footage is the
"before" half: today's drawn backgrounds on lumeo.technology (2026-12-08, sample kit, "Every visual, on brand").
Rewrite the post against what actually shipped before posting.

### 2. Real backgrounds on GPU nodes (draft)

```
Backgrounds in Lumeo Studio are now real renders, made on GPU nodes.

Same kit, same sentence: the placeholder gradient on the left, the real render on the right. Every result is signed and checked before it reaches your design.

lumeo.technology/studio
```
