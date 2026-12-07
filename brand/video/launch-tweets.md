# $LUMEO launch posts for X

For X only. Never put the token, the ticker or tokenomics on lumeo.technology. No emoji. Nothing here promises returns.

Text in `[BRACKETS]` is a placeholder: fill it in by hand when you post. The CA is never in a video. It goes only in
the post text, where you paste it yourself.

The videos come from `video/src/LaunchCA.tsx`, `LaunchSupply.tsx` and `LaunchVault.tsx`. Every unknown figure is a
constant at the top of its file (or a `--props` value at render time). While one is still empty, the video shows a
dashed slot with the constant's name and a DRAFT stamp in the corner, so a draft cannot pass for the real thing.

## 1. Contract live

Video: `lumeo-launch-ca-16x9.mp4` (or `lumeo-launch-ca-1x1.mp4`), 16 s. Ready to post: it shows no address, only
"CA in the post" (the post text sits above the video on X).

Post:

```
$LUMEO is live on Robinhood Chain.

The token of Lumeo, the AI studio that keeps every visual on-brand.

CA: [CA]

Only copy it from @lumeotechnology. Any other address is not ours.
```

## 2. Burned and locked

Video: `lumeo-launch-supply-DRAFT.mp4`, 25 s. **Draft:** re-render once the burn and the lock are done (see below).
The video says "Transaction links in the post": the links go in the post text, never in the video.

Post (X counts each link as 23 characters, so this fits 280 once filled in):

```
$LUMEO supply, on-chain:

Burned: [BURNED_PERCENT]% of total supply, sent to the burn address.
Burn tx: [BURN_TX_LINK]

Liquidity: [LP_LOCKED_PERCENT]% of the LP locked until [LOCK_UNTIL] with [LOCKER].
Lock tx: [LOCK_TX_LINK]

Don't trust it. Check it.
```

If there is no burn or no lock, drop those lines here and render with `"showBurn":false` or `"showLock":false`.

## 3. Holder vault

Video: `lumeo-launch-vault-DRAFT.mp4`, 36 s. **Draft:** LumeoVault is not deployed yet. It says "Not deployed yet" on
screen. Re-render with the real figures once it is deployed. Per `contracts/VAULT.md`, legal review and an audit come
before any deployment.

Post (fits 280 characters once filled in with short values):

```
The $LUMEO holder vault: every 6 hours it pays tokenized [NVDA or AMD] to wallets that held at least [MIN_LUMEO] $LUMEO all epoch.

Up to 10 whitelisted wallets each count as [WHITELIST_MULTIPLIER]x one minimum holder, in public.

Max 20% of the vault per epoch. No withdraw. No returns promised.
```

Thread reply:

```
How it works:
- USDG and $LUMEO come in and are swapped on Uniswap into the payout token, straight back into the vault
- Epochs end at 00:00, 06:00, 12:00 and 18:00 UTC; each is paid once
- At most 500 wallets per epoch; pools, contracts and the burn address are left out
- At most 20% of the vault per epoch, never above 50%
- No withdraw, no migration. The rules are on-chain in POLICY
```

Second reply:

```
The whitelist multiple is a public signed rule, and every whitelist change is an on-chain event. Every epoch's split is published so anyone can recompute it.

Vault: [VAULT_ADDRESS]
```

Before the vault is deployed, say "coming, not deployed yet" in place of the vault address, and do not post the video
as if the vault were live.

## 4. Dex paid

Video: `lumeo-launch-dexpaid-16x9.mp4`, 14 s, 16:9. Ready to post once the DexScreener profile is live. It shows the
profile images from `brand/dexscreener/` in a card of our own (not DexScreener's interface or logo) and says
"CA and chart link in the post".

Post:

```
Dex paid.

The $LUMEO profile on DexScreener is live: icon, header, socials and description.

CA: [CA]
Chart: [DEXSCREENER_LINK]
```

## Re-rendering with real figures

From `video/`:

```
npx remotion render src/index.ts LaunchSupply out/lumeo-launch-supply.mp4 --codec h264 --crf 18 --props="{\"burnedPercent\":\"[N]\",\"burnedAmount\":\"[N] $LUMEO\",\"lpLockedPercent\":\"[N]\",\"lockUntil\":\"[DATE]\",\"locker\":\"[NAME]\",\"showBurn\":true,\"showLock\":true}"
npx remotion render src/index.ts LaunchVault out/lumeo-launch-vault.mp4 --codec h264 --crf 18 --props="{\"payout\":\"NVDA\",\"vaultLive\":true,\"vaultBalance\":\"[N]\",\"totalPaid\":\"[N]\",\"minLumeo\":\"[N]\",\"whitelistMultiplier\":\"[N]\",\"maxPayoutPercent\":\"20\"}"
```

Or set the constants at the top of each file and render without `--props`. Check one still first:
`node scripts/stills.mjs LaunchVault 700`. The DRAFT stamp disappears once every figure is filled in.
