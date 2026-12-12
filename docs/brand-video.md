# Brand video (update 49)

In Studio, pick Brand video in the card type row (or open `/studio?card=video`), choose a template, write one sentence, and the video plays in the active kit. The preview is Remotion's Player, so editing costs no render. Export makes an MP4 in the browser.

Stills of the four templates at their message key frame (frame 178): `brand/video/brand-video/`.

## Templates

All four run 9 s at 30 fps: an intro, a pixel wipe, the message, a second wipe, and an end card with the logo, the kit name, and the kit's handle and disclaimer when it has them.

| Template | Message scene |
| --- | --- |
| Announcement | The headline huge on two lines, the last line in the accent (from PremiumAd), the support line under it |
| Number reveal | The first clear number in the sentence (the layout engine's `statFigure`), rising character by character, then the whole sentence |
| Update | The part before the colon as a title, each item after it with a tick |
| Collab | Your mark × the partner's logo (uploaded, on a white tile) or the partner's name, then the news |

The look comes from the team's own videos: the faint pixel grid with a few lit cells and the soft glows from Update 46, and the pixel wipe that grows from the top left and shrinks away the same way. The wipe uses the kit's accent and extra colors instead of Lumeo's sunset.

Formats: 16:9 at 1920 × 1080 (default), square 1080 × 1080, story 1080 × 1920, each with the safe area of the matching post format.

## Rules carried over from the cards

`src/lib/brand-video.ts` places every word and logo of each scene at rest, then runs the checks on the key frames where each scene has settled: 46 (intro), 178 (message), 262 (end). Both wipes stay clear of those frames, which a test asserts. The composition (`src/components/brand-video/BrandVideo.tsx`) only moves things into the planned places, so the checked frames are the frames that play and export.

- Logo: the kit's own file at its own proportions, moved and scaled only. The partner's logo is drawn as uploaded.
- Figures: drawn exactly as typed. The number reveal never counts up through other values.
- Checks: logo, clear space, colors (kit colors only, plus the partner's white tile), contrast (against the ground and against the glows at their strongest), safe area, text fit, figures, and the kit's own rules when it has them. Export stays off until all pass.

## Renderer

A Cloudflare Worker can't run Chromium or ffmpeg, so the render happens somewhere else. The three options:

| | Web renderer (in the browser) | Remotion Lambda | Own render service (Cloud Run, Fly) |
| --- | --- | --- | --- |
| Infra cost per 9 s 1080p video | $0 | about $0.003 to $0.005 of Lambda, plus S3 (estimated from Remotion's 1-minute 1080p example at $0.017 to $0.021) | about $0.002 to $0.01 per video on per-second billing, plus any warm instance (estimate) |
| Speed | 14.6 s for the 9 s 16:9 announcement on the dev machine, from click to file; slower on phones | about 10 to 20 s plus a cold start | 20 to 40 s on 2 to 4 vCPU (estimate) |
| Setup | none: one npm package, `@remotion/web-renderer` | AWS account, IAM role and user, access keys as Worker secrets, deploy the function and the site bundle to S3, check the concurrency quota (new accounts can start at 10) | a container with headless Chrome and `@remotion/renderer`, a queue, storage (R2), and auth from the Worker. Remotion's own Cloud Run package is alpha and "not actively being developed" |
| Privacy | the logo never leaves the browser, like the rest of Studio | the logo and kit go to AWS | the logo and kit go to the service |

Chosen: the web renderer. It has been stable since Remotion 4.0.491 (the repo is on 4.0.542), it encodes with WebCodecs through Mediabunny (the same encoder Studio already uses for card videos), it costs nothing to run, and it keeps Studio's promise that the logo stays in the browser. Its limits: it needs WebCodecs (Chrome 94+, Firefox 130+, Safari 26+), CSS filters don't render in Safari (the templates use none), and only some CSS is supported, so the templates stick to transforms, opacity, gradients, SVG and `<Img>`. If teams later want renders from the API or the agent (no browser), Lambda is the next step: the composition and the plan don't change, only the call that renders them.

Tested in the browser: the 16:9 announcement exported as a 3.8 MB H.264 MP4, 1920 × 1080, 9.0 s, with the site fonts, the logo and the pixel wipe intact.

## Remotion license

From remotion.dev/license and its pricing and FAQ pages (read 2026-12-12):

- Free license for individuals and companies of up to 3 people, contractors included. All features, commercial use allowed.
- Above 3 people, a Company License. For a SaaS where users render from our templates it's Remotion for Automators: $0.01 per render, billed in blocks of 1000, with a $100 a month minimum. Enterprise starts at $500 a month.
- Automators covers `renderMediaOnWeb`, Lambda, Cloud Run and embedding `<Player>`. Lumeo already embeds the Player on the landing page (`ScenePlayer`), so that use falls under the same license question. Previews in the Player don't count as renders.
- Users rendering our templates is allowed. Users uploading their own Remotion code is not (Studio doesn't allow it).
- The web renderer sends usage telemetry with the license key, and that can't be turned off.

What Lumeo needs: the owner decides whether the free license applies (3 people or fewer) or buys Automators. Either way the owner sets `NEXT_PUBLIC_REMOTION_LICENSE_KEY` in the build environment: `free-license` for the free tier, or the key from the Remotion dashboard. It's a public key that ships to the browser, and since `NEXT_PUBLIC_` values are inlined at build time it has to be set where `next build` runs, not only as a Worker secret. Until it's set, export works in development (Remotion logs a warning) and is switched off in production with a "coming soon" note; the preview works either way.

## Files

- `src/lib/brand-video.ts`: templates, formats, timeline, the planner and the key-frame checks
- `src/components/brand-video/BrandVideo.tsx`: the Remotion composition
- `src/components/brand-video/BrandVideoStudio.tsx`: the Studio mode (Player preview, checks, MP4 export)
- `video/src/index-brand.tsx`: stills of the templates in four starter kits, rendered with the site config
- `tests/brand-video.test.ts`

## Series (update 49b)

A brand video should look like the last one from the same team. So a team sets up a series once, and after that each new video only fills slots.

**What a series locks.** Template, kit, pace and transition. With those fixed, so is every box, the size ladder of every slot, every scene's length, every entrance (same curve, delay and stagger) and every cut. The writer can't move, resize or recolor anything. `planSeries` hashes all of it into a `lockId`, and two videos of one series in one format have the same one.

**First template: Data update.** 16 s at 1920 x 1080 (square and story work too), four scenes:

| Scene | Frames | What it shows | Key frame |
|---|---|---|---|
| Title | 0-120 | logo and a small mono kicker, then a two-line headline; line 2 in the accent | 92 |
| Proof | 120-290 | a table of 3 or 4 rows (label left, value right, optional source link under the label), with the source in the kicker | 262 |
| Takeaway | 290-390 | one sentence on a full-bleed card in the accent, running to the extra | 362 |
| End | 390-480 | the logo, the URL, the CA in a chip, plus the kit's handle and disclaimer if it has them | 472 |

Brisk pace: 90/120/80/70 frames, 12 s. Transitions: the pixel wipe from the brand video, or a color sweep.

**Slots.** Kicker (40 characters at most), headline line 1 and line 2 (one line each), source label, proof rows (label, value, optional http(s) link), takeaway (up to three lines), URL, CA (0x address or a Solana address).

**Too long.** Each slot has a ladder of sizes, for example 156, 136, 118 and 100 px for the headline. Text that doesn't fit takes the next step down. Both headline lines share one step, and so do all the values in a table. Below the last step the slot is refused with a reason ("Headline line 2 is too long for this series: cut about 9 characters"). Text never moves to another box and the layout never changes.

**Values are never rewritten.** A row value is drawn exactly as typed, read from a source, or taken word for word from the sentence. The Figures check compares what is drawn with what was entered. An AI draft can propose labels, the kicker, the headline and the takeaway. A row it proposes survives only if its value appears in the sentence character for character, and any other slot that brings in a new figure is emptied (`acceptDraft`). Without AI, `draftSlots` splits the sentence: one row per part that carries a figure, with the figure itself as the value.

**Checks on every render**, on each scene's key frame: logo (the kit's own file at its own proportions), clear space, colors (kit only), contrast (the ground and its glows, and the takeaway card against each of its stops), safe area, slots (filled, inside their box and on their ladder), figures and the kit's own rules. When nothing reads on accent-to-extra, the card falls back to the accent alone, then the extra alone, then the text color. All ten starter kits pass.

**Consistency test.** `tests/brand-series.test.ts` plans two different Lumeo updates (3 rows and 4 rows, with and without an end-card URL) in all three formats. It checks that they share the timeline, every scene's layout boxes, the sizes and the `lockId`, and that a different pace or transition gives a different `lockId`.

**Dogfood.** `video/src/index-series.tsx` holds updates 48 and 46 as "Lumeo updates" in the Lumeo kit (ember accent, rose extra), with figures taken from the shipped notes. Line 2 is solid ember: rose drops below 4.5:1 on the rose glow, so the check leaves it off the type and the sunset goes on the takeaway card. Stills of both side by side, on the same key frame: `brand/video/brand-series/pair-{title,proof,takeaway,end}.png`.

**In Studio.** Brand video opens on Series. Set a series up once for the active kit (name, pace, transition; the template is Data update), and it shows as locked from then on. Fill the slots by hand, or from one sentence: with AI when the deployment has it, through `POST /api/ai/brief {kind: "slots"}` and `acceptDraft`, otherwise with the plain split. A slot that doesn't fit shows its reason right under the field. The Player previews the exact video, and Export MP4 renders it in the browser the same way the quick video does (checked: Midnight kit, 1920 x 1080, 16 s, 5.1 MB in 24 s). Series and their last slots are kept in this browser, per kit. Quick video keeps the four one-off templates.

**Later.** A "read" source for a row (a chain read or a PnL check) that fills the value and keeps the link. Series saved to the account rather than only to the browser.

Nothing paid. The renderer and the license are the same as for the brand video above.

## Intro video for the series

`brand/video/lumeo-brand-video-series.mp4`: 48 s, 1920 x 1080, with original music (`video/scripts/series-music.mjs`, 120 BPM, so every cut lands on a downbeat). Code: `video/src/SeriesIntro.tsx`, entry `video/src/index-series-intro.tsx`. Stills of each scene: `brand/video/series-intro/`.

The owner asked for a launch film at the level of a reference they sent. It follows that film's structure and Lumeo's quiet style (`brand/x/STYLE-premium-study.md`): paper with the faint grid, a numbered mono eyebrow, Bricolage at 500 with line 2 in the sunset, one glow per scene, and dark product cards. The reference's look, assets and name aren't used.

| Bars | Scene | What's on screen |
|---|---|---|
| 0-2 | Open | The burst alone, then the wordmark opens beside it |
| 2-6 | 00 Introducing series | "Your updates, / one format." Updates 46, 48 and 49 fall into one stack, and the slot boxes line up on top |
| 6-9 | 01 Set up once | "Set it once. / Post it daily." The series card is filled in and locks: Data update · Standard, 16 s · Pixel wipe |
| 9-12 | 02 Slots | "Fill the slots. / Nothing moves." Line 2 grows from "every feed." to "every feed you post to." and steps down from 156 to 136 px in the same box |
| 12-15 | 03 Figures | "Numbers stay / exactly yours." An AI draft for update 48: the 13, 5 and 7 rows are kept, and a made-up "2x" row is dropped by `acceptDraft` |
| 15-18 | 04 Checks | "Every frame, / checked." The four key frames of update 49 and the plan's seven checks |
| 18-21 | 05 One look | Updates 48 and 46 play frame for frame together through the pixel wipe, with the same lock |
| 21-24 | End | The Lumeo logo, "Brand video, in series.", lumeo.technology/studio and the CA |

Everything shown is the product itself. Each video frame is `SeriesVideo` drawn from `planSeries`, the panels use the Studio's own labels, and the checks, sizes and lock come from the plan.

## Identity tools film

`brand/video/lumeo-identity-tools.mp4` is the video for the logo pattern, the brand sheet and the Signal palette.
- Length and size: 48 s, 1920 x 1080.
- Music: original, from `video/scripts/identity-music.mjs`. It runs at 120 BPM with its own chords, so cuts land on downbeats.
- Code: `video/src/IdentityFilm.tsx`, entry `video/src/index-identity-film.tsx`.
- Stills of each scene: `brand/video/identity-film/`.

It keeps the series intro's styling rules:
- paper with the faint grid;
- a numbered mono eyebrow;
- Bricolage at 500, with the second phrase in the sunset;
- one glow per scene;
- dark product cards;
- blur cuts, with the sunset pixel wipe at bars 6, 12 and 16;
- the end card with the URL pill and the CA.

The layout is its own, as the owner asked. The intro puts the title on the left and the product on the right. Here every chapter centres a one-line title at the top and puts one large object under it.

| Bars | Scene | What's on screen |
|---|---|---|
| 0-2 | Open | The mark alone, then it tiles out across the frame as the full-tile pattern |
| 2-6 | 01 Pattern | "Your mark, as a pattern." The four presets on one frame, one per bar, with the preset switch under it |
| 6-9 | 02 Whole mark | "Turned and mirrored. Never redrawn." The mark turns a quarter at a time, then mirrors. Beside it is the logo check: 66 of 66 tiles in square cells, and 0 stretched |
| 9-12 | 03 Behind posts | "Behind the words, still readable." Three real posts on Logo tile, close-up and pos/neg, each at 12.3:1 worst-case text contrast |
| 12-16 | 04 Brand sheet | "One kit. One sheet." The Lumeo sheet as `drawBrandSheet` drew it. Its header and five panels come in on beats, then the PNG, PDF and pattern downloads |
| 16-18 | 05 Signal | "Black, white, grey. One signal." The strip with `signalPairs` values: 19.8, 7.0 and 5.9:1 |
| 18-21 | 06 In Studio | "In Studio, on every kit." The Background row steps through the four logo styles on a live post, next to the Brand sheet and Signal palette buttons |
| 21-24 | End | The Lumeo logo, "Your logo, as a system.", lumeo.technology/studio and the CA |
