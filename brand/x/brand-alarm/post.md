# Brand alarm

Video: `brand/video/lumeo-brand-alarm.mp4` (1920 x 1080, 60 fps, 22.5 s, with sound). Source: `video/src/AlarmFilm.tsx`, music `video/scripts/alarm-music.mjs`.
Picture: `brand-alarm.png` (1920 x 1080). Source: `video/src/AlarmPicture.tsx`; the render command is in `video/src/index-alarm.tsx`.
Alt text: Lumeo's coin in color, with five gray coins of the same shape in a line behind it. "Someone else has your name."

## Main tweet

```
We checked 188 projects on Robinhood Chain. 38 share their name with another token.

Anyone can list your X on their token. Only you can put a CA in its bio.

Brand alarm checks that, marks likely copycats on your brand page, and tells your Telegram group about new ones.
```

### Without a number

```
Your token's name isn't yours alone. Anyone on Robinhood Chain can launch another one with it.

They can list your X too. Only you can put a CA in its bio.

Brand alarm checks that, marks likely copycats on your brand page, and tells your Telegram group about new ones.
```

## First reply

```
Find your project: lumeo.technology/hub/robinhood

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Before posting

- The copycat calls must be filled in on the live pages (deployed 13 December, TELEGRAM_BOT_TOKEN is set).
- Claim Lumeo's own page and connect a real Telegram group. The first message has to arrive; until then it is only tested against a stand-in.
- Read the count again if this is posted on another day than the one below: `GET /api/chain-hub` for the projects, `GET /api/chain-hub/<token>` for `alikes`. A project counts when its page lists at least one token whose `why` has "name" or "looks".

## Where the claims come from

- The count: read from the live Hub on 13 December 2026 at 12:36 UTC, once a timed run had no name left to search: 188 listed projects, 38 with at least one other token of the same name, 64 such tokens. Two more projects have a token one letter away or with only the ticker and X in common; they are left out. (The first count, 27 of 185, was too low: DEX Screener had refused many of the searches.)
- At that time 61 of the 67 tokens had a call: 39 likely copycats, 2 with their own live contract, 20 not settled.
- "Share their name": the names read the same. One letter apart, or only a shared ticker, is not counted here.
- "Within minutes": discovery runs every 5 minutes and reads the name of each new token from the chain.
- "Likely copycat": the token uses the brand's name, the brand's contract is live on its own site or in its X bio, and the token's contract is live on neither of the places it lists. On real data of 13 December (40 tokens for 30 brands): 29 likely copycats, 1 other project with its own live contract, 10 not settled.
- The post and the video name no project. The coins are Lumeo's own mark, and @yourbrand is an example.
