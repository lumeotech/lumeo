# NVDA for $LUMEO holders, from the Lumeo × Idlex collab: one post

Video: `brand/video/lumeo-nvda-vault.mp4` (1920 x 1080, 30 fps, 25 s, with sound).
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link in the main post; it goes in the first reply. No CA anywhere: not in the film, the post or the reply (owner, 2026-12-23). Idlex is named but not tagged.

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
```

## Where it comes from

- The film is drawn, not recorded: no payout has happened yet, so there is nothing on chain or on a page to film. It shows the mechanism as written in `src/lib/collab-nvda.ts` and the HolderVault contract: a collab bonus per Lumeo job, a swap to NVDA, and each 6-hour epoch `distribute()` pays wallets that held at least the minimum for the whole epoch (weighted by holding, so bigger holders get more) plus whitelisted wallets.
- "Your wallet" is an illustration, and the short wallet labels on the cards (0x…a3f and the rest) are made up. The bar lengths in the distribute() card and the holding lines in the epoch card are for the picture only. They are not amounts, shares, a ratio or the real minimum.
- NVDA appears only as the ticker, in text. There is no NVIDIA logo in the film.
- No audit is claimed anywhere, and the film and post do not compare the vault to anyone else's.
- The look is flat and designed, with the glossy 3D coin as the only 3D (owner, 2026-12-23: no full-3D world). A dark rail lists the five steps, and each step prints down out of a slot as a dark card: the job on the GPU node, the collab bonus into the vault, the swap, the 6-hour epoch against the minimum line, and distribute() to your wallet. Cuts are a print head passing down the frame. The music is ours: `video/scripts/nvda-vault-music.mjs`, 120 BPM in D, a tick run as each step prints, a water drop for every bonus chip that lands, a chime for every wallet paid, louder for your wallet.

## Render it again

From `video/`:

```
node scripts/nvda-vault-music.mjs
npx remotion render src/index-nvda-vault.tsx NvdaVault ../brand/video/lumeo-nvda-vault.mp4 --config=remotion.site.config.js --codec h264 --crf 10 --image-format=png --color-space=bt709 --gl=angle --concurrency=2
```
