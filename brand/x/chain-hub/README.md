# Robinhood Chain Hub stills

Three stills of `/hub/robinhood`. All three were taken from local dev on 12 Dec 2026, with live chain reads and
DEX Screener figures from that day.

- `unclaimed-page.png`: TensorGrid's page as Lumeo made it. It has the amber unclaimed banner, the draft kit read from
  its site (each color names its source), and live figures linked to DEX Screener.
- `claim-flow.png`: the same page with the claim panel open. It shows the owner key and the three proofs: website (DNS
  TXT or meta tag), X post, and wallet.
- `claimed-page.png`: Lumeo's own page as claimed. In dev the store starts with $LUMEO already claimed through a DNS
  record on lumeo.technology so this state can be shown. The real claim on production needs the `_lumeo` TXT record to
  be added first.

Other projects' logos and names appear as their sites serve them. Nothing in these stills is redrawn.

## Film

`brand/video/lumeo-robinhood-chain-hub.mp4` is a 38 s, 16:9 film about the Hub. It keeps the series styling rules on a
layout of its own: the object large across the top, the title bottom left, and the facts with their sources bottom
right. Source: `video/src/HubFilm.tsx` (entry `video/src/index-hub-film.tsx`). Music: `video/scripts/hub-music.mjs`.
Stills: `brand/video/hub-film/`.

- The directory scene draws `hub-2026-12-12.json`, which is `GET /api/chain-hub` on production as read at 08:00 UTC on
  12 Dec: 10 projects listed and none claimed, with DEX Screener's liquidity figures.
- The kit and figures scenes show TensorGrid's page as captured in `unclaimed-page.png` (06:40 UTC). The logo is a crop
  of that capture, not a redraw, and the unclaimed label shows whenever TensorGrid is on screen.
