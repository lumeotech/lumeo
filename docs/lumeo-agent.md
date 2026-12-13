# Lumeo Agent (concept)

Status: **v1 built** (2026-12-08): on-chain triggers, the approval queue and AI-written drafts with a figure guard (see "v0, built" and "v1, built"). The rest of this document is still a concept. No prices, limits or dates are decided. Public copy should say "GPU nodes" or "a GPU network" and not name a compute provider.

> Give it your brand kit. It plans, renders on GPU nodes, checks every visual, and only ships what passes.

## v0, built

- **Trigger:** the studio's Agent section watches one ERC-20 token on Robinhood Chain while the page is open (POST /api/agent/events with a token and a block cursor), or reads one past transaction. Burns (transfers to the zero or dead address) and mints (from zero) count. Read-only RPC, no keys.
- **Brief:** a fixed sentence per event kind. The figure is the on-chain amount cut to two decimals (never rounded up); the exact amount is shown beside the draft. A figure guard refuses any draft with a number that is not the event's.
- **Approval queue:** drafts wait in the studio (kept in the browser). "Approve and use" puts the sentence in the studio; a person checks and downloads it. Nothing is posted or exported by the agent.
- **Not yet (v0):** a model in the brief, server-side watching (the watch runs only while the studio is open), other triggers, budgets.

Code: [src/lib/agent.ts](../src/lib/agent.ts), [src/server/agent/chain.ts](../src/server/agent/chain.ts), [api/agent/events](../src/app/api/agent/events/route.ts), [AgentPanel](../src/components/AgentPanel.tsx).

## v1, built

- **A model in the brief.** "Write it 3 ways" on a queued draft asks the AI (the same provider as the art director) for three angles, each with the studio sentence and a post text for X. The server reads the event from the chain again by tx hash and log id; the browser never supplies the figure.
- **Guard** (`acceptAgentWrites`): an option is kept only if the headline carries the event's figure and every figure in the sentence and the post is that figure (no rounding, no other number, no "$" ticker), it names the right event (a burn never says "mint"), the headline is what the studio parses back, it fits the format and X (240 characters plus the explorer link), and it has no emoji, hashtags or exclamation marks.
- **Still a person's call.** "Approve and use" puts the sentence in the studio; "Copy post" copies the text with the explorer link. Nothing is posted.
- **API.** `POST /api/v1/layouts` takes `tx` instead of `text`: the transaction's first burn or mint becomes the sentence (the v0 rule sentence, no model), and the answer carries the event.
- **Not yet:** server-side watching, other triggers, budgets.

Code: [api/agent/write](../src/app/api/agent/write/route.ts), [src/lib/api/v1.ts](../src/lib/api/v1.ts) (`txRequest`).

## Proof links (update 13)

- **Proof line.** A visual whose words came from a transaction (agent drafts, /try, API v1 `tx`) prints "Checked on Robinhood Chain: lumeo.technology/p/0x8181…bd13" (or "Proof: …" where the full line does not fit) as the last line of the text block, so the scrim, safe area and contrast checks cover it. Copied post texts end with the full link.
- **/p/<tx>.** Reads the transaction again and shows the figure the image must read, the exact amount, token, block and time; "Check a file" compares an original file and its receipt with the chain.
- **/try.** Any transaction, the ready-made kits, PNG or SVG with a receipt. No account, wallet or access code.
- **Receipts** carry `source {chain, tx, block, token, exact}` when the words came from the chain.
- **Reads.** One transaction is cached in memory and in the Cloudflare Cache API (a mined transaction never changes); a miss costs three to five RPC reads (receipt, block time, the token's decimals, symbol and name the first time), retried with backoff; `CHAIN_RPC_URL` or `AGENT_RPC_URL` go first when set.

Code: [src/lib/proof.ts](../src/lib/proof.ts), [src/lib/tx-cache.ts](../src/lib/tx-cache.ts), [src/server/agent/proof.ts](../src/server/agent/proof.ts), [/p/[tx]](../src/app/p/[tx]/page.tsx), [/try](../src/components/proof/Playground.tsx).

## Proof QR and /check (update 14)

- **Why.** A screenshot reposted elsewhere loses the post text with its proof link, and X recompresses the file, so receipts no longer match. A code on the image itself survives both.
- **The code.** Visuals made from a transaction (agent drafts, /try, API v1 `tx`) carry a QR code of `https://lumeo.technology/p/<tx>` (version 6, level M, 41 × 41 modules), drawn by Lumeo's own encoder. It is a tile in the kit's text/ground pair, dark modules on the lighter color, placed in a corner of the safe area clear of the text and the logo's space. Modules are about 4 px on a 16:9 post (at least 3 px), so a phone screenshot of the feed still reads. The safe area and clear space checks include it; the editor keeps it in place and Auto-fix moves text off it. A layout that cannot fit it is planned without it (the proof line stays). The /try and studio switches and API v1 `"proofQr": false` leave it off.
- **/check.** Drop, paste or pick a screenshot or a photo of a screen. The browser finds the code (whole image, then the corners), accepts only a lumeo.technology/p/ link, reads that transaction and shows the figure the image must read next to the image. The image is not uploaded; only the hash is sent. Any other code is named by its host and never opened.
- **Not a signature.** Anyone can copy the code onto another image. The proof is the comparison: the number on the image against the chain, on the page the code opens.

Code: [src/lib/qr.ts](../src/lib/qr.ts), [src/lib/check.ts](../src/lib/check.ts), `placeQr` in [src/lib/layout.ts](../src/lib/layout.ts), [/check](../src/components/proof/CheckImage.tsx).

## 3D video export (update 15)

- **What.** Any passing layout, in any format, as a 16:9 clip (1920 × 1080, 5 or 8 s, 30 fps) where the visual is a slab on a stage in the kit's own colors: it flies in from depth, turns to show its edge while its layers animate in (Rise, Reveal or Zoom), a light sweeps across it, and it lands flat. Studio: Video, then Depth "3D" (live preview). /try: "3D video" preview tab and download (5 s, with a receipt like the image).
- **The landing is the checked layout.** From `restAt` on (the last 1.6 s or more) the card is exactly at rest and its front face maps one to one on whole stage pixels; the face is the layout drawn by the same canvas code as the PNG, scaled to fit (80 % of the width or 84 % of the height). The proof QR keeps at least 2 px per module (story, the smallest, is about 2.4 px; a 16:9 post about 3.8 px), and /check reads it from a frame of the video. Corners are rounded only inside the safe margin.
- **How.** three.js (loaded only for the 3D preview or export), ShaderMaterials without color conversion so kit colors stay exact, frames encoded with WebCodecs into MP4 (H.264; WebM where needed). Nothing is uploaded. Browsers without WebGL 2 or WebCodecs don't show the option.

Code: [src/lib/motion3d.ts](../src/lib/motion3d.ts) (pose, fit, stage colors; tested), [src/components/stage3d.ts](../src/components/stage3d.ts), `layoutToVideo` in [src/components/video.ts](../src/components/video.ts).

## Catch the fake on /check (update 16)

- **Why.** The proof QR survives reposts, but anyone can paste a real code onto a doctored image. Until now /check showed the figure the image must read and left the comparison to the visitor.
- **What.** After the code is found and the transaction read, the browser reads the figure printed on the image (tesseract.js, LSTM, English) and judges it: match, does not match, or unsure (compare by eye). The figure is outlined on the image in green, red or amber. "Check a real one" and "Check a doctored one" draw the example burn in the browser (the second with one digit changed and the real code kept) so anyone can see a fake get caught.
- **How it reads.** One sparse pass over the whole page finds the text; each line holding a number (largest first) is read again on its own at two sizes, as digits, commas and dots only. Readings are compared by value under Lumeo's own format (thousands separators may be dropped by the OCR; the decimal point may not move). The main figure is the tallest number. "Does not match" needs two passes that agree or one reading at 80 % confidence; a single unsure reading never accuses an image.
- **Cost.** Nothing on the Worker: the OCR (about 15 MB: worker, WebAssembly core, model) loads from lumeo.technology/ocr/ only when an image with a code is checked, copied from node_modules at build (scripts/ocr-assets.mjs), never from a third-party CDN. The image is not uploaded.
- **Checked.** The example burn: real (PNG, 62 % JPEG, 40 % JPEG) matches; doctored (same three) does not match; Paper square, Neon story and Forest link preview from /try match.

Code: [src/lib/figure-read.ts](../src/lib/figure-read.ts) (tested), [src/components/proof/ocr.ts](../src/components/proof/ocr.ts), [CheckImage](../src/components/proof/CheckImage.tsx).

## Kit library (update 18)

- Agencies keep one kit per client: up to 40 kits in the studio's browser store (`lumeo.kits.v2`), with a size guard
  that keeps the store under ~4.5 MB so saving never fails silently (src/lib/kit-library.ts).
- `KitSwitcher` (src/components/KitSwitcher.tsx) is the one-click picker in /studio and /design: cards with logo,
  colors and a health badge (`kitHealth`: a typical post planned in the five X formats; n/5 formats pass all six checks,
  the first failing check as the reason). /studio also says it under the kit when the active kit fails.
- Files: `.lumeo-kits.json` holds the whole library (`{ lumeoKitLibrary: 1, kits }`, logos included, no ids). One
  import takes a library, kit or .lumeo design file; identical kits are skipped, name clashes become "Name (2)".
- /design imports into the same store (`importIntoStore`) and both pages follow changes made in another tab
  (`storage` event), so /studio never drops a kit imported in /design. Nothing runs on the server.

## Brand audit on /audit (update 17)

- Up to 10 existing post images, scored against the kit picked with the kit switcher (src/lib/audit.ts, pure and
  tested; src/components/audit/). The six check names are reused, measured on pixels: Logo integrity (kit logo found by
  normalised cross-correlation of its shape at 7 sizes on a 240 px copy, sign ignored, not on top of text), Clear space
  (no text in the found logo's clear space), Color accuracy (at least 75 % of pixels within 30 RGB of a kit color or of a
  blend of two kit colors), Text contrast (each OCR line: ink vs ground inside its box; 3:1 for large type, else the
  kit minimum), Safe area (an X format within ~3 % of the aspect, text and logo inside its safe area), Text limits (at
  most 160 characters, no line under 1.8 % of the short side).
- OCR is update 16's tesseract.js, `readText`: the whole page (auto layout) plus three overlapping bands of sparse
  text, merged (a small line under a huge headline is otherwise lost). About 6 s per image; nothing is uploaded.
- Switching the kit re-scores at once (only the logo search runs again). "Fix it in /design" links to
  `/design#remake=<base64 {t, f, k}>` (fragment only): /design plans a frame from the post's words in its X format with
  that kit, Auto-fixes it if needed, and focuses it.

## Post text and alt text (update 19)

- `CaptionPanel` (src/components/CaptionPanel.tsx) next to every passing visual: /studio (one view), /design (Export tab,
  selected frame at 6/6) and /try. The alt text is built in the browser from the visual's words (`plainAlt`), so it is
  always there; "Write 3 captions" is one call to the art director route: POST /api/ai/brief {kind: "caption",
  headline, support, format, brand?, proof?}.
- Guards (src/lib/caption.ts, tested): every figure in a caption must be exactly a figure on the visual (the parser's
  pattern, no normalising: "91.4M", "91,435,455" and "$LUMEO" are refused when the visual says 91,435,455.49 LUMEO),
  at most 240 characters, no emoji or hashtags, no duplicates, three kept at most; the model's alt text is used only
  when it passes the same figure rule, else the plain one. Nothing else runs on the server.

## Preview on X (update 20)

- `XPreview` (src/components/XPreview.tsx): the layout rendered in the browser (`layoutToBlob`, debounced) inside an
  X post, link card (link preview) or profile header (X banner), drawn at X's web size (600 px column, 516 px image)
  and scaled to fit; dark or light theme; "Whole image" dims what the feed cuts and outlines what X draws over it.
  Studio: a switch above the post, on the same stage. Design: Export tab, selected frame, with a larger view (Esc closes).
- Rules (src/lib/x-preview.ts, tested): X publishes none, so the cautious common ones: a post image is shown whole
  between 2:1 and 3:4, else its middle at the limit; link card 1.91:1 with the domain label over the lower left; profile
  header 3:1 with the 134 px profile photo over the lower left; the ALT label (34 × 20 px, 12 px in) on a post with alt
  text. `cropIssues` names every text line, the logo or the proof QR more than 3 % cut off or covered. Over every
  starter kit, three sentences and three seeds, the engine's passing layouts are clear in post, square, story and X
  banner. Link preview's bottom safe margin is 0.13 (was 0.09), so text ends above X's domain label: before, 180 of
  216 passing link-preview layouts put text under the label of a 27-character domain; after, none, and every kit still
  passes all five X formats (test over every kit and X format).

## Verified by Lumeo badge (update 23)

- src/lib/badge.ts (tested): `badgeSvg(theme)` (200 × 44, Lumeo's mark, "Verified by Lumeo", "Check it on the
  chain", system fonts, gradient id namespaced) and three snippets for a tx hash, each an <a> to /p/<tx> in a new tab:
  `badgeHtml` (the SVG inline: no script, nothing loads from Lumeo), `badgeImg` (an <img> of
  /badge/verified-<theme>.svg) and `badgeMarkdown`. Anything but a tx hash gets no snippet.
- public/badge/verified-dark.svg and verified-light.svg are `badgeSvg`'s output; a test fails if they drift.
- /p/<tx> shows "Put the proof on your site" (`BadgeSnippet`) when the transaction has a burn or mint: both themes,
  HTML / Image / Markdown, Copy. The badge never names a token, ticker or amount.

## Content calendar (update 21)

- src/lib/design/calendar.ts (tested): frames carry an optional `day` (YYYY-MM-DD, kept by save/open and by
  duplicate, so "Every format" copies stay on their day). `planWeek` lays out one frame per filled day with
  `planFrame`, named "Mon 14 Dec · Post image"; `weekFiles` / `weekCsv` build the ZIP: "2026-12-14-mon/01-…png",
  passing frames only, plus week.csv (date, weekday, file, format, words). Days are counted in UTC.
- /design, Write panel, "Several at once": "Plan a week" (start date, seven rows of words + format, "Paste one post per line").
  Export tab: "Week" (days with pass counts, "Export the week (ZIP)").
- Studio's Batch: "Plan as a week in Design" puts the lines and format in sessionStorage
  (src/lib/design/week-handoff.ts, kept apart so Studio does not bundle the design engine) and opens /design.

## One visual, several languages (update 24)

- src/lib/translate.ts (tested): `LANGS` (en, id, es, pt, fr, de: Latin script only, the kit fonts' glyphs),
  `TranslateSchema` and `acceptTranslations` / `translationProblem`: the same figures as the original, character for
  character (none dropped, none added), headline within the format's limit, no emoji, support line only if the
  original has one.
- POST /api/ai/brief {kind: "translate", headline, support?, langs, format, brand?}: one AI call; unusable
  translations are dropped and their languages returned in `missing`.
- src/lib/design/languages.ts (tested): `makeLanguages` copies the frame per language in a column under it (named
  "… · ID"), swaps the headline and supporting line (chain text is never touched), steps longer words down 4% at a
  time until they take no more height than the original (never below `minTextSize`), then runs the checks; if one
  still fails, Auto-fix and a further 8% step at a time. Over the sample and starter kits × 4 X formats × 5
  languages: 120 copies, all pass, none needing Auto-fix.
- /design, Languages panel (language chips, Translate with AI, editable words per language with the reason a
  line is not used, Make N language frames, a result per language: fits / N% smaller / what fails).

## Chart from the chain (update 22)

- src/lib/chart.ts (tested): spec (token, block range ≤ 36,000 blocks ≈ 1 hour, 12 bars, metric), the proof link
  `/chart?t=…&a=…&b=…&n=…&m=…` and its parser, `bucketize` (each Transfer log in exactly one block range; volume
  summed as BigInt; active addresses distinct, the zero address not counted), `chartWords` (headline: the total,
  volume cut to two decimals like the proof page's figure, never rounded) and the log/ABI decoders.
- src/lib/chain-read.ts: the reads run in the visitor's browser against the public RPC (drpc first, the chain's own
  RPC as fallback), 100 blocks per eth_getLogs (the free endpoint's limit), 6 at a time, 3 tries a step, 30 blocks
  behind the head. Any step that keeps failing fails the read: no chart with a gap. Measured: 15 minutes of WETH
  (≈12,800 transfers) in about 3 s; the same range read twice gives the same figures.
- No Worker involved: /chart is a static page, the reads never touch Lumeo's server, so Workers CPU is unchanged.
- src/lib/design/chart-frame.ts (tested): the card as ordinary layers (headline, supporting line, block range, bars,
  baseline, start/end time, logo, QR). Wide formats: words left, bars right; others stacked. The lower left stays
  empty (X's ALT label). Over the sample and starter kits × Post image, Square, Story, Link preview × three metrics:
  all pass the six checks and Preview on X finds nothing cut off or covered.
- Design files accept a QR to /chart as well as /p/<tx>.
- Not built: holder counts. An exact count needs every Transfer since the token was made; at 100 blocks per query
  that is millions of reads. It needs an indexer (or an archive node with wide log ranges).
- Not built: /check reading a chart card's QR (it knows /p/<tx> links only).

## Homepage clarity and use cases (update 26)

- Position: "Lumeo: everything your project shows the world, on-brand and provable." The flow: something happens, an
  on-brand visual comes out, it is ready to post, it can be proven.
- Homepage hero: "Everything you show. On-brand. Provable." with three steps (Lock your brand, Say what happened or
  paste a tx, Post it with proof); How it works uses the same three steps. Features are grouped under Make (Studio,
  Design), Check (Brand audit, Check an image) and Prove (proof pages, chart from the chain, Verified badge).
- /use-cases (src/lib/use-cases.ts, tested): eight examples with example projects only (no ticker, prices or
  tokenomics), each rendered by the layout engine with the sample kit and passing all six checks in its format. Make
  this opens /studio?text=…&format=…; Studio reads it once (readStudioPrefill), then cleans the address.

## Hubs: /b/<project> (update 27)

- A project's official brand page: the kit (logo on dark and light, downloads as the original SVG or PNG and as
  1024 px PNGs made in the browser, colors to copy, typefaces), posts in that kit whose one figure was checked against
  its Robinhood Chain transaction when it was added (each drawn by the layout engine with its proof line and QR and
  linking to /p/<tx>), a Verified by Lumeo badge that links to the Hub, and up to six https links.
- Ownership is rooted in the project's domain, so nobody can publish a fake Hub for it. /hub makes an owner key
  (`lh_` + 43 random characters) in the browser; the domain publishes `lumeo-hub=<slug>;key=<sha256 of the key>` as a
  TXT record at `_lumeo.<domain>` or as `<meta name="lumeo-hub">` on its homepage. Publishing reads that record (DNS
  over HTTPS, then the homepage); a name already held by another domain, or a second Hub for one domain, is refused.
  Edits and take-downs need the key; the server stores and compares only its SHA-256. A lost key is replaced by
  publishing a new record and verifying again, which also locks out the old key.
- Light on the Worker: a Hub page is a small shell; the browser reads /api/hub/<slug> (cached 60 s at the edge) and
  draws the posts itself. Logos are a PNG or a plain SVG (no scripts, handlers, foreignObject or outside links) up to
  300 kB; at most 12 posts, 4 new ones per save. Publishing is limited to 12 tries an hour per address.
- Storage: Neon, table `lumeo_hubs` (db/003_hubs.sql, also created on first use). Without DATABASE_URL Hubs answer 503;
  `next dev` without it keeps Hubs in memory with a demo Hub at /b/demo.
- Code: [src/lib/hub.ts](../src/lib/hub.ts), [src/server/hub/service.ts](../src/server/hub/service.ts) (tested with a fake
  DNS and store), [src/app/api/hub](../src/app/api/hub), [/b/<slug>](../src/components/hub/HubView.tsx),
  [/hub](../src/components/hub/HubManager.tsx).

## Build Record on a Hub (update 27)

- /b/<slug> shows what the project shipped, newest first, read from public sources only: releases and commits of up to
  four public GitHub repos the owner links, and contracts created by the Hub's deployer on Robinhood Chain. Each entry
  shows its source (release tag, commit hash or contract address) and links to it. A record, not a ranking or a score.
- The deployer is vouched for by the domain: the owner record becomes `lumeo-hub=<slug>;key=<sha256>;deployer=0x…`,
  and adding or changing the deployer needs Verify and publish again (an update with only the key is refused).
- Contracts are found from the deployer's nonces (`eth_getTransactionCount`, then the CREATE address of each nonce and
  one batched `eth_getCode`), because the explorer API for chain 4663 needs a paid plan. Contracts made through
  CREATE2 or a factory are not seen, and their date is when Lumeo first saw them.
- GitHub is read without a token (60 calls an hour per address); when that limit is hit, the public Atom feeds
  (`/releases.atom`, `/commits.atom`) are read instead. `GITHUB_TOKEN` is optional (set it as a Worker secret to raise the
  limit). An optional link to the project's page on heyresearch.xyz is a link only: nothing is read from it.
- Light on the Worker: sources are read on demand by /api/hub/<slug>/record, at most every 15 minutes per Hub and by one
  reader at a time (a claim in Neon); the answer is cached 60 s at the edge. No cron job.
- Each ship has a page, /b/<slug>/s/<id>: a post in the Hub's kit with the ship line and a QR to that page, the source,
  the domain verification, the caption, and PNG with its render receipt.
- Storage: `lumeo_hub_ships` and `lumeo_hub_record_state` (db/006_build_record.sql, also created on first use). Code:
  [src/lib/build-record.ts](../src/lib/build-record.ts), [src/server/hub/record.ts](../src/server/hub/record.ts) (tested with fakes),
  [BuildRecord.tsx](../src/components/hub/BuildRecord.tsx), [ShipView.tsx](../src/components/hub/ShipView.tsx).

## Autopilot: drafts from ships (update 30)

- With Autopilot on, a new release or contract on the Build Record becomes a draft: a visual in the Hub's kit and an X
  caption whose figures all come from the source (tag, title, address), with its source link. Commits are listed but
  not drafted (too many); the owner can make a draft from any ship on its page. The first read of a Hub's sources fills
  the record without drafts (history is not news), and at most three drafts are made per read.
- Drafts show in the Hub's Drafts tab for the owner only (the owner key, checked on every call): copy the caption, open
  it in Design as a new frame in the Hub's kit, export PNG with its receipt, mark it posted or delete it. Lumeo never
  posts anywhere; posting to X stays with the owner.
- GPU nodes: when the compute key is set and `AUTOPILOT_GPU=on`, a draft's background is filed as a job on GPU nodes (at
  most four a day per Hub; only palette, size and seed leave the server). Drafts read running jobs (three per call) and,
  once verified, store the output's SHA-256; the ship page then says "Rendered on GPU nodes, verified" with that hash,
  and the receipt names the job. Without it (mock), the background is drawn in the browser.
- Storage: `lumeo_hub_drafts`. Code: [src/server/hub/gpu.ts](../src/server/hub/gpu.ts), [src/app/api/hub/drafts](../src/app/api/hub/drafts),
  [Drafts.tsx](../src/components/hub/Drafts.tsx).

## Remix: community posts on a Hub (update 28)

- A Hub's owner can switch on Community remix. Then anyone can make a post or a meme on /b/<slug> with that Hub's
  locked kit: words, a format, a credit (name or @handle), optionally an image and a transaction. The browser shows it
  laid out in the kit with the six checks; the server runs the same checks again (about 0.2 to 0.5 ms of CPU). A
  background image sits under the kit scrim, whose contrast check already assumes the worst pixel, so it cannot break
  the checks; with an image, a variant that shows a background is picked. With a transaction, the words must carry
  its exact figure (read from the chain).
- Nothing shows until the owner approves it: /hub, opened with the owner key, lists what waits (oldest ten, with their
  images) and what is on the Hub. Approve, reject (the post is deleted) or take down. Approved posts show under From
  the community with their credit; their images load from /api/hub/remix/<id>/image (approved only, cached).
- Abuse limits: no links, domains or 0x addresses in the words or the credit; PNG, JPEG or WebP checked by their first
  bytes, about 160 kB at most (the browser shrinks it first); a 260 kB body limit; 6 sends per Hub and 20 in all per
  address per hour; per Hub at most 50 waiting and 200 a day. No sender address is stored.
- Storage: table `lumeo_hub_remix` (db/004_hub_remix.sql, also created on first use); taking a Hub down deletes its
  remixes. Code: [src/lib/remix.ts](../src/lib/remix.ts), [src/server/hub/remix.ts](../src/server/hub/remix.ts) (tested),
  [src/app/api/hub/remix](../src/app/api/hub/remix), [Remix.tsx](../src/components/hub/Remix.tsx).

## Telegram bot (update 29)

- Send the bot a sentence (or `/make <sentence>` in groups): it checks the words with the six checks in the chat's kit,
  picks the first format they pass in (16:9 post, square, X banner), and answers with the caption and Open the visual,
  a link to /v that draws the visual in the browser with Download PNG, Another layout and Edit in Studio.
- Send a Robinhood Chain transaction (the hash alone, or an explorer or /p link): the sentence and the figure come from
  the chain; the visual carries the proof line and QR, the caption ends with the /p link, and a Proof page button.
- `/kit <name>` uses the kit of the Hub at /b/<name> for that chat; `/kit sample` goes back to the sample kit;
  `/kit` shows the current one. Only a SHA-256 of the chat id is stored (table `lumeo_tg_chats`, db/005).
- Webhook: POST /api/telegram, off (503) until the Worker has TELEGRAM_BOT_TOKEN, and without these answers until
  TELEGRAM_POSTS is "1" (Brand alarm uses the same bot, docs/chain-hub-plan.md). Every request must carry the secret made
  from the token in Telegram's `X-Telegram-Bot-Api-Secret-Token` header (compared in constant time), or it is refused
  (401). 30 messages per chat per 10 minutes. Neither the token nor messages are logged.
- Workers Free: the bot does not send the image as a photo. Rasterizing a visual on the server (a WASM renderer with
  fonts) costs far more than the 10 ms of CPU a request gets, so the image is drawn in the visitor's browser at /v.
  Sending the PNG in the chat needs a server-side renderer, which needs Workers Paid.
- Code: [src/lib/telegram.ts](../src/lib/telegram.ts), [src/server/telegram/bot.ts](../src/server/telegram/bot.ts)
  (tested with fakes), [src/app/api/telegram](../src/app/api/telegram), [/v](../src/components/VisualView.tsx).

## The editor's left rail (workspace stage 2)

- src/components/design/Rail.tsx: the rail (Write, Kit, Templates, Cards, Languages, Layers) and its panels. A panel
  mounts on its first visit and is then hidden, not removed, so half-typed forms stay and the Agent keeps watching.
  On a phone the same rail is at the bottom and also opens the right side ("Design").
- src/lib/design/write.ts (tested): a frame may carry the `sentence` it was laid out from (kept by save/open, left out
  of templates). `layoutOf` tells whether a frame still is one of the engine's layouts; only then does typing in Write
  change it. `relayFrame` swaps its layers in place and refuses a frame with a picture, a chain figure or a proof QR.
  `planLines` makes one frame per line, 12 at most.
- src/components/design/Frames.tsx: the strip of frames under the canvas. It draws again only for a frame whose check
  report changed.

## Installable app (update 25)

- A web app (PWA), not a native installer. public/manifest.webmanifest: name Lumeo, standalone, start_url /studio,
  ink theme and background (#0b0a0a), icons 192, 512 and maskable 512 plus a 180 Apple icon (scripts/pwa-icons.mjs
  makes them from public/lumeo-icon.svg), shortcuts to Studio, Design and Check, wide and narrow screenshots.
- public/sw.js, registered in production only (src/components/pwa/RegisterSw.tsx; in development it unregisters any
  leftover worker). Pages always come from the network, and the offline page (public/offline.html, "Lumeo needs a
  connection") shows only when that fails. Cached: Next's content-hashed /_next/static/ files and the shell files,
  nothing else. Never /api, /p/, /chart, other origins or non-GET.
- Updates: scripts/sw-version.mjs stamps .open-next/assets/sw.js with the build id after the OpenNext build. A deploy
  is a new worker: it takes over at once and deletes every older lumeo-* cache. As pages are never cached, no page can
  point at chunks a deploy removed.
- All static assets: the manifest, worker, icons and offline page are served from Workers assets before the Worker
  runs, so no Worker CPU.
- Install button (src/components/pwa/InstallApp.tsx, src/lib/pwa.ts, tested): in the site header and its mobile menu.
  It is a real install where the browser fires beforeinstallprompt (Chrome, Edge), short steps on Safari (macOS: File,
  Add to Dock; iOS: Share, Add to Home Screen), nothing on Firefox, and nothing once Lumeo runs as the app.
- Checked: Chrome reports no manifest or installability errors. /studio, /design and /check do not scroll sideways at
  1024×768, 1280×800, 1440×900 or 1920×1080. To make that true, the Design top bar is shorter below 1280 px.
  Window controls overlay is not used.

## Today: the loop already exists

Every Lumeo job already runs the loop an agent needs: plan, do the work on a GPU node, check the result, and plan again or drop it when a check fails.

| Step | What happens today | Where |
|---|---|---|
| Parse | The announcement is split into a headline, an optional supporting line and its figures. Figures are kept exactly as typed. Rule-based, no model. | [src/lib/parse.ts](../src/lib/parse.ts) |
| Plan | The layout engine places the logo, text and scrim from the brand kit and the format's safe area. If text would touch the logo's clear space, it shrinks the text area and plans again (two tries). | [src/lib/layout.ts](../src/lib/layout.ts) |
| Render | A background-only job (model, prompt, palette, size, seed) is filed asynchronously on a GPU network. The network calls back with a signed webhook. The logo, the headline and the kit name never leave Lumeo. | [src/lib/background.ts](../src/lib/background.ts), [api/generate](../src/app/api/generate/route.ts), [api/compute/webhook](../src/app/api/compute/webhook/route.ts) |
| Verify | Six brand checks: logo integrity, clear space, color accuracy, text contrast, safe area, text limits. Each check has its own action on failure: discard, re-plan or add a scrim. | [src/lib/layout.ts](../src/lib/layout.ts) |
| Compose | The logo and text are drawn in the browser over the rendered background. | studio |

Live compute is off until the compute keys are set; without them the studio runs in mock mode.

**What it is not yet:**
- It is not an AI agent: Parse and Plan are rules, not a model.
- It acts only when a person types.
- It has no budget of its own.

## The agent: four additions

The principle: **the agent gains initiative and judgment, and the rules keep the final say.** Every output still has to pass the six checks.

### 1. Triggers (initiative)

The agent starts work without anyone typing. Sources to consider for v1:
- The project's own posts on X (read-only access).
- On-chain events of the project's token, for example a verified contract or added liquidity.
- A schedule, for example a weekly recap.
- A typed prompt, as today.

Each trigger becomes a **brief**: the announcement text and the formats to make. In v1 the agent **never posts by itself**. Drafts go to an approval queue in the studio.

### 2. Judgment (a model in Parse and Plan)

A language model turns a trigger into a short announcement that fits the format's character limit. It also chooses the formats, the layout variant and the background mood from the kit's tone.

Guards:
- **Figures stay exact.** Every figure in the draft must appear in the source. If one does not, the draft is discarded. Parse already finds figures; the agent compares them with the source.
- **The model proposes, the engine decides.** The deterministic layout engine places everything, and the six checks still run on every output.
- **The model never touches the logo file.**

### 3. GPU nodes (render, retry, receipt)

Render jobs keep using the GPU network's job API as today: filed asynchronously, answered by a signed webhook, and charged only once the result is verified. The agent adds:
- **Retries.** When a job fails, times out or fails a check, the agent files a fresh job with a new seed, up to a limit the project sets.
- **Receipts.** Every accepted render records its output hash. This is the same `outputHash` the creator rewards receipt uses (see [contracts/README.md](../contracts/README.md)).

Matching jobs to machines is the GPU network's job. Lumeo chooses the model, size and seed; it does not pick individual machines, and public copy should not claim it does.

### 4. Budget (credits in $LUMEO)

Each project's agent spends from the project's credit balance. Credits are paid in $LUMEO, as the site already says.
- The project sets a **daily spend cap**, and the agent stops when it reaches it.
- In v1 the agent holds **no private keys**: the project tops up credits itself.

## One run, start to finish

1. **Trigger**, for example a new post by the project.
2. **Brief.** The model drafts the text and picks formats; figures are checked against the source.
3. **Plan.** The layout engine, using the kit and each format's safe area.
4. **Render** on GPU nodes: background only, async, signed webhook.
5. **Verify** with the six checks, then re-plan, add a scrim or discard. A failed render is retried with a new seed.
6. **Approval queue.** The project reviews the drafts.
7. **Compose** in the project's browser when it opens the draft. The logo never leaves the browser.
8. **Post**, by the project. Automatic posting comes later, only if the project opts in.
9. **Receipt** (post id, wallet, output hash, round). This feeds creator rewards.

## Safety rails

| Rail | Why |
|---|---|
| Rules decide, the model suggests | A model can be wrong; the six checks and the layout engine are deterministic. |
| Figures copied exactly | A token project must never see a number it did not write. |
| The logo stays in the browser; GPU nodes see only prompt, palette, size and seed | This holds today, and the agent keeps it. |
| Human approval by default | Nothing is posted in a project's name without its yes. |
| Spend caps | A loop cannot drain a project's credits. |
| Read-only X access in v1 | Posting needs a separate, explicit permission later. |
| Activity log | Every trigger, draft, job, check result and spend is listed for the project. |

## Creator rewards

Posts the agent drafts and the project approves count like any other post: they must be paid with credits and pass all six checks. The anti-farming rule still holds: every format's maximum reward stays below its credit price. An agent that spams posts therefore loses money instead of earning it.

## Phases (no dates)

0. **Today.** A manual pipeline: a person types, Lumeo plans, renders, checks and composes.
1. **Draft agent.** Triggers, model briefs and the approval queue. No automatic posting.
2. **Nodes and budget.** Retries, output-hash receipts, credits and spend caps.
3. **Opt-in posting.** Automatic posting per format for projects that ask for it, with the activity log.

Phase 1 is under way: v0 (triggers and the approval queue) and v1 (AI-written options with the figure guard). Public copy calls it "Agent v1" and says it never posts.

## Open decisions (owner)

1. **Model.** Which language model, and where it runs.
2. **Triggers for v1.** X posts, on-chain events, a schedule, or a subset.
3. **Automatic posting.** Ever, and for which formats.
4. **Credits.** Price per job and the default spend caps.
5. **Composing without a browser.** Keep composing browser-only, which means every post needs an approval click, or add a worker the project controls.
6. **X access.** Which permissions to request, and when.
