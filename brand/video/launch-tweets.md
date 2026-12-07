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

## 2. Burned

Video: `lumeo-launch-burn.mp4`, 17 s, 16:9. Burn only, no lock, token amount only (no % of supply). Ready to post:
91,435,455.49 $LUMEO, from the owner. The video says "Burn transaction in the post": the link goes in the post text.

Post:

```
$LUMEO supply, on-chain:

Burned: 91,435,455.49 $LUMEO, sent to the burn address. Those tokens can never move again.
Burn tx: https://robin.etherscan.io/tx/0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13

Don't trust it. Check it.
```

The lock scene is still in `LaunchSupply.tsx` and is off (`SHOW_LOCK = false`).

## 3. Holder vault

Video: `lumeo-launch-vault-DRAFT.mp4`, 36 s. **Draft:** LumeoVault is not deployed yet. It says "Not deployed yet" on
screen. Re-render with the real figures once it is deployed. Per `contracts/VAULT.md`, legal review and an audit come
before any deployment.

Post (fits 280 characters once filled in with short values):

```
The $LUMEO holder vault: every 6 hours it pays tokenized AMD to wallets that held at least [MIN_LUMEO] $LUMEO all epoch.

Up to 10 whitelisted wallets each count as [WHITELIST_MULTIPLIER]x one minimum holder, in public.

Max 20% of the vault per epoch. No withdraw. No returns promised.
```

Thread reply:

```
How it works:
- USDG and $LUMEO come in and are swapped on Uniswap into tokenized AMD, straight back into the vault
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
npx remotion render src/index.ts LaunchSupply out/lumeo-launch-burn.mp4 --codec h264 --crf 18 --props="{\"burnedPercent\":null,\"burnedAmount\":\"[N] $LUMEO\",\"showPercent\":false,\"lpLockedPercent\":null,\"lockUntil\":null,\"locker\":null,\"showBurn\":true,\"showLock\":false}"
npx remotion render src/index.ts LaunchVault out/lumeo-launch-vault.mp4 --codec h264 --crf 18 --props="{\"vaultLive\":true,\"vaultBalance\":\"[N]\",\"totalPaid\":\"[N]\",\"minLumeo\":\"[N]\",\"whitelistMultiplier\":\"[N]\",\"maxPayoutPercent\":\"20\"}"
```

Or set the constants at the top of each file and render without `--props`. Check one still first:
`node scripts/stills.mjs LaunchVault 700`. The DRAFT stamp disappears once every figure is filled in.

## 5. Studio demo

Video: `lumeo-launch-demo.mp4`, 57 s, 16:9. Ready to post. Five chapters of real screen recordings of the live studio
(sped up, as each panel says), API clip recorded against lumeo.technology. The CA is in the post text only.

Post:

```
Lumeo Studio, recorded live. No mock-ups.

Set your brand once. Get every format, edit with Auto-fix, export short video, or call the same engine over the API.

Try it: lumeo.technology

$LUMEO CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

Thread reply:

```
What you see in the video:
- Brand kit: logo, kit colors, background styles
- 8 formats, batch from one line each, ZIP export
- Editor: move anything, six brand checks, Auto-fix
- Short MP4 video, made in your browser
- API v1: POST /api/v1/layouts returns checked SVG layouts
```

## 6. Live AI

**Superseded** by `lumeo-buildlog-1.mp4` (recorded in production, post text in `buildlog-posts.md` section 1).

Video: `lumeo-live-ai-16x9.mp4`, 28 s, 16:9. Product only, no token. The AI art director and the editor's AI assistant
now run on Claude through OpenRouter (`src/lib/ai.ts`). The three directions in the video are drawn by the site's own
layout engine from an example line; the editor shot is a real capture.

Post:

```
Live AI is on in Lumeo Studio.

AI art director: one rough line in, three directions out. Every number stays as you wrote it.

AI assistant: reviews your design, suggests fixes, moves layers on request.

Claude, through OpenRouter.

lumeo.technology/studio
```

Thread reply:

```
What the AI sees: your words and the layout's geometry. Never your logo file or your color values.

Colors, type and the logo stay locked to your brand kit, and every suggestion is checked again before you apply it.
```
