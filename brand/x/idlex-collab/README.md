# Lumeo × Idlex

Lumeo's side of the collab: Lumeo does design work for Idlex, and Idlex runs Lumeo's GPU jobs at its market price.
Lumeo and Idlex are run by the same team.

## Brand kit (`kit/`)

- `idlex.lumeo-kit.json`: the kit as a Lumeo kit file. Import it in /studio or /design (Kits, Import).
- Made by `scripts/idlex-kit.ts`, which runs Lumeo's own kit-from-a-link reader on idlex.network and keeps the
  colors the review panel would keep. `from-link.json` is what the reader found.
- Colors: ground #F6F7F4 (page background), accent #86CC23 (`--brand-a`), text #0C0E0D, extra #4F7A00 (`--accent`).
  All 5 health formats pass.
- Type: the site uses Geist, Geist Mono and Space Grotesk. Lumeo has three faces, so the kit maps them to its display
  and text faces (Bricolage Grotesque, Instrument Sans).
- Logo: the reader found a 128 px PNG tile, an app icon, and an SVG that is a GPU vendor's mark from the site's
  hardware strip. `idlex-mark.svg` is Idlex's mark as a vector instead: the site's own four-petal path with the
  gradient it uses on light backgrounds. `idlex-mark-ink.svg` is the one-color version.
- `exports/`: example exports in the kit, drawn by Lumeo's engine: the stats card and an announcement post, each as
  a 16:9 post, a square and a story.

## Stats card

- Code: `src/lib/idlex-stats.ts` (tests: `tests/idlex-stats.test.ts`). It reuses the Stats card (`planCard`) and
  chain-read's RPC call.
- Read it again: `node --experimental-strip-types scripts/idlex-stats.ts`. This writes `stats.json` and
  `stats-sources.md`, which lists every figure with its source and is where the card's QR leads. Then re-render the
  exports (see `video/src/index-idlex.tsx`).
- Onchain figures are sums of events from ComputeCredits, NodeRewardsV2, HolderVault and ProofLedger. The two figures
  from the Idlex API carry a star and the line "from the Idlex API, not onchain".

## Video and posts

- `brand/video/lumeo-x-idlex.mp4`: the collab template (`video/src/Collab.tsx`) with Idlex's kit and stats card.
  Entry: `video/src/index-idlex.tsx`. `stills/` has the three frames sent for the owner's OK.
- `post.md`: the drafts. They stay unposted until a live sd15 job from Lumeo is verified on the Idlex Explorer.
- `usage-note.md`: the "how Lumeo uses Idlex" note, to fill in after a week of real use.
