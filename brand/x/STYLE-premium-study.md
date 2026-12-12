# Style study: what reads as premium on X

On 12 Dec 2026 the owner sent an X account as the look to aim for on tweets and other content ("premium, not AI slop"). This note says what that account does, which parts Lumeo takes, and how they change the two looks Lumeo already uses. The account is not named here on purpose: a reference is the style to follow, never something to copy, name or show in Lumeo content.

What was studied: its six latest posts and one reply as a logged-out visitor, the 58 s launch video frame by frame, a 33 s install video, one square image post, the banner and the avatar.

Example stills in Lumeo's own brand: `style-study/StudyChecks.png` and `style-study/StudyFormats.png` (code: `video/src/StyleStudy.tsx`, render line in its header).

## What the account does

**One system, every asset.** The videos, the image post, the banner and the end card share one off-white ground, one serif face, one accent (a pale mint) and one mono face for small labels. Nothing in the feed looks like a one-off. This is most of why it reads as made by a person: generated content drifts from post to post, and this does not.

**Restraint with color.** The accent shows up on a final period, one word, a hairline, a small chip. The photography is desaturated to near grey, so the one mint light in the frame carries the brand. The only gradient is a single soft glow behind the subject.

**Type does the work.** Headlines are a light editorial serif, set large and tight, in sentence case with a full stop: two short lines, left-aligned, with plenty of air around them. Above each one sits a numbered mono eyebrow with a hairline (a two-digit number, a hairline, a one- or two-word label), so a video reads as chapters.

**Real UI as the hero.** Each chapter puts one object on the right: black rounded cards of the actual product (agent names, a task list with ticks, a phone running the app, a device-to-enclave diagram with a real-looking hash). The content on those cards is specific: a task with a topic and a count of sources, a trip plan with a number of days and a budget. Specific nouns and numbers are the strongest signal that someone made it on purpose.

**Same layout every scene.** Title left, object right, same margins, same eyebrow position. The motion is slow: a fade and a small move, then a long hold. Scene changes are plain cuts or fades.

**One character.** A 3D mascot carries the brand in photos and in the video. It is the one playful thing, and it is styled in the same grey-and-mint palette.

**Copy.** Short declarative lines with full stops: an "Introducing ..." opener, a three- or four-word headline, a two-word sign-off. Feature lists use `→` lines. Stats are one line joined with ` · ` and every figure is exact (a token count, a call count, a paying-user count to the unit). A tweet ends on a three-word line, not a question or a call to action. One emoji at most, and only in a GM post. No hashtags. Self-replies continue the story with what comes next, and news from a credible outside source is quoted with the account's own numbers on top.

**End card.** Mark, name with an accent period, one dark pill with the offer, the URL in the accent color, a tiny mono byline.

## What Lumeo takes

1. **Numbered mono eyebrows** on every frame of a video or carousel: `01 ─── KITS`, `02 ─── BRAND CHECKS`. Number in ink, hairline, label in ember.
2. **A lighter headline.** Bricolage Grotesque at 500 to 600 instead of 800, about 120 px instead of 150, tracking about -0.045em. It keeps Lumeo's face and the two-line build (ink line, then the sunset line) but loses the shouting. The stills use 500.
3. **The sunset carries one thing per frame**: the second headline line, or the Burst, or one glow. Never all three. Tags and chips go back to ink and grey.
4. **One glow, not three.** A single soft ember-to-rose radial behind the hero object at about 16% opacity, plus the paper vignette.
5. **Dark product cards on light paper.** The engine's real posts, the checks list, the kit panel, drawn as dark (#141211) rounded cards with concrete values. In `StudyChecks.png` the values are the engine's own for that post: ratio 1.00, 0.5 × logo, 10.46:1, 17/64 chars.
6. **Specific copy.** Every claim on a frame carries a number or a name Lumeo can back up: "13 formats", "6 / 6 checks", the actual sentence that went in. No "stunning visuals", "seamless", "AI-powered" or "next level".
7. **Fixed layout per video.** Title left at x 128, object right, same baseline for the eyebrow in every scene. Holds of 3 s or more on each finished frame.
8. **Tweet shape.** Line 1 is the news with a full stop. Then one blank line, then `→` lines for what it does (three or four). Then a stats line with ` · ` if there are real numbers. Then a three-word closer. URL and CA stay in the first reply (house rule), and the reply can add the next step ("Next: ...").

## What Lumeo avoids

- Their serif, their mint, their mascot, their phrases and their layouts as such. Lumeo has its own face (Bricolage), its own color (the sunset) and its own mark (the Burst); the lessons above are about restraint and specifics, not about looking like them.
- A mascot of our own just because they have one. If Lumeo ever wants a character, that is a separate brand decision.
- Generated photography as the main image. Theirs works only because it is graded to their palette and used rarely; Lumeo's proof is its real output.
- Their URL-in-the-main-tweet habit. Lumeo keeps URLs and the CA in the first reply.
- Emoji in launch tweets, hashtags, rhetorical questions, and stats that cannot be traced.

## How it changes Lumeo's current looks

**Light ad look (`video/src/Premium.tsx`, PremiumAd).** Already close: paper, white cards, the dark URL pill. Changes: headline weight 800 → 500/600 and a little smaller; drop the row of four tag chips (or keep one, in ink); one glow instead of three; add the numbered eyebrow; let the hero be a dark real-UI card or a real engine post rather than a tilted app window every time. The tilted hero can stay for app launches, where the window is the news.

**3D motion explainer (`video/src/Update46Motion.tsx`).** Paper and pixel grid stay; they already match this direction. Changes: put the numbered eyebrow and a two-line title on the left of every scene, keep the 3D object on the right, and show fewer objects per scene (one hero, not a bubble plus a burst plus orbiting tiles plus streams). Use real UI cards with concrete values more and abstract shapes less. Make the grid quieter (cell opacity about 0.016, as in the stills). Keep the sunset pixel wipe: it is Lumeo's own transition and nothing in the reference does it.

**Which look for what.** Single tweet images: the light ad look with the changes above, one idea per image. Update and launch videos: the motion explainer with chapters. Both share the eyebrow, the lighter headline and the one-glow rule, so a week of Lumeo posts looks like one system.

## Open question for the owner

The headline weight is the biggest visible change. The stills use 500. If it reads too quiet in the feed at phone size, 600 is the middle ground; 800 stays the fallback.
