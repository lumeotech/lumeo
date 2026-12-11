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

Every video is 16:9 (owner, 2026-12-08: never 1:1).

Posting order: 1, 7, 8, 9, 3, 10, 4, 5, 6, 11, 12, 13, 16, 17 + 18 + 19, 20 + 23, then 21, 24 and 22 one at a time (the owner chose single posts over the thread), then 25, then 26, 27, 27b, 28 and 30, and 29 once the Telegram bot is switched on, then 35 once it is deployed. Update 2 is paused by the owner: no post.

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

Video: `lumeo-buildlog-5.mp4`, 16:9. Ready to post. Recorded on lumeo.technology on 2026-12-08, after
`update-5-shipped.md`: a real past burn transaction pasted into "Or read one past transaction"; the draft appeared in
1.6 s (BURN, block 132,269,773); "Approve and use" put it in the studio, 3 of 3 layouts pass. No contract address on
screen (the token field stays empty); the transaction hash is typed. The draft and the canvas show the token's name and
the burned amount as read from the chain ("91,435,455.49 LUMEO burned"); the owner OK'd that on 2026-12-08. The post
text names neither.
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

## 11. Agent v1: written three ways, the figure stays

Video: `lumeo-buildlog-11.mp4`, 26 s, 16:9. Ready to post. Recorded on lumeo.technology on 2026-12-08, after
`update-11-shipped.md`: the same real past burn as update 5 pasted into "Or read one past transaction", "Write it 3 ways
for Post image" (about 11 s for the AI, shown at 3x and the badge says so), the options under "AI options · each kept
only because it carries 91,435,455.49 exactly" (this run kept two; the guard drops some), "Approve and use" on the
first option, 3 of 3 layouts pass. The options differ per run; the badge says so and the post promises no wording.
The draft, the options and the canvas show the token's name and the burned amount as read from the chain; the owner
OK'd that on 2026-12-08, as for 5. The post text names neither. The AI provider is not named.

Post:

```
Lumeo agent v1: the AI writes each on-chain draft three ways.

A burn or mint of your token becomes up to three options, each a sentence for the visual and a post for X. The server reads the figure from Robinhood Chain again, and any option that changes it is dropped.

You pick one and approve it. Lumeo never posts.

lumeo.technology/studio
```

## 12. API v1: a transaction hash in, a visual out

Video: `lumeo-buildlog-12.mp4`, 21 s, 16:9. Ready to post. Recorded on lumeo.technology on 2026-12-08, after
`update-12-shipped.md`. The terminal is drawn as a page on lumeo.technology; the request in it is real (the command
from the tech note, format post-16x9, kit midnight), and the three lines under it are the x-lumeo headers of that
answer, as `grep -i "^x-lumeo"` prints them (burn 91435455.491427345059578471, layout post-16x9-stack-3). The second
section is that burn.svg, opened as returned. The tx hash is on screen; no contract address. The visual shows the
token's name and the burned amount from the chain; the owner OK'd that on 2026-12-08, as for 5 and 11.

Post:

```
Lumeo API v1 now takes a transaction hash.

Send a tx from Robinhood Chain and its burn or mint comes back as an on-brand visual, laid out in your kit. The figure is cut to two decimals, never rounded up.

One request: lumeo.technology/docs
```

## 13. Proof links and an open playground

Video: `lumeo-update-13.mp4`, about 27 s, 16:9 (render with `--gl=angle`). Ready to post. Opens on the flat hook
"Graphics can lie. The chain can't." over three.js blocks (frame 0 complete), then recordings made on lumeo.technology
on 2026-12-08, after `update-13-shipped.md`: /try "Try an example" (the real burn of update 5), "What the chain says",
the visual in Midnight, Paper, Neon, "Download PNG" and its receipt; then the proof link opened in a clean browser with
no wallet, the PNG and its .receipt.json dropped in: "File matches the receipt byte for byte". The contract address is
hidden by the recorder; the tx hash is on screen. Token name and amount from the chain: owner OK'd, as for 5, 11, 12.
The post does not say images are signed or on-chain, and does not say a copy saved from X matches.

Post:

```
Graphics can lie. The chain can't.

Lumeo now has an open playground: paste any Robinhood Chain transaction and its burn or mint comes back as an on-brand visual. No account, no wallet.

Every visual made from a transaction carries a proof link. Open it and the figure is read from the chain again.

Checked on Robinhood Chain: https://lumeo.technology/p/0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13
```

## Home page: the 3D hero

Video: `lumeo-hero-3d.mp4`, about 23 s, 16:9 (render with `--gl=angle`). Ready to post. Opens on the flat hook
"Our home page just went 3D." over three.js blocks (frame 0 complete), then the recording `hero.mp4` made on
lumeo.technology on 2026-12-08 at 1920x1080 after `hero-3d-shipped.md` (deploy 915b699f): the fresh load (cards
spreading out, sunbursts popping, the stroke under "Ev"), a slow pointer loop for the parallax, the hover lift on
"Release notes", a scroll that turns the ring and back. WebGL paints about 10 frames a second in the recorder, so the
page clock ran at a third of real time and the clip plays at 3x: the video shows page time at real speed. Both
contract-address chips (header, hero) are hidden by the recorder; no ticker. The cards are Lumeo's own sample visuals,
not user posts or renders, and the post does not say otherwise. It ends on a teaser (owner, 2026-12-08): "Next: more 3D
in Lumeo.", "In the works · not live yet", over a three.js cube of blocks. No 3D feature is named: none is planned in
writing yet, so neither the video nor the post says what it will be.

Post:

```
Our home page just went 3D.

Six visuals made with Lumeo's own kit turn in a ring around "One brand. Every visual." Hover a card and it lifts; scroll and the ring turns; click one and the studio opens.

Built with three.js. Best on desktop.

More 3D is coming to Lumeo. Not live yet.

lumeo.technology
```

## Lumeo Design: a design editor that keeps you on brand

Video: `lumeo-design.mp4`, about 31 s, 16:9 (render with `--gl=angle`). Ready to post. Opens on the flat hook
"Design freely. Stay on brand." over three.js blocks (frame 0 complete), then the recording `design.mp4` made on
lumeo.technology/design on 2026-12-09 in a fresh browser with the "Lumeo sample" kit: the starter frame at 6/6, the
headline dragged out of the safe area (4/6, Auto-fix appears), Auto-fix (6/6), the kit switched to Neon and Paper
(everything recolors), "Make this frame in every X format" (Square post, Story, X banner, Link preview, all 6/6),
Export > 3D video; the last section plays that 3D video as it was downloaded. No token figures, no contract address,
no transaction read ("From a transaction" is not in the video). The post does not say designs are signed on-chain.

Post:

```
Lumeo Design is live: a design editor that keeps you on brand.

Every frame is checked against your kit as you work. Drag a headline out of the safe area and the check fails; one click on Auto-fix puts it back. Switch the kit and every frame recolors. One frame becomes every X format, each re-checked.

Export as PNG, SVG, video or a 3D video, made in the browser. No sign-in.

lumeo.technology/design
```

## 16. /check catches a doctored screenshot

Video: `lumeo-update-16.mp4`, about 26 s, 16:9 (render with `--gl=angle`). Ready to post. Opens on the flat hook
"Fake the figure. Lumeo catches it." over three.js blocks (frame 0 complete), then the recording `b16-check.mp4` made on
lumeo.technology/check on 2026-12-09 in a clean browser, no wallet, after `update-16-shipped.md`: the headline "The
image checks itself.", "Check a doctored one" (the example burn with one digit changed and the real code kept; the
chain read is sped up 1.8x), the red verdict "The image reads 97,435,455.49, but the chain says 91,435,455.49" with the
red box on the figure, then "Check a real one" and the green "it matches the chain". Token name and amount from the
chain: owner OK'd, as for 5, 11, 12, 13. The end card shows the contract address as a chip (owner asked on 2026-12-09:
"tampilkan CA kita juga"); the recording still hides it. The post ends with the CA (owner, 2026-12-09). The post does not say the image is verified or signed
on-chain, and does not say the check can never be wrong.

Post:

```
Someone changes one digit on a burn screenshot. Lumeo now catches it.

Drop any screenshot on lumeo.technology/check. The page finds the proof code, reads that transaction from Robinhood Chain, then reads the figure printed on the image and compares the two. One digit off and it says so, with the figure outlined.

Read in your browser. No account, no wallet.

lumeo.technology/check
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## 17 + 18 + 19. Kit library, brand audit, post text

Video: `lumeo-update-kits-audit.mp4`, about 53 s, 16:9 (render with `--gl=angle`, composition `UpdateKits`). Ready to
post. Opens on the flat hook "Every client's kit. Every post on brand." over three.js blocks (frame 0 complete), then
three recordings made on lumeo.technology on 2026-12-09 in a clean browser: `b18-kits.mp4` (/studio: Midnight, Neon and
Paper added in one click each, the kit library opened with the 5/5 badges and Import kits / Export library, Neon
picked) and `b17-audit.mp4` (/audit against Midnight: "Audit two examples", the kit-made post 6/6, the other 1/5 with
a reason for each failed check, then "Fix it in /design" opens it remade with the kit, 6/6) and `b19-captions.mp4` (/studio: the alt text is
there at once, "Write 3 captions" gives the news, why it matters and an invitation, each with Copy). The end card shows the
contract address as a chip; the recordings hide it. The post does not say the audit is never wrong (the page calls it
an estimate from the pixels).

Post:

```
Three updates to Lumeo today.

Kit library: one kit per client, switched in one click.

Brand audit: drop your old posts, see what misses your kit and why, then fix it in one click. Nothing is uploaded.

Post text: alt text for every passing visual, three captions for X in one click.

lumeo.technology/audit
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## 20 + 23. Preview on X, Verified by Lumeo badge

Video: `lumeo-update-preview-badge.mp4`, 16:9 (render with `--gl=angle`, composition `UpdatePreviewBadge`). Opens on
the flat hook "See it the way X will. Prove it on your site." over three.js blocks (frame 0 complete), then four
recordings made on lumeo.technology on 2026-12-09 in a clean browser: `b20-studio.mp4` (/studio: the preview under
the result, Light and Dark, Story with Whole image, Link preview, X banner), `b20-warn.mp4` (/design: the opening
frame's supporting line sits under X's ALT label, the larger preview names it, the line is moved and the preview clears),
`b23-badge.mp4` (the example proof page framed from "Put the proof on your site" down, so the token row stays out:
Light and Dark, HTML / Image / Markdown, Copy) and `b23-site.mp4` (the copied HTML snippet in the footer of a plain
"Your project" page). The end card shows the contract address as a chip; the recordings hide it. Never "exactly like
X": the panel calls it an estimate. The badge opens the proof read from the chain; it does not verify anything itself.

Post:

```
Two updates to Lumeo.

Preview on X: see your visual the way X shows it, dark or light, before you post. Lumeo names any text the feed crops or covers.

Verified by Lumeo: every proof page now has a badge for your own site that opens the proof on the chain.

lumeo.technology/studio
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Thread: 21 + 24 + 22 (content calendar, languages, chart from the chain)

Owner, 2026-12-09: this batch goes out as a thread on X, not as one post. Live on lumeo.technology since 2026-12-09
(tech session: update-21-shipped.md, update-24-shipped.md, update-22-shipped.md). Ready to post. Every visual is 16:9
(1920x1080) and opens on a flat title that is complete at frame 0. Only the last tweet carries the CA (text and card).
Render with `--gl=angle` (compositions in `video/src/Thread2124.tsx`).

| Tweet | Visual | Composition |
| --- | --- | --- |
| 1. Hook | `lumeo-thread-hook.mp4`: one short cut of each update | `ThreadHook` |
| 2. Update 21 | `lumeo-thread-calendar.mp4`: Studio Batch to a week in Design, one frame per day, the week as a ZIP | `ThreadWeek` |
| 3. Update 24 | `lumeo-thread-languages.mp4`: Translate with AI (ID, ES, DE), three language frames, each 6/6 | `ThreadLang` |
| 4. Update 22 | `lumeo-thread-chart.mp4`: Try WETH (transfers, last 15 minutes), the card with its QR, the /chart page with the same figure | `ThreadChart` |
| 5. Link + CA | `lumeo-thread-end.png`: end card with the CA chip | `ThreadEnd` (still, frame 185) |

Recordings (lumeo.technology, 2026-12-09, clean browser, `video/scripts/record-buildlog.mjs` clips `b21-week`,
`b24-lang`, `b22-chart`, `b22-page`; sources in `brand/video/buildlog/`). The week ZIP held a folder per day
(2026-12-14-mon/01-post-image.png …, the Wednesday story as 01-story.png) and week.csv. WETH is the only token on
screen; never "holders" (it is transfers, volume or active addresses); no burn content.

1/ (with `lumeo-thread-hook.mp4`)

```
Three updates to Lumeo:

Plan a week of posts in one go.
Make one visual in every language you post in.
Chart a token's activity straight from the chain.
```

2/ (with `lumeo-thread-calendar.mp4`)

```
Content calendar: paste a week of posts in the studio and Lumeo Design lays out one frame per day, each checked against your brand kit. Export the week as one ZIP, a folder per day.
```

3/ (with `lumeo-thread-languages.mp4`)

```
Languages: translate a visual with AI in one click and get a frame per language. Each one is checked again, figures stay exactly as on the original, and longer words step down in size to fit.
```

4/ (with `lumeo-thread-chart.mp4`)

```
Chart from the chain: transfers, volume or active addresses of a token, read in your browser and counted exactly. The card's QR opens a page that reads the same blocks again.
```

5/ (with `lumeo-thread-end.png`)

```
Try it: lumeo.technology/design
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## 21, 24, 22 one at a time (instead of the thread)

Owner, 2026-12-09: post these three videos one at a time, not as a thread. Same recordings and edits as the thread
videos; each end card also carries the CA as a chip (compositions `SoloWeek`, `SoloLang`, `SoloChart` in
`video/src/Thread2124.tsx`). The hook video and the end still are not used. Order: 21, 24, 22.

21. Content calendar (with `lumeo-update-calendar.mp4`)

```
Content calendar in Lumeo.

Paste a week of posts in the studio and Lumeo Design lays out one frame per day, each checked against your brand kit. Export the week as one ZIP, a folder per day.

lumeo.technology/design
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

24. Languages (with `lumeo-update-languages.mp4`)

```
One visual, every language you post in.

Translate a visual with AI in one click and get a frame per language. Each one is checked again, figures stay exactly as on the original, and longer words step down in size to fit.

lumeo.technology/design
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

22. Chart from the chain (with `lumeo-update-chart.mp4`)

```
Chart from the chain in Lumeo.

Transfers, volume or active addresses of a token, read in your browser and counted exactly. The card's QR opens a page that reads the same blocks again.

lumeo.technology/design
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## 25. Lumeo as an app

Live on lumeo.technology since 2026-12-09 (tech session: update-25-shipped.md). Video `lumeo-update-25-app.mp4`
(composition `Update25`), 16:9, CA as a chip on the end card. Screen capture on Windows in a clean Chrome profile,
because Chrome's install dialog and the taskbar menu are not part of the page: Install in the header, Chrome's dialog
with the app's screenshots, Install, the app in its own window, right-click on the taskbar icon (Studio, Design, Check
an image), Design opens. Every other taskbar item is blurred; the header's CA is hidden in the recording; the test app
was uninstalled afterwards. It is a web app, not a native installer: never call it a download.

```
Lumeo is now an app.

Install it from the browser in two clicks and it opens in its own window, with Studio, Design and Check a right-click away on the taskbar. Works in Chrome and Edge, through Safari on a Mac, and on your phone's home screen.

lumeo.technology/studio
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Demo v2: what Lumeo is for (post this one, with the text of the demo below)

The owner's note on 2026-12-10: the first demo looked too basic. Video `lumeo-demo-v2.mp4` (composition `Demo2`, entry
src/index-demo2.tsx, render with --gl=angle), 16:9, about 64 s. Same message order and the same post text as the demo
below (post and first reply unchanged: everything the text names is still shown).

- Frame 0 is a 3D wall of real Studio exports in motion (Studio's own example sentences in five kits and five
  backgrounds); the chrome burst lands on it at 2 s with "Every post, on brand."
- Motion graphics between the recordings: the Neon kit's logo, four colors and two typefaces assemble into a visual,
  the same news flips through five kits, one visual morphs across X formats, the six checks tick in to 6/6, three rows
  of real exports in every shape, and the proof QR draws itself, is scanned, and the figure locks.
- Recordings sit in a tilted 3D window with a reflection; the camera pushes in until UI text is 28 px or more and a
  ring dims everything but the control or result. The /check shots skip the reading wait.
- Proof stays a WETH mint, never a burn, with the recipient blurred on /p; the CA shows only on the end card.
- Sound: UI sounds only (clicks, key taps, ticks, whooshes, a scan, a lock, a low hit when the burst lands),
  synthesized for the video, no music. Cut to 120 BPM (one beat = 15 frames at 30 fps), 128 beats = 64 s, so a
  royalty-free track at 120 BPM, at least 64 s long, with a downbeat on frame 0 lines up: the burst lands on beat 5
  (2.0 s) and the end card on beat 119 (59.0 s).

## Demo: what Lumeo is for (cinematic, replaced by v2 above; its post text is the one to use)

The owner's direction on 2026-12-10: the "what Lumeo is for" video as a calm, premium product demo, kept colorful, with a
post in a plain demo voice. Video `lumeo-demo.mp4` (composition `Demo`, entry src/index-demo.tsx, render with
--gl=angle), 16:9. Near-black ground, a chrome 3D burst with a slow sunset light sweep on the open and the close, serif
titles (Instrument Serif) with italic sublines, mono chips, real recordings in a dark floating window, and one serif
italic subtitle per shot. Core first: the kit, the kit library, one sentence, the AI art director's three directions,
every X format, six checks, Auto-fix in Design. Then the proof layer: a Robinhood Chain transaction (the WETH mint of
the explainer, never a burn), the exact figure and proof QR, /p reading it again, and /check passing the honest image
and catching a copy with one digit changed (0.23 made 0.83, the real QR kept; the copy was made for the demo and never
posted). Then where it runs (the desktop app, 3D video from Design), one line "Coming next: what you ship becomes a post
on its own", and the end card with the link and the CA chip. Recorded on lumeo.technology on 2026-12-10; the kit
library, Auto-fix, the taskbar and the 3D export reuse the recordings of updates 18, 9, 25 and the Design update.
This replaces the light explainer below for posting.

Post:

```
Lumeo is a brand studio for teams that post every day.

In this demo, a project locks its logo, colors and type once, writes one sentence about its news, and Lumeo's AI art director answers with three directions, laid out for every X format, each passing six brand checks before export. When the news is onchain, a pasted Robinhood Chain transaction becomes a visual with the exact figure and a proof QR. Anyone who scans it sees the transaction read again, and a copy with one digit changed is caught on /check.

Get started at lumeo.technology/studio
```

First reply:

```
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Explainer: what Lumeo is for (light version, replaced by the demo above)

For people who still don't get what Lumeo does. Video `lumeo-what-it-is-for.mp4` (composition `Explainer`, entry
src/index-explain.tsx), 38.6 s, 16:9, light ad look, CA chip on the end card only. Frame 0 is the hook ("You ship
every day. Nobody sees it."). Recorded on lumeo.technology on 2026-12-10: the kit and one sentence in Studio, a
transaction on /try and its proof page /p. The transaction is a WETH mint on Robinhood Chain (someone wrapping ETH,
0.23 WETH, block 134,286,745), never a burn; the recipient's address is blurred on the proof page. Where it runs today:
Studio, Design, the desktop app, /check. No Hub, Remix, Autopilot or bot in this one.

The main post leads with the hook and carries no link (X shows fewer people posts with links); the link and the CA go
in the first reply, posted right after.

Post:

```
You ship every day. Nobody sees it.

Lumeo turns what you ship into on-brand posts. Lock your brand once, say what happened or paste a transaction, and get a visual that passes six brand checks, with a proof QR anyone can check against the chain.

For crypto projects and builders who post every day.
```

First reply:

```
Runs in your browser: lumeo.technology/studio

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## 26 to 30: Hub, Build Record, Remix, Telegram, Autopilot (one video each)

Live on lumeo.technology since 2026-12-09 (Worker d72ed7cd; tech session: updates-26-29-report.md). One 16:9 video per
update in the light ad look (src/Updates2630.tsx, entry src/index-2630.tsx), CA as a chip on each end card.
- 26 and 29 were recorded on lumeo.technology (homepage, /use-cases, Studio, /v).
- 27, 27b, 28 and 30 need a Hub, and no project has published one yet, so they were recorded on the demo Hub of a local
  preview of the same code (Orbit (demo), reading vercel/next.js for its Build Record). Every such section says
  "Demo Hub · local preview of lumeo.technology" in its badge.
- 29: the bot is not switched on yet (its secrets are not set), so the video shows /v, the page a bot reply opens, and
  no bot chat. Post 29 only after the bot answers on Telegram, and add its @username to the post.
- No transaction is shown: the only sample transaction on the site is a burn.

### 26. What Lumeo is for, and eight use cases
Video `lumeo-update-26-use-cases.mp4`.

```
Lumeo now says what it's for: lock your brand, say what happened or paste a transaction, and post an on-brand visual with proof.

Plus eight ready use cases, each one click away in Studio.

lumeo.technology/use-cases
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

### 27. The Hub, one official brand page
Video `lumeo-update-27-hub.mp4`.

```
Every project can now have one official brand page on Lumeo: logo files, colors and type, posts checked against the chain, and a Verified badge for your site.

Only whoever controls your domain can publish it, so a fake Hub can't exist.

lumeo.technology/hub
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

### 27b. Build Record
Video `lumeo-update-27b-build-record.mp4`.

```
Your Hub now keeps a Build Record: the releases, commits and contracts your project ships, read from GitHub and the chain, each linked to its source.

Every ship gets its own page with an on-brand post, a QR, and the PNG with its receipt.

lumeo.technology/hub
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

### 28. Community remix
Video `lumeo-update-28-remix.mp4`.

```
Hubs on Lumeo now take community remixes: your community makes posts and memes with the project's locked kit, every one passes the six brand checks, and the team approves what shows, with credit to who made it.

lumeo.technology/hub
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

### 29. Telegram (post once the bot is on)
Video `lumeo-update-29-telegram.mp4`.

```
Lumeo is on Telegram: send a sentence or a Robinhood Chain transaction and get an on-brand visual, checked, with its caption, and a proof QR when it came from the chain. /kit uses your project's Hub kit.

lumeo.technology
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

### 30. Autopilot, drafts only
Video `lumeo-update-30-autopilot.mp4`.

```
Autopilot is here: when your project ships, Lumeo drafts the post in your brand kit, with its exact source. You review it, edit it in Design and post it yourself.

Nothing goes out without you.

lumeo.technology/hub
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## 31 to 33: Card types (one video)

Live on lumeo.technology. One 16:9 video for all three updates in the light ad look (src/Updates3133.tsx, entry
src/index-3133.tsx), CA as a chip on the end card. Recorded on lumeo.technology/studio with
scripts/record-cards.mjs; the site header (with its CA chip) is left out of the recordings.
- 31: PnL card with the example numbers typed in, the 16:9 post, Square and 9:16 story formats, and the six checks.
  Typed numbers say "Not checked onchain" on the card.
- 32: Stats card read from the chain (Use WETH as an example, last 15 minutes) with its proof QR, then a Countdown card.
  The Leaderboard is not in the video: with the WETH example it read "No wallet received this token in that window".
- 33: the Style section (glass or solid panel, grain, ticker tape, a badge, the 3D logo, Aurora, Grid and Halftone
  backgrounds), then the Partnership card.

Video `lumeo-update-cards.mp4`.

```
Every card you post, on brand.

Lumeo Studio now has 8 card types: Announcement, PnL, Milestone, Stats, Recap, Leaderboard, Countdown and Partnership. Pick one and your logo, colors and type are already on it, in a post, square or story.

Stats and PnL can be read from the chain, with a QR anyone can scan to check them. Typed numbers say so on the card. Every layout passes six brand checks before you can download it.

lumeo.technology/studio
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## 34. Languages, wider

Extends update 24. Picked by the owner on 2026-12-10 after an X reply praised "keeping the original figures intact
while adapting text size and layout for each language". Video `lumeo-update-34-languages.mp4` (16:9, light ad look,
CA as a chip on the end card).

```
Your posts now go out in 14 languages, Japanese, Korean, Chinese, Hindi, Thai and Arabic included.

Each script gets a matching typeface next to your brand's, Arabic reads right to left, and figures stay exactly as on the original. Make every language from Studio in one step and download them as one ZIP.

lumeo.technology/studio
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## 35. On brand, with proof (on every Hub)

Picked by the owner after a reply on X said consistent visuals plus verifiable evidence build lasting trust. Brand studio
first, then proof. Not live yet: post it only after the owner has deployed update 35. One 16:9 video in the light ad look
(src/Update35.tsx, entry src/index-35.tsx), CA as a chip on the end card.
- No project has published a Hub yet, so it was recorded on the demo Hub of a local preview of the same code, and every
  section's badge says "Demo Hub · local preview of lumeo.technology". Its posts are real WETH mints on Robinhood Chain
  (never a burn), added through the Hub's own API, so the figures were read from the chain.
- The panel shows two counts in plain words, never a "trust score": posts on brand (Design's six checks on every post,
  the check that fails most, the last 30 days) and posts with proof (each links to its /p page; Lumeo's example burn
  never counts). Share it as a PNG or SVG, or embed it.

### 35. On brand, with proof
Video `lumeo-update-35-on-brand.mp4`.

```
Every Hub on Lumeo now opens with two counts: how many of the project's posts are on brand, and how many carry proof.

On brand means the post passes the six checks in its kit. The card shows which check fails most and the last 30 days. With proof means its figure was checked on Robinhood Chain, and each one links to its proof page.

Two counts you can check post by post, not a score. Share the card or embed it on your site.

lumeo.technology/hub
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## 36. What is Lumeo

Picked by the owner ("mempermudah orang memahami apa itu Lumeo"). Live since 2026-12-11 (Worker version efa51fcb, from
origin/main 0bf609a). One 16:9 video in the light ad look (src/Update36.tsx, entry src/index-36.tsx), 41 s, CA as a
chip on the end card. Recorded on lumeo.technology with scripts/record-update36.mjs; the header's CA chip is hidden.
- Home: the hero's one-line answer, the "What is Lumeo" section (the same three posts in three ready-made kits and in
  one kit, real engine output) and the five words it explains.
- Studio: a fresh visitor does the first-run guide (upload a logo, write one sentence, download a checked PNG) and each
  step ticks on camera.

### 36. What is Lumeo
Video `lumeo-update-36-what-is-lumeo.mp4`.

```
What is Lumeo? The site now answers in one line: a brand studio for teams that post every day.

Set your logo, colors and type once. Write what happened in one sentence. Download a post in your brand that passed six checks first. When the news is onchain, the figure comes from Robinhood Chain with a QR to its proof.

The home page now shows the same three posts made with three different kits and with one kit, and explains the five words the site uses. Studio walks first-time visitors through the three steps.

lumeo.technology/studio
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Community designs (update number to be set by the owner)

Asked for by the owner ("update community, dimana design2 community bisa diambil"). Live since 2026-12-11 (Worker
version f760266b, from origin/main 5cb4e80). One 16:9 video in the light ad look (src/Community.tsx, entry
src/index-community.tsx), CA as a chip on the end card. Recorded on lumeo.technology with scripts/record-community.mjs
as a made-up team (Orbit) with its own kit; the header's CA chip is hidden. Nothing was shared or reported on the live
site; the take clip pressed "Use this design" once on Color field, so its count went up by one.
- Gallery: filters by card type, format and tag, and every design drawn in the visitor's own kit ("Shown in").
- Take: "Use this design" puts it in My templates, then it opens in Studio with the team's words.
- Share: the page shows what other teams will get (words taken out, the logo as a slot) before anything is sent, and
  sharing needs a wallet sign-in. No rewards of any kind for sharing.

### Community designs
Video `lumeo-community.mp4`.

```
Lumeo is a brand studio for teams that post every day. Now those teams can borrow each other's layouts.

The new community gallery holds post layouts that teams shared, never their brand: the words are taken out and the logo becomes a slot. Press "Use this design" and it lands in your templates, drawn in your own logo, colors and type, and checked by the same six checks as every post you make.

Filter by card type, format and tag, and see every design in your kit before you take it. To share one of yours, sign in with your wallet.

lumeo.technology/community
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## 39. A kit from your link

Picked by the owner. Live since 2026-12-11: first in Worker version fbe64e19, then c2de1439 (5cb4e80 plus the color
fix 1678d19, so the kit read from lumeo.technology gets the logo's orange and magenta). One 16:9 video in the light ad
look (src/Update39.tsx, entry src/index-39.tsx), CA as a chip on the end card. Recorded on lumeo.technology with
scripts/record-update39.mjs as a fresh visitor; the header's CA chip is hidden. It reads Lumeo's own site and X handle
(@lumeotechnology), so no other brand appears.
- Home: paste lumeo.technology into "Build my kit"; Studio reads it in about a second.
- Review: the logos found, the four colors with where each came from (exact from CSS or theme-color, or sampled from
  the logo), the fonts matched to Lumeo's, and a first post in the kit that passes the six checks. Save, then write
  the first post.
- X: the same from @lumeotechnology; the name, bio and pictures, colors from the pictures' pixels. The bio quote in
  the review shows the CA, the same one as on the end card.

### 39. A kit from your link
Video `lumeo-update-39-kit-from-your-link.mp4`.

```
Paste your link and Lumeo builds your brand kit.

Start from your website or your X handle. Lumeo reads your logo, colors and fonts, and how your site talks, then shows you all of it before you save. Each color says where it came from: exact from your CSS, or sampled from your logo.

Your first post is drawn in the new kit and passes the six brand checks before you can download it. Nothing about your site is stored, only the kit you save, in your browser.

lumeo.technology/studio
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Lumeo Design, rebuilt

Owner asked for it ("deploy berikan video visual barunya"). Live since 2026-12-11 in Worker version eeb8ebed (069a932), then a3d84d2f (45d0ee4, undo names a turn correctly). One 16:9 video in the light ad look (src/DesignEditorPro.tsx, entry src/index-design-pro.tsx), 48 s, CA as a chip on the end card. Recorded on lumeo.technology with scripts/record-design-editor.mjs as a fresh visitor in the Lumeo sample kit. Keys show as a small pill because a keyboard can't be seen.
- Measure: select the headline on the canvas, hold Alt for pink measuring lines to the next layer and to the frame.
- Turn: drag just outside a corner with Shift (15 degree steps); the checks drop from 6/6 to 4/6 at once.
- Undo: Ctrl Z says "Undid Turn Headline"; back to 6/6.
- Command menu: Ctrl K, "every format", Enter: one frame becomes every X format.
- Canvas: zoom over the five frames.
- Fields: drag the Size field; the checks follow.
- Menus: right-click menu, then the shortcut sheet on ?.

### Lumeo Design, rebuilt
Video `lumeo-design-editor-rebuilt.mp4`.

```
We rebuilt Lumeo Design so it works like a pro design tool. Every frame still has to stay on brand.

Hold Alt to measure the gap to the next layer. Turn a layer with Shift and the brand checks react right away. Ctrl K runs any action, including turning one frame into every X format. Drag any number field, and undo tells you what it undid.

Pan and zoom stay smooth with 32 frames on the canvas. Colors and type still come only from your kit.

lumeo.technology/design
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Share cards that move

Live since 2026-12-11 (Worker version c2bb8d4a, from a6467d1). One 16:9 video in the light ad look, made with
Remotion and anime.js (src/ShareCards.tsx, entry src/index-share.tsx, render with `--config=remotion.site.config.js`
so the site's own card code is used). The card scenes are not screen captures: Remotion draws each card with the
site's LayoutSvg and seeks the same anime.js timeline Card Studio plays, so the motion is the product's own. The
Studio clips were recorded on lumeo.technology/studio with scripts/record-share-cards.mjs; the header's CA chip is
hidden. CA as a chip on the end card.
- PnL share card: typed trade (BTC/USDT, 96400 to 98950), long 10x, then short.
- Three kits side by side: Orbit SOL short 5x, Nova ETH long 20x story, Lumeo spot.
- Play the motion, then Download video.
- Ad templates in the sample kit: Ribbon, Two-tone, Big number, Color field.

### Share cards that move
Video `lumeo-share-cards.mp4`.

```
Lumeo is a brand studio for teams that post every day. Now that includes your trades.

Type a trade from any DEX or CEX and Card Studio draws the share card in your kit: long or short, with leverage, gain in green and loss in red. Typed numbers say so on the card, and every card says "Not financial advice".

Press play and the card moves: the ribbons slide in, the figure counts up, the rows draw. Download it as a video and post it as is.

The ad templates use the same kit: one sentence in, a Ribbon, Two-tone, Big number or Color field ad out.

lumeo.technology/studio
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## The new home page

Owner asked for it ("berikan visual video dan teks tweetnya"). Live since 2026-12-11 in Worker version 723ead6d (from 4ef9a50). One 16:9 video in the light ad look (src/HomeNew.tsx, entry src/index-home.tsx), CA as a chip on the end card. Recorded on lumeo.technology with scripts/record-home.mjs as a fresh visitor; the header's CA chip is hidden in the recording.
- Hero: the entrance, one line, two buttons, Studio as it runs today.
- Navbar: Use cases, Try a transaction, Docs, and More opened.
- The core: one kit, every format (the kit canvas with the six checks).
- The proof: Make it. Check it. Prove it.
- The post: use cases, Make this opens Studio.
- First step: Start with your logo, or paste your link.

### The new home page
Video `lumeo-new-home.mp4`, 37 s. Main post (no link, no CA):

```
Lumeo is a brand studio for teams that post every day. The home page now says that first.

The navbar is down to three links and a More menu. The hero lost its five floating cards and six calls to action: now it has one line, two buttons and a picture of Studio as it runs today.

The page goes in order. First one kit in every format, then the proof: six checks on every post, and onchain figures with a QR anyone can check. Then the use cases. On a phone, both buttons fit on the first screen.
```

First reply:

```
See it: lumeo.technology
CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Paused: 2 (do not post)

The owner paused update 2 (real backgrounds on GPU nodes) on 2026-12-08: no post for it. The draft video
(`lumeo-buildlog-2-DRAFT.mp4`) stays as it was, with its DRAFT stamp, in case the update comes back. Do not post it.

## In the works: proof links and an open playground (teaser)

Video: `lumeo-proof-teaser.mp4`, 13 s, 16:9, 3D blocks in three.js, flat hook type (render with `--gl=angle`). Update 13 has shipped, so post 13 is the real one; post this teaser only if the owner wants it as well. Build-in-public teaser for the update the tech session is
building now (`update-13-plan.md`). It says "In the works · not live yet" from frame 0 to the end card and draws no UI:
only what the update is for. No figures, no token, no contract address, no vault. Frame 0 carries the whole hook, so
the thumbnail reads on its own. When `update-13-shipped.md` exists, the real post is recorded on lumeo.technology and
ends with a proof link; this teaser does not replace it. If the plan changes before it ships, check the two cards
(open playground, proof links) still match.

Post:

```
Graphics can lie. The chain can't.

Soon, anyone can check it. Building now at Lumeo:

An open playground: paste any Robinhood Chain transaction, get the on-brand visual. No account, no wallet.

Proof links: every visual made from a transaction gets a short link that checks the figure against the chain, live.

Not live yet. Follow for the day it ships.
```
