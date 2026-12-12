# Post: Lumeo's bio, as a video

Video: `brand/video/lumeo-bio-no-gpu.mp4` (32 s, 1920x1080, house style from the Hub film). Stills are in
`brand/video/bio/`.

The bio is "Brand in the browser. Pixels on shared GPUs. One brand, every visual." This cut leaves out the GPU line and
its chapter. On 12 Dec 2026 production was still in mock mode: no GPUNODE_* secrets, 0 Lumeo jobs on the Idlex
Explorer. Don't post the GPU line, or the main post with it below, until a Lumeo sd15 job shows on the Explorer as
"Partner job · Lumeo (unpaid)". Once one does, render `lumeo-bio.mp4` with chapter 03 from that job (see
`video/src/index-bio-film.tsx`).

Figures in the video: 13 export formats (`src/lib/formats.ts`), 14 languages (`src/lib/translate.ts`), six checks
(`src/lib/audit.ts`). The kit is what `POST /api/kit/from-link` read from lumeo.technology on 12 Dec. The Wrapped cards
are the ones in `brand/x/wrapped/`, made from real public wallets.

Rules: American English, no emoji, no hashtags, no price or return talk. No URL and no CA in the main post; both go in
the first reply. Post between 20:00 and 23:00 WIB (8 to 11 AM Eastern). A person posts; nothing here is posted by a
session.

## Main post, now (no GPU line)

```
Lumeo, in two lines.

Brand in the browser. Paste your site's link and Lumeo reads your logo, colors and fonts. Lock the kit once. Nothing to install.

One brand, every visual. One sentence becomes posts in 13 formats and 14 languages, each checked six ways against your kit.
```

## First reply

```
Try it: lumeo.technology/studio

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## Main post, later (only after a verified partner job, with lumeo-bio.mp4)

```
Lumeo, in three lines.

Brand in the browser. Paste your site's link, lock your logo, colors and fonts once.

Pixels on shared GPUs. Lumeo's images render on Idlex GPU nodes as a partner job, and each one is on Idlex's public Explorer.

One brand, every visual. 13 formats, 14 languages, six checks on everything.
```

Lumeo and Idlex are two separate teams. Don't write "same team", and don't say Lumeo pays for the jobs, uses FLUX on the
nodes, or runs at any scale.
