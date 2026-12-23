# $LUMEO for Idlex node owners who run Lumeo jobs: one post

Video: `brand/video/lumeo-node-rewards.mp4` (1920 x 1080, 30 fps, 25 s, with sound).
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link in the main post; it goes in the first reply. No CA anywhere: not in the film, the post or the reply. Idlex is named but not tagged.

What's live (version 30056046, commit 3fa8b0a): every hour, each Lumeo job an Idlex GPU node runs and the network verifies counts as one entry in Lumeo's hourly $LUMEO round, the same PixelRewards round /pixels drawers are in. The credit goes to the wallet Idlex pays for the job (`pay_node`, the node owner), and only while the job is still verified. Each job draws a random reward between the hour's min and max from the hour's receipt root, so anyone with the receipts can recompute it. The owner must hold the hour's minimum $LUMEO, which the contract checks, and the wallet claims on lumeo.technology itself. No amounts, no per-job range, no minimum figure, no pool size, no contract address. Don't add "earn", "yield" or "passive income". If someone asks how much, the answer is that it's drawn per job each hour, between that hour's min and max.

## Main post (277 characters)

```
Your Idlex GPU node runs Lumeo jobs. Now each one counts for $LUMEO.

Every hour, each verified job is an entry in our $LUMEO round. Disputed jobs drop out. Draws come from the hour's receipts, so anyone can check them.

Hold the hour's minimum and claim from your node wallet.
```

## First reply

```
lumeo.technology/idlex
```

## Where it comes from

- The film is drawn, not recorded. It shows the mechanism as built in commit 3fa8b0a: one entry per verified Lumeo job, a disputed job dropping out, the hour's receipts folding into one root, each job's draw between the hour's min and max, the minimum check on the node owner's wallet, and the claim on lumeo.technology.
- The job tags (lumeo-b41 and the rest), the receipt root (9f3c…e1) and the wallet (0x…7e2) are made up. The draw markers, the dots and the clock are for the picture only. They are not amounts, a range, odds or the real minimum.
- No audit is claimed. Lumeo and Idlex are a collab; the film and post compare nothing to anyone else's design.
- The look is "the hour hand": a deep indigo ground with one big flat hour dial, crisp 2D throughout, and the glossy 3D coin as the only 3D. Every cut is a clock hand sweeping the next shot in. The music is ours: `video/scripts/node-rewards-music.mjs`, "Hour hand", 120 BPM in A minor, a clock ticking while the hour runs, a marimba note for every verified job, a thud for the disputed one, a roll of blips for each draw and a chord for the claim.

## Render it again

From `video/`:

```
node scripts/node-rewards-music.mjs
npx remotion render src/index-node-rewards.tsx NodeRewards ../brand/video/lumeo-node-rewards.mp4 --config=remotion.site.config.js --codec h264 --crf 10 --image-format=png --color-space=bt709 --gl=angle --concurrency=2
```
