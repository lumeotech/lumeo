# Post: Wrapped, your 2026 on Robinhood Chain

Stills (card PNGs downloaded from local Studio with "Download PNG", default kit, three real wallets read from Robinhood
Chain on 2026-12-12; each QR opens a proof page that reads the same year again):

- `wrapped-post.png` (16:9, 1600x900): 0x7df5…6ea8, 271 swaps, most traded AI (12x), 79 tokens, $35,536 volume,
  55 days, best KRESS +$285, first swap Sep 18. Bars are Sep to Dec. Read time: about 10 minutes (352 transactions).
- `wrapped-square.png` (1080x1080): 0xbf5b…ce72, 83 swaps, most traded CLAWDE (62x), 3 tokens, $6,192 volume, 1 day,
  best CLAWDE +$874, first swap Dec 9. No bars: one month is not a chart. Read time: about 2 minutes.
- `wrapped-story.png` (1080x1920): 0x8e17…b982, 161 swaps, most traded XMAS (13x), 54 tokens, $169.1K volume,
  31 days, best HOODBANK +$1,933, first swap Oct 23. The proof page read it again and matched every figure.
  Read time: about 5.5 minutes.

The story still is the strongest one for the post. These are strangers' public wallets, shown shortened on the card.
If you'd rather not feature them, make a card from a wallet you own and post that instead.

What shipped: a Wrapped card type in Studio (`/studio?card=wrapped`). You paste a wallet, and the browser finds every
transaction the wallet sent this year by reading its nonce at past blocks, then reads those transactions the same way
the PnL card does. The card shows the number of swaps, the most-traded token, tokens traded, volume in dollars, days
with a swap, the first swap date and the best token by realized PnL. If the chain can't give one of those figures, the
card leaves it out and the form says why. The QR opens `/p/wrapped`, which reads the same year again and lists every
swap.

Timing: the first read of a wallet takes about a minute per 60 to 70 transactions, because the free archive RPC allows
about 1,000 reads a minute. A wallet with 300 transactions takes around 5 minutes. The browser remembers what it found,
so reading it again only covers the new blocks. Don't promise "instant" anywhere.

Rules: American English, no emoji, no hashtags, no price or return talk. No URL and no CA in the main post; both go in
the first reply. Post between 20:00 and 23:00 WIB (8 to 11 AM Eastern). A person posts; nothing here is posted by a
session.

## Main post (pick one, with one still)

A, the question:

```
How many swaps did you make on Robinhood Chain this year?

Paste your wallet into Lumeo and it reads your whole 2026 from the chain: swaps, the token you traded most, volume, days you traded and your best token.

The card carries a QR, so anyone can scan it and read the same year again.
```

B, the plain announcement:

```
Your 2026 on Robinhood Chain, wrapped.

Lumeo now makes a year-recap card for any wallet, read from the chain itself. If a number can't be read onchain, it isn't on the card.

Drop yours in the replies.
```

C, with the cashtag:

```
New in $LUMEO Studio: Wrapped.

One wallet, one year on Robinhood Chain: your swaps, the token you traded most, volume, days traded and best token, each read from the chain, with a QR anyone can check.
```

## First reply

```
Make yours: lumeo.technology/studio?card=wrapped

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```
