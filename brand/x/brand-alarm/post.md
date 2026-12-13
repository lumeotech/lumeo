# Brand alarm

Video: `brand/video/lumeo-brand-alarm.mp4` (1920 x 1080, 60 fps, 22.5 s, with sound). Source: `video/src/AlarmFilm.tsx`, music `video/scripts/alarm-music.mjs`.
Picture: `brand-alarm.png` (1920 x 1080). Source: `video/src/AlarmPicture.tsx`; the render command is in `video/src/index-alarm.tsx`.
Alt text: Lumeo's coin in color, with five gray coins of the same shape in a line behind it. "Someone else has your name."

## Main tweet

```
{N} of {TOTAL} projects on Robinhood Chain share their name with another token.

Anyone can list your X on their token. Only you can put a CA in its bio.

Brand alarm checks that, marks likely copycats on your brand page, and tells your Telegram group when a new one shows up.
```

## First reply

```
Find your project: lumeo.technology/hub/robinhood

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Before posting

- The copycat call and Telegram must be live on lumeo.technology: deploy, then set TELEGRAM_BOT_TOKEN.
- Claim Lumeo's own page and connect a real Telegram group. The first message has to arrive; until then it is only tested against a stand-in.
- Read the count again if this is posted on another day than the one below: `GET /api/chain-hub` for the projects, `GET /api/chain-hub/<token>` for `alikes`. A project counts when its page lists at least one other token.

## Where the claims come from

- The count: {COUNT}
- "Share their name": the same name, or one letter apart with the same ticker. A shared ticker alone does not count.
- "Within minutes": discovery runs every 5 minutes and reads the name of each new token from the chain.
- "Likely copycat": the token uses the brand's name, the brand's contract is live on its own site or in its X bio, and the token's contract is live on neither of the places it lists. On real data of 13 December (40 tokens for 30 brands): 29 likely copycats, 1 other project with its own live contract, 10 not settled.
- The post and the video name no project. The coins are Lumeo's own mark, and @yourbrand is an example.
