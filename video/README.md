# Lumeo ad video

A 25-second ad made with [Remotion](https://www.remotion.dev).

- **Formats:** two compositions from the same scenes, `Ad16x9` (1920×1080) and `Ad1x1` (1080×1080).
- **For paid ads:** it has no crypto wording, names no compute network, and does not use the word "idle".
- **Look:** a near-black ground with grainy diagonal light beams, a dark glass launcher panel and two-tone headlines (white, then muted), all in the Lumeo sunset colors.

## Script

| # | Time | On screen | Text |
|---|---|---|---|
| 1 | 0–3.3 s | Headline over bright beams. The word "off-brand." arrives scattered, snaps into line and turns sunset. | Every post needs a visual. *Most come out off-brand.* |
| 2 | 3.1–6.7 s | The mark draws itself ray by ray; the wordmark slides out. | One brand kit. *Every visual, on-brand.* |
| 3 | 6.5–11.1 s | A launcher panel. A prompt is typed, the formats list rises, and X banner is chosen (↵). | Type one line. *Pick your formats.* |
| 4 | 10.9–15.5 s | Noise denoises into the background (step 01→25/25). The safe-area guide shows, then the logo and headline land inside it. | Rendered on GPU nodes. *Composed in your browser.* |
| 5 | 15.3–18.7 s | The finished banner. Six check chips tick in: logo integrity, clear space, color accuracy, text contrast, safe area, text limits. | Checked before it ships. 6/6 CHECKS PASS |
| 6 | 18.5–21.8 s | Five format frames fly in tilted and settle flat. | One brand. *Every visual.* |
| 7 | 21.5–25 s | End card: mark, wordmark, URL pill. | Brand kit in. *On-brand visuals out.* lumeo.technology |

## Commands

```
npm install
npm run studio                 # preview and scrub in the browser
npm run render:16x9            # out/lumeo-ad-16x9.mp4
npm run render:1x1             # out/lumeo-ad-1x1.mp4
node scripts/stills.mjs Ad16x9 40,300,620   # review stills in out/stills
```

## $LUMEO launch posts (X only)

`LaunchCA16x9` / `LaunchCA1x1` (contract live, 16 s, never shows an address), `LaunchSupply` (burned, 17 s; its
lock scene is off), `LaunchVault` (holder vault mechanism, 36 s) and `LaunchDex` (Dex paid, 14 s). Unknown figures are `null` constants at the top of each file
and render as dashed slots with a DRAFT stamp until filled in. Post text and render commands:
[../brand/video/launch-tweets.md](../brand/video/launch-tweets.md). None of this goes on the site.

The video has no sound. Add licensed music or a voice-over in the ad tool or in an editor.

Remotion is free for individuals and companies of up to 3 people. Larger teams need a company license.

## Build log (tech-update series on X)

`src/BuildLog.tsx` is the template (opening card "Build log #N", one to three recorded sections, end card);
`src/BuildLogs.ts` holds each post's props, registered as `BuildLog7`, `BuildLog8`, ... A post is made only after the
tech session's `update-N-shipped.md`, from recordings of lumeo.technology made with `scripts/record-buildlog.mjs`
(it hides the header's contract-address chip; downloads land in `<out>/downloads`). Sources are kept in
`brand/video/buildlog/`; copy them into `public/rec/` before rendering:

    cp ../brand/video/buildlog/*.mp4 public/rec/ && cp -r ../brand/video/buildlog/b8-zip public/rec/
    npx remotion render src/index.ts BuildLog7 ../brand/video/lumeo-buildlog-7.mp4 --codec h264 --crf 18

Post texts: `brand/video/buildlog-posts.md`.
