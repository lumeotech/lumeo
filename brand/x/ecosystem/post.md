# Ecosystem update, December 13, 2026

Image: `ecosystem-update.png` (1920 x 1080). Source: `video/src/Ecosystem.tsx`; render it from `video/` with
`npx remotion still src/index-brand-ad.tsx Ecosystem ../brand/x/ecosystem/ecosystem-update.png --gl=angle --config=remotion.site.config.js`.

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
