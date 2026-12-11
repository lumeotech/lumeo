# Post: Lumeo recap, 26 Nov to 11 Dec 2026

Video: `brand/video/lumeo-recap.mp4` (16:9, 1920x1080, 63.5 s, no sound, light ad look, CA chip on the end card only).
Source: `video/src/Recap.tsx`, entry `video/src/index-recap.tsx`.
Render: `cd video && npx remotion render src/index-recap.tsx Recap ../brand/video/lumeo-recap.mp4 --codec h264 --crf 18`

Everything in the video is live on lumeo.technology (Worker 723ead6d) except the last scene, "Next, in the works", which
says "Not live yet" and uses the wording of the 10 Dec roadmap (no update numbers, no dates). GPU nodes are named only there. The Hub stills come from the demo Hub and carry a "Demo Hub" label.
Proof is the WETH mint, never a burn. No ticker, no token figures, no vault.

"37 updates" counts the numbered updates that are live: 1, 3 to 37 and 39 (2 is paused, 38 was never used).

Owner's rule from 11 Dec: no URL and no CA in the main post or the thread. Both go in the first reply.

Posting order: the main post with the video, then the first reply right under it, then the thread posts as a chain
under the first reply. A person posts; nothing here is posted by a session.

## Main post (with the video)

```
Lumeo is a brand studio for teams that post every day. In 16 days we shipped 37 updates.

Set your brand once and every post comes out on it, checked six ways before you can download it. When the news is onchain, the figure comes from the chain with a QR to its proof.
```

## First reply

```
Try it in your browser: lumeo.technology/studio

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Thread (chained under the first reply)

1/

```
Your brand, set once. Paste your website or X handle and Lumeo builds the kit from your logo, colors and fonts. Or start from one of 10 ready-made kits. Keep a kit per client and switch in one click. Write one sentence and the AI art director answers with three directions.
```

2/

```
Six checks on every layout: logo, clear space, color, contrast, safe area and text limits. Break one and Lumeo says which one and why, and Auto-fix puts it back. You can also audit your old posts against your kit and preview each post the way X will show it.
```

3/

```
8 card types, from PnL to Partnership, as a post, a square or a story. The PnL share card moves and downloads as a video.

Every post can go out in 14 languages. Arabic reads right to left, and figures stay exactly as on the original.
```

4/

```
When the news is onchain, paste a Robinhood Chain transaction. The visual carries the exact figure and a proof QR that reads the chain again. Drop a screenshot on /check and a copy with one digit changed gets caught.
```

5/

```
Each project can have one official Hub, which only whoever controls its domain can publish. It counts posts on brand and posts with proof. The community gallery shares layouts, never brands. Lumeo Design checks every frame against your kit as you work.
```

6/

```
When your project ships, Autopilot drafts the post with its source. A person always posts.

Next, not live yet: drafts sent to your scheduler, your own rules as a seventh check, alt text in all 14 languages, and fake PnL spotting on /check.
```

## Alt text (for the video)

```
A 63-second silent clip on warm off-white paper with a soft sunset glow; each scene slides up to reveal the next. It opens on "Lumeo, so far." over a tilted screenshot of Lumeo Studio. "One brand kit. Every post on brand." shows the same post in five kits. A grid counts 37 updates, 8 card types, 14 languages, 10 ready-made kits, 6 brand checks and 5 X formats. Then one scene per theme, each with a real screenshot: a kit read from a website, the six checks reaching 6/6, card types, a WETH mint visual with its proof QR, a demo Hub with its on-brand and proof counts, the community gallery, the same post in several languages, the Design editor with every X format, and an autopilot draft. "Next, in the works" lists six items marked not live yet: faster GPU backgrounds, sending drafts to a scheduler, your own rules as check 7, alt text in all 14 languages, fake PnL spotting on /check, and signed receipts. It ends on "One brand. Every visual." with lumeo.technology and the contract address.
```

# Second cut: motion graphics

Video: `brand/video/lumeo-recap-motion.mp4` (16:9, 1920x1080, about 54 s, no sound, light ad look, CA chip on the end card only).
Source: `video/src/RecapMotion.tsx`, entry `video/src/index-recap-motion.tsx`. It draws every post with the site's own
layout engine, so it renders with the site config:
`cd video && npx remotion render src/index-recap-motion.tsx RecapMotion ../brand/video/lumeo-recap-motion.mp4 --codec h264 --crf 18 --config=remotion.site.config.js`

No screen recordings and no outside video tools: every frame is Remotion. One idea per scene, slow eases. The hero
splits the WETH mint post into its layers (background, panel, logo and accent, figure and words, proof QR) and puts it
back while the six checks light up. The QR in the video is the real one and opens that mint's proof page.

Use the same main post, first reply and thread as above, with this video in place of the first one. Same rule: no URL
and no CA in the main post or the thread.

## Alt text (for the motion video)

```
A 54-second silent motion graphic on warm off-white paper with a soft sunset glow. It opens on "Lumeo, so far." A sentence is typed, "v2 is live: three new formats and a faster export", and the post draws itself beside it. A dark post about 0.23 WETH minted on Robinhood Chain splits into five floating glass layers, labeled background, panel, logo and accent, figure and words, and proof QR, then settles back into one post while six checks light up: logo, clear space, color, contrast, safe area, text limits, 6/6. The same post turns on a ring through five kits. A green line scans the post's proof QR and the figure is read again from the chain. The headline flips through 14 languages, Arabic right to left. Eight card types fan out. A layout from the community gallery takes on Lumeo's logo and colors. A link is pasted and a kit builds itself, each color labeled with where it came from. It ends on "One brand. Every visual." with lumeo.technology and the contract address.
```
