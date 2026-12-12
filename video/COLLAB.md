# Collab announcement video

A reusable 16:9 video (1920x1080, silent, about 20 s) for announcing a collab, made entirely in motion graphics. The code is in `src/Collab.tsx` and the entry is `src/index-collab.tsx`. The default props are a made-up partner called "Partner", and that demo is rendered at `brand/video/lumeo-collab-template-demo.mp4`.

Scenes:
1. Sparks gather into the Lumeo mark.
2. The "Lumeo × Partner" lockup.
3. The partner's kit fills in the way Lumeo builds one from a link, and a post draws itself in that kit.
4. The same post as a story, a square and a 16:9 post.
5. A sunset line sweeps across into the end card with the CA chip.

The subtitle lines run along the bottom from scene 3 until the sweep.

Every post on screen is drawn by the site's own layout engine using the partner's kit, so the posts are real Lumeo output. That's also why a render needs `--config=remotion.site.config.js`.

## Swap in a real partner

1. Put their logo in `public/collab/`. Prefer SVG; PNG also works. It sits on their background color, so pick the version made for that background.
2. Get their colors: paste their site or X handle into Lumeo's "kit from a link" and copy the four hex values from the review panel.
3. Write a props file. Keep partner files out of git if they aren't meant to be public.

```json
{
  "partnerName": "Acme",
  "partnerLogo": "collab/acme.svg",
  "logoAspect": 1,
  "partnerColors": { "ground": "#0F1B2D", "accent": "#2EC4B6", "text": "#F2F5FA", "extra": "#FFD166" },
  "partnerUrl": "acme.example",
  "lines": ["Acme is coming to Lumeo", "Its brand kit, built from one link", "Every Acme post, in its own colors"],
  "post": "Acme × Lumeo: Every post, on brand",
  "endLine": "On brand, together."
}
```

- `lines`: 2 to 4 short lines, one per beat. Only say what the collab actually does.
- `text` has to be readable on `ground`, or the engine picks a weaker layout and the "6/6 brand checks" pill is left out.
- `logoAspect` is width over height. Use it for a wide wordmark.
- `post` and `endLine` are optional. The defaults are shown above.

4. Render:

```powershell
cd video
npx remotion render src/index-collab.tsx Collab ../brand/video/lumeo-collab-acme.mp4 --props=collab-acme.json --codec h264 --crf 18 --config=remotion.site.config.js
```

To check the frames before a full render, use `npx remotion still` with `--frame=117` (lockup), `--frame=294` (hero) and `--frame=571` (end card).

## Other hosts

The left side defaults to Lumeo (its mark, lumeo.technology, the tagline and the CA). The same template can announce a collab for another brand:

- `host`: `{ name, logo, ground, text, url, ca, tagline }`, all optional apart from `name`.
- `palette`: four hex stops for the gradient. It replaces the sunset in the headline, the sparks, the sweep and the CA chip.
- `card`: a Lumeo card spec (`src/lib/cards.ts`). The formats beat then shows that card in the partner's kit instead of the post. `src/index-idlex.tsx` passes the Idlex stats card this way.
- `hero: "merge"`: swaps scenes 3 and 4 for a beat where the two brands' color fields slide in, meet at a seam and settle into one co-branded card. The video is then about 18 s long.

If the assets live outside this repo, pass `--public-dir=<folder>` and give the logo paths relative to that folder.
