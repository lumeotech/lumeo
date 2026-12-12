# Post: update 42, checking a PnL screenshot against the chain

Still: `brand/x/updates-40-48/update-42.png` (1920x1080, captured from the live check page at lumeo.technology/check after
the deploy, with the site header's CA chip hidden). It shows the edited card below being caught: the image reads +83.33%,
the chain says +3.33%.

Video: `brand/video/lumeo-update-42-pnl-check.mp4` (1920x1080, about 35 s, no sound, light ad look, CA chip on the end
card). It was recorded on lumeo.technology/check after the deploy (Worker 04b64923) with
`video/scripts/record-update42.mjs`, with the header's CA chip hidden. The real card goes in and matches; the edited card
goes in and is caught figure by figure. Source: `video/src/Update42.tsx`, entry `video/src/index-42.tsx`. Post the video
or the still with the same text.

Second video, the pixel look: `brand/video/lumeo-update-42-pnl-check-pixel.mp4` (1920x1080, 33.3 s, no sound, warm
paper). It is all motion graphics, with no screen recording. A faint grid has cells that light up, and each caption
decodes letter by letter. Isometric blocks stand for Robinhood Chain. Pixel wipes to a full sunset frame split it into
four chapters, and at the end particles gather into the burst mark, followed by the URL and the CA chip. The figures
are the real ones from the live check. Source: `video/src/Update42Pixel.tsx` (the pixel kit itself is in
`video/src/Pixel.tsx`), entry `video/src/index-42p.tsx`.

The two cards used to test it (both 1200x675, Midnight starter kit, a real PUNCH/ETH trade read from Robinhood Chain,
wallet not shown):
- `update-42-card-real.png`: the card as Lumeo made it. /check says it matches the chain.
- `update-42-card-edited.png`: the same card drawn again with +83.33%, +0.0833 ETH and +$118.75, and the real QR kept.
  /check says it doesn't match: the return is 80 points more and the PnL 25.2 times the chain's.

What shipped: /check now takes PnL screenshots. A Lumeo PnL card is checked against the trades its QR names. For a
screenshot from another app, the visitor gives the wallet and the token contract and picks how far back to read (1, 6 or
24 hours); the browser reads that wallet's buys and sells of the token from Robinhood Chain, plus what it holds now. The
figures on the image (return, PnL, dollars) are read with OCR in the browser. The answer is one of three: matches the
chain; doesn't match (which figure, by how much); or can't verify, with the reason (older buys outside the window, tokens
sent in or out, nothing sold yet, figures too unclear, or an exchange trade that never touched a chain). It says "doesn't
match" only when the chain clearly says otherwise. PnL cards can also show whether the wallet still holds the token.

Owner's rule from 11 Dec: no URL and no CA in the main post. Both go in the first reply. English, no emoji, no price talk.
The post names no person or app. A person posts; nothing here is posted by a session.

## Main post (with the video or the still)

```
Lumeo can now check a PnL screenshot against Robinhood Chain.

Drop the image, and it reads the figures and compares them with the wallet's actual buys and sells. You get "matches", "doesn't match" with the figure and the gap, or "can't verify" with the reason.

It only calls a figure wrong when the chain clearly says so.
```

## First reply

```
Try it with any PnL screenshot: lumeo.technology/check

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```
