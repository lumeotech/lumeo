# Post: update 40, your own rules as a seventh check

Still: `brand/x/updates-40-48/update-40.png` (1920x1080, captured from the live studio at lumeo.technology/studio on
12 Dec, Worker 311af275, with the site header's CA chip hidden). On the left, the kit's rules (banned words, the line "Not
financial advice"). On the right, the Stack layout at 6/7 checks: Own rules fails on "moon" and on the missing line, with
the reason. Below, the post as it shows on X.

Video (the one to post): `brand/video/lumeo-update-40-motion.mp4` (1920x1080, 30 fps, 33 s, no sound), a dark 3D motion
explainer in the look of the update 46 video (the owner's pick on 12 Dec): glass check tiles in a ring around the chrome
mark, six green, then a seventh joins as the team's rules are typed in; the engine's post for "Weekend update: v2 sends
exports to the moon" at 6/7 with the two reasons; the word changed by hand; Auto-fix adds the line, the post splits into
its layers and lands at 7/7; the mark, the URL and the CA. The posts, checks and reasons come from the site's own code
(layout engine, editor Auto-fix). Source: `video/src/Update40Motion.tsx`. Render:
`cd video && npx remotion render src/index-40m.tsx Update40Motion ../brand/video/lumeo-update-40-motion.mp4 --codec h264 --crf 18 --gl=angle --config=remotion.site.config.js`

Other cuts: `brand/video/lumeo-update-40-explainer.mp4` (pixel look on paper, `Update40Pixel.tsx`) and the light ad
version below.

Light ad version (an alternative): `brand/video/lumeo-update-40-your-rules.mp4` (1920x1080, 30 fps, 45 s, no sound), in the light ad look, can go with
the same post in place of the still. Recorded on the live studio (Worker 311af275, header CA chip hidden): the team types
its banned words and the line "Not financial advice"; the post shows 6/7 with the reason; the banned word is changed by
hand; Auto-fix in the editor adds the line and all seven pass. The end card has the CA chip. Source: `video/src/Update40.tsx`,
clips from `video/scripts/record-update40.mjs`.

What shipped: a team writes its own rules next to the kit (banned words, a line every post carries such as "Not financial
advice", a handle to mention, a minimum logo width). Every post in Studio and every frame in Design runs them as a
seventh check beside the six, with pass or fail and the reason. Auto-fix adds a missing line and grows a logo that is too
small; a banned word or a missing handle is only flagged, since that is the writer's call. The rules are saved with the
kit: in the browser, in kit files, and with the signed-in workspace.

Owner's rule from 11 Dec: no URL and no CA in the main post. Both go in the first reply. English, no emoji, no price talk.
A person posts; nothing here is posted by a session.

## Main post (with the still)

```
Your team's own rules now run on every Lumeo post.

Banned words, a must-have line like "Not financial advice", a handle to mention, a minimum logo size. It's a seventh check, next to the six.

Auto-fix adds the line and grows the logo. Banned words get flagged, not rewritten.
```

## First reply

```
Set your rules in the studio: lumeo.technology/studio

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```
