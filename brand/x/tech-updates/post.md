# Five tech updates, two hours apart

Pictures: 1920 x 1080, source `video/src/TechPictures.tsx`, command in `video/src/index-tech.tsx`. The examples in pictures 1 to 4 run through the product's own code while they are drawn; a claim that stops being true stops the picture.
Times are for the night of 13 to 14 December 2026. The link and the CA go in the first reply.

## 1. 00:30 WIB (12:30 PM ET), `1-colors.png`

```
Tech update: Lumeo stopped mistaking price colors for your brand.

When it reads a kit from your site, it skips the green for price up, the red for price down, error states and wallet popups. What's left is the color you picked.
```

First reply:

```
Paste your site and see what it reads: lumeo.technology/studio

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

Alt: Four colored bars. "Your buttons" is in the kit; price up, price down and wallet popup are left out.

## 2. 02:30 WIB (2:30 PM ET), `2-names.png`

```
Tech update: a copycat can't hide behind a typo.

Lum3o. 1umeo. Lumeo with a Cyrillic "e". A computer sees different names. You'd read all of them as Lumeo, and now Brand alarm does too.
```

First reply:

```
See who else uses your project's name: lumeo.technology/hub/robinhood

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

Alt: Four look-alike spellings of Lumeo, each marked "reads as lumeo".

## 3. 04:30 WIB (4:30 PM ET), `3-shapes.png`

```
Tech update: your contract address now picks the art.

Two projects with the same orange used to get the same example visuals. Now the address decides the stripes, rays, dots and rings. Same address, same set, every time.
```

First reply:

```
Find your project's set: lumeo.technology/hub/robinhood

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

Alt: Five token stories in the same colors, each with a pattern chosen by its address.

## 4. 06:30 WIB (6:30 PM ET), `4-figures.png`

```
Tech update: the AI can't change your numbers.

You write 40%. If a translation comes back with 45%, or with no number at all, Lumeo drops it before you see it. Captions go through the same check.
```

First reply:

```
Try it on your own announcement: lumeo.technology/studio

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

Alt: "Sync is 40% faster" and three French versions. The one with 40% is kept; the ones with 45% and no number are dropped.

## 5. 08:30 WIB (8:30 PM ET), `5-speed.png`

```
Tech update: a first visit to a Lumeo page went from 107 ms of server work to 11.

Pages that never change between releases used to be drawn again for each new server. Now 20 of them go out as plain files.

Measured on our own machine.
```

First reply:

```
lumeo.technology

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

Alt: Three bars: 107 ms, 32 ms, 11 ms.

## Where the claims come from

- 1: `readColors` and `proposeKit` in `src/lib/link-kit.ts`, live since 12 December. "The color you picked" holds when the site names or uses one; a site with no color gets a plain kit.
- 2: `look` in `src/lib/brand-alarm.ts`, live since 13 December. "Lumio" or "Lumen" do not count as the same name.
- 3: `src/lib/chain-visuals.ts`, live since 12 December. The pattern has four kinds, so two addresses can share one; the angle and size still differ.
- 4: `translationProblem` in `src/lib/translate.ts` and `acceptCaptions` in `src/lib/caption.ts`. It checks figures only, not whether the sentence is right.
- 5: processor time on local workerd, 12 December (commit 87b84f8): 107 ms before, 32 ms with the page cache uploaded, 11 ms as a file. It is server work, not the time a visitor waits. 20 pages in the build of 13 December.
