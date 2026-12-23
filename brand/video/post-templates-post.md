# Design canvas post templates: one post

Video: `brand/video/lumeo-post-templates.mp4` (1920 x 1080, 30 fps, 25 s, with sound).
Post between 20:00 and 23:00 WIB (8 to 11 AM ET). No link in the main post; it goes in the first reply. No CA anywhere: not in the film, the post or the reply. The tweet text was written by the owner's side; don't change it.

## Main post

```
Your project ships something every week. The graphic for it still takes an hour.

The Lumeo design canvas now has ten post templates: release, event, milestone, weekly recap, hiring, heads-up and more. Pick one, type your sentence, and it comes out in your brand kit.
```

## First reply

```
lumeo.technology/design
```

## Where it comes from

- The posts in the film are laid out by the site's own engine, the way the canvas Rail lays out its picks: the ten entries of `POST_TEMPLATES` (`src/lib/templates.ts`), each sentence planned with `planLayouts` and the parser (what `layoutsFor` runs) at seed 7, its template's layout picked, and drawn with `layoutToSvg`. The six check names under the built post are the layout's own checks.
- The brand kit is made up: Orvane, pine ground, lime accent, cream text, a teal extra, and an open O for a mark. Its typed sentence is "New release: the Orvane app is now on mobile".
- Scenes: the templates whose scene is a soft light (glow, mesh, spotlight, aurora, calm, horizon) are shown on a crisp scene the engine also has (the kit's mark as a pattern, the split or the halftone), so the film has no soft colour clouds. Layouts, sentences and the kit are the templates' own.
- The look is "darkroom prints": a warm charcoal studio lit from above, with a softbox strip, fine linen hairlines that fade with the light, grain and a vignette. Each post is a glossy print with a bright bezel, a top light, a passing sheen, layered shadows and its reflection on the floor. The camera pushes in slowly with parallax, things land on springs with a little overshoot, and every cut is a slanted blade of light that wipes the next shot in. The glossy 3D coin is the only 3D.
- Story: the coin under "Your project ships every week. / The graphic still takes an hour."; ten tiles fan out and Release is picked; the starting sentence is replaced with a typed one and the post lays itself out again, layer by layer, with its six checks; Release, Event, Big news, Weekly recap, Hiring and Heads-up land on a stack in the same kit; the end card says "Ten templates. / One brand kit." with lumeo.technology/design.
- No CA, prices, charts or real project names. The music is ours: `video/scripts/post-templates-music.mjs`, "Darkroom", 120 BPM in D minor, a paper flick per tile, a key per letter, a mallet note per layer, a blip per check and a chord stab per post.

## Render it again

From `video/`:

```
node scripts/post-templates-music.mjs
npx remotion render src/index-post-templates.tsx PostTemplates ../brand/video/lumeo-post-templates.mp4 --codec h264 --crf 10 --image-format=png --color-space=bt709 --concurrency=2
```
