# Lumeo × Idlex

Lumeo's side of the collab: Lumeo does design work for Idlex, and Idlex runs Lumeo's GPU jobs as unpaid partner jobs (up to 100 a day).
Lumeo and Idlex are two separate teams working together.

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
- `exports/`: `post-*.png` is an announcement post in the kit, drawn by Lumeo's engine. `card-*.png` is the stats
  card in the collab's badge style (below), on a white Lumeo card. Each comes as a 16:9 post, a square and a story.

## Badge style

The video and the stats card are badges drawn in Lumeo's own look, after the owner asked on 12 Dec for the badge idea
to stay but match Lumeo: warm paper with the faint pixel grid, Bricolage Grotesque headlines, mono eyebrows and tags,
white cards with soft shadows, and the sunset pixel wipe between scenes. Co-brand rule: what is Lumeo's wears the
sunset gradient, what is Idlex's wears the same gradient in Idlex lime. Code: `video/src/IdlexBadges.tsx`.

## Stats card

- Code: `src/lib/idlex-stats.ts` (tests: `tests/idlex-stats.test.ts`). It builds a Stats card spec (and checks it
  passes `planCard` in every format) with chain-read's RPC call. The badge card in `IdlexBadges.tsx` draws that
  same spec, so the figures, the source line and the QR are the same.
- Read it again: `node --experimental-strip-types scripts/idlex-stats.ts`. This writes `stats.json` and
  `stats-sources.md`, which lists every figure with its source and is where the card's QR leads. Then re-render the
  exports (see `video/src/index-idlex.tsx`).
- Onchain figures are sums of events from ComputeCredits, NodeRewardsV2, HolderVault and ProofLedger. The two figures
  from the Idlex API carry a star and the line "from the Idlex API, not onchain".

## Video and posts

- `brand/video/lumeo-x-idlex.mp4`: about 25 s in the badge style: the lockup badge builds itself, the "collab"
  badge, the kit as a paint-chip badge, the "rendered on Idlex" stamp, the stats card, and the end card with the
  tagline, links and CA. Entry: `video/src/index-idlex.tsx`. `stills/` has the three frames sent for the owner's OK.
- `brand/video/lumeo-x-idlex-v2.mp4`: the second cut, 34 s with music, in the quieter style of
  `brand/x/STYLE-premium-study.md`. Same facts, a new layout per scene (centered lockup, split, top-left build, a
  studio-to-node-to-Explorer flow, the stats card beside its sources, a left-aligned end card) and a different cut each
  time (blur push, sunset pixel wipe, slide, lime pixel wipe, zoom through). The track is original, synthesized by
  `video/scripts/collab-music.mjs` at 120 BPM so every cut lands on a downbeat. Entry: `video/src/IdlexCollab.tsx`.
  This is the cut that goes with the post (owner, 12 Dec).
- `post.md`: the drafts. They stay unposted until a live sd15 job from Lumeo is verified on the Idlex Explorer.
- `usage-note.md`: the "how Lumeo uses Idlex" note, to fill in after a week of real use.
