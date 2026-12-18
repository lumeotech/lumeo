# Radar Page: post

Video: `brand/video/lumeo-radar-page.mp4` (43 s, 1920 x 1080, 30 fps, music "Trace"). A silent cut is `brand/video/lumeo-radar-page-silent.mp4`.
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link and no CA in the main post. Both go in the first reply.

## Main post

```
Someone can take a project's logo, launch a new token with it, and be live on Robinhood Chain a few minutes later.

The radar page now works like an app. A live trace on the right shows every Pons launch as it lands, with a countdown to the next check. The newest copy sits at the top, and opening it puts both logos next to each other with the verdict in plain words.

There's also a By original view that groups the copies under the project they copied.
```

## First reply

```
It's free and there's no sign-up: lumeo.technology/radar

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Where it comes from

- The four chapters are screen recordings of the live /radar page, made with `video/scripts/record-radar-page.mjs`. The names on screen are real launches from the recording day, not mock data.
- The countdown follows the worker's cron, which runs the radar every 5 minutes on the clock (`wrangler.jsonc`, `cloudflare/worker.ts`).
- Music is "Trace", original and synthesized by `video/scripts/radar-page-music.mjs` (43 s, 120 BPM, in D). The silent cut has no audio track.
- No prices, charts, buy buttons or economics are on the page, and none appear in the video.

## Check before posting

- Every project name on screen was compared by eye with the logo it is said to copy. If the radar flagged a launch that does not look like a copy, it was left out of the video.
- Flagged names in the video, each checked by eye (recorded 19 Dec 2026):
  - Live trace: Cubby Cloud (same logo as Cubby) and Bot The Trencher (two copies, same logo as the original). The other rows in the frame are "Not confirmed", so they accuse no one.
  - Latest catch and the case file: Sterling (the same "sl" mark, the same X account and site).
  - By original: the BTCFORGE group (BTC FORGE and three BTCFORGE launches, the same "BF" mark) and the Lethe group (Sethee, Sethe, ethe, Lethee, the same engraving).
- Left out on purpose: the Lystra and Float groups (copies with different logos), Minerva and RobinWood (flagged for the name only, the logos differ), and a launch with a profane name. The clips start past them, are cropped, or have the row faded out.
- Do not tag any of the flagged projects in the post or the reply. Name them without the @ if you mention them at all.
