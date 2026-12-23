# NVDA for $LUMEO holders, from the Lumeo × Idlex collab: one post

Video: `brand/video/lumeo-nvda-vault.mp4` (1920 x 1080, 30 fps, 25 s, with sound).
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link and no CA in the main post. Both go in the first reply. Idlex is named but not tagged.

Where the vault stands: it is deployed on Robinhood Chain but it pays no one yet. It has no funds, the operator roles are not granted and the 6-hour epoch job is not written. So the post says "live, first epochs coming", never that holders are being paid now. No date, no amounts, no rates, no minimum figure, no vault address. Don't add "earn", "yield" or anything that sounds like a return. If someone asks how much or when, the answer is that the first epochs are being set up.

## Main post (278 characters)

```
Where does a $LUMEO holder's NVDA come from?

Each Lumeo job on an Idlex GPU node adds a collab bonus to a vault that swaps it to NVDA. Every 6 hours, distribute() sends it to wallets above the minimum all epoch, and the whitelist.

Live on Robinhood Chain, first epochs coming.
```

## First reply

```
How the collab works: lumeo.technology/idlex

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Where it comes from

- The film is drawn, not recorded: no payout has happened yet, so there is nothing on chain or on a page to film. It shows the mechanism as written in `src/lib/collab-nvda.ts` and the HolderVault contract: a collab bonus per Lumeo job, a swap to NVDA, and each 6-hour epoch `distribute()` pays wallets that held at least the minimum for the whole epoch (weighted by holding, so bigger holders get more) plus whitelisted wallets. Not all of the vault goes out each epoch; the film keeps some tokens back for that reason.
- "Your wallet" is an illustration, and the short wallet labels on the cards (0x…a3f and the rest) are made up. The token stacks on the wallets are for the picture only. They are not amounts, shares or a ratio.
- NVDA appears only as the ticker, in text. There is no NVIDIA logo in the film.
- No audit is claimed anywhere, and the film and post do not compare the vault to anyone else's.
- The coin, the node, the pipe, the vault, the wallets and every cut (the frame filling from below under a chrome waterline) are drawn for the film. The music is ours: `video/scripts/nvda-vault-music.mjs`, 120 BPM in D, a water drop for every token that lands, a chime for every token that reaches a wallet, louder for the ones reaching your wallet.

## Render it again

From `video/`:

```
node scripts/nvda-vault-music.mjs
npx remotion render src/index-nvda-vault.tsx NvdaVault ../brand/video/lumeo-nvda-vault.mp4 --config=remotion.site.config.js --codec h264 --crf 10 --image-format=png --color-space=bt709 --gl=angle --concurrency=2
```
