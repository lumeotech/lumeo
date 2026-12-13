# Ecosystem update, December 13, 2026

Video: `brand/video/lumeo-ecosystem-update.mp4` (25 s, 1920 x 1080, 60 fps, with sound), thumbnail `brand/video/lumeo-ecosystem-update-still.png`.
Picture, if a post needs one: `ecosystem-update.png`. Attach one of the two, not both.
Source: `video/src/Ecosystem.tsx`; the render commands are in `video/src/index-ecosystem.tsx`.

## Main tweet

```
Ecosystem update.

161 Robinhood Chain projects have a brand page, free to claim.
GPU nodes rendered our first backgrounds, each one verified.
AI assistants can make and check posts.
New: ask whose brand you're looking at.
Holders get new tools 7 days early.
```

## First reply

```
Find your project: lumeo.technology/hub/robinhood
Brand check: lumeo.technology/check
GPU receipts: lumeo.technology/compute

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Second reply

```
What should we build next? Holders vote until December 21:

A Telegram bot that sends your post back in your kit.
Brand videos as MP4.
Your own API key.

lumeo.technology/holders
```

## Where the figures come from

Read on the live site on December 13, 2026. Read them again on the day of the post and change the picture if they moved.

- 161 project pages: the length of `GET /api/chain-hub`. 148 of them had brand colors. None were claimed yet, so the post says "free to claim" and no more.
- First jobs verified: two receipts on `/compute`, with their hashes.
- 4 tools: `tools/list` on `/api/mcp` (list_kits, make_post, check_post, check_brand).
- 7 days early, and the vote until December 21: `/holders`.
- The swatches in the video: each project's colors from `GET /api/chain-hub`, strongest first and sorted by hue. Empty ones have no colors read yet.
- The GPU picture: the output of job 0x76c378…, whose SHA-256 is the one on its receipt (checked on the downloaded file).
- The three posts: made by `make_post` on the live server in the ocean, candy and forest kits. "Testnet opens on Friday" is an example sentence.
- The Brand check answer: the live answer for @lumeotechnology.
