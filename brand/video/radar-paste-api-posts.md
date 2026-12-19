# Radar: paste a link, and the Radar API

Two videos, one post each. Post between 20:00 and 23:00 WIB (8 to 11 AM ET), at least 3 hours apart. No link and no CA in
the main post; both go in the first reply. Do not tag any project shown in the videos.

## 1. Paste any token link into Radar

Video: `brand/video/lumeo-radar-paste.mp4` (25 s, 1920 x 1080, 30 fps, music from `public/audio/lumeo-alarm-demo.wav`).

### Main post

```
Someone drops a token link in the chat and you can't tell if it's the real project or a copy.

You can paste it into Radar now. A contract, a GMGN link or a Pons link opens the same case file: the call, the original it copies with both logos side by side, and the reason.
```

### First reply

```
lumeo.technology/radar

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## 2. Radar for bots and automation

Video: `brand/video/lumeo-radar-api.mp4` (25 s, 1920 x 1080, 30 fps, music from `public/audio/robinhood-chain-hub.wav`).

### Main post

```
most bots act on a new launch before anyone has looked at its logo

so the radar is open to them now. one GET with up to 20 contracts, and each comes back checked, pending or unknown, with the call, the reason and the original. there's a cursor feed for new calls too. no key, CORS open

a call is not proof or advice
```

### First reply

```
Docs: lumeo.technology/docs#radar-api

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Where it comes from

- Recorded from the live site on 19 Dec 2026 with `video/scripts/record-radar-paste-api.mjs` (version 2a3d035c, commit cb5b153).
- The paste video shows four real pastes on /radar, each checked against the case file and the API first:
  - Limen contract `0x6f46…d809`: Copycat, same logo as $LIMEN `0xdb2a…e650`.
  - GMGN link to Frontier Finance `0x940f…98ba`: Copycat, same logo as $FRNT `0xca52…a994`.
  - Pons link to Ebbdial `0xcb21…dd24`: Borrowed logo, @ebbdialrn's picture while ebbdial.xyz shows a different contract.
  - Spillway contract `0xb857…6176`: Official, spillway.lol shows this contract.
- Each pair of logos was compared by eye: the same door arch (Limen), the same F (Frontier Finance), the same dial (Ebbdial).
- Every take starts from a page that lists only one of these launches, and the search box is filmed close, so the Live trace
  column and the By original view (and the Lystra group) never appear.
- The terminal in the API video replays real curl calls made against live at 04:23 UTC on 19 Dec 2026; their commands and
  output are kept word for word in `video/src/radar-api-calls.json`. The feed and the docs are screen recordings.
- No prices, charts or buy buttons appear in either video.

## Check before posting

- The calls can change after a recheck. Paste the four contracts on /radar again on the day you post.
- `lumeo.technology/llms.txt` is served as `text/plain` with no charset, so a browser shows `0xâ€¦` in the Radar API line.
  The video shows that line through curl, where it reads correctly.
