# Lumeo × Idlex: joint post drafts

Not posted. The owner posts, from Lumeo's account, and Idlex quotes or reposts it.

Hold: post only after one live end-to-end sd15 job from Lumeo is verified on the Idlex Explorer. Put that job's
Explorer link where `[EXPLORER_LINK]` is in the first reply. Until then nothing goes out.

When: 20:00 to 23:00 WIB (8 to 11 AM ET, 5 to 8 AM PT).

Attach to the main tweet: `brand/video/lumeo-x-idlex-v2.mp4` (16:9, 34 s, with music; the owner picked it on 12 Dec). Attach to the second reply:
`brand/x/idlex-collab/exports/card-16x9.png`.

## Main tweet (option A)

```
Lumeo now renders on Idlex.

Lumeo's sd15 backgrounds run as Idlex jobs at Idlex's market price, and each one can be looked up on the Idlex Explorer.

In return, Lumeo designed Idlex's brand kit and a stats card where every figure has a source.
```

## Main tweet (option B, shorter)

```
Lumeo and Idlex are teaming up. Starting today, Lumeo renders its sd15 backgrounds on Idlex and pays Idlex's market price for every job.

Lumeo did the design side: Idlex's brand kit and a stats card with a source behind every number.
```

## First reply (links and CA)

```
The first Lumeo job on Idlex, verified: [EXPLORER_LINK]

Where every number on the stats card comes from: https://github.com/lumeotech/lumeo/blob/main/brand/x/idlex-collab/stats-sources.md

lumeo.technology
idlex.network

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Second reply (the stats card)

Re-run `node --experimental-strip-types scripts/idlex-stats.ts` and re-render the card on the day, then copy the
figures from the new card. The numbers below are from 12 Dec 2026, 05:19 UTC.

```
The card reads Idlex's contracts on Robinhood Chain: 4,840 jobs sealed in ProofLedger over 96 epochs, 7,578,999 $IDLEX to node owners, 4.47 NVDA paid to $IDLEX holders.

Nodes online (1) and verified jobs (4,675) come from the Idlex API and are marked that way on the card.
```

## Third reply (who does what today)

```
To be clear about today: Lumeo's jobs run on the RTX 4060 node that is online on Idlex today, and what Lumeo pays goes to the Idlex Holder Vault. On Idlex, Lumeo uses sd15 only for now.
```

## Checklist before posting

- The Explorer link is filled in and opens a verified sd15 job from Lumeo.
- The stats card and the second reply carry figures from the same read, done that day.
- Capacity: nothing beyond what https://www.idlex.network/api/network/state shows that day. If more nodes are online, the card shows it; the words don't add to it.
- The words never say: audited, secure, decentralized GPU rendering at scale, FLUX on Idlex, node operators earn from Lumeo, or Lumeo as an outside paying customer.
- Upscale and background cutout also run on Idlex, but only mention them once Lumeo actually sends those jobs there.
- No emoji, no hashtags, no URL or CA in the main tweet.
