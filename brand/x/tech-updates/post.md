# Five tech updates, two hours apart

**Superseded by `brand/x/live-demos/post.md`.** Updates 2 and 4 are about Brand alarm: hold them until its bot has written in a real Telegram group.

Each update has a 12 second video (`.mp4`, 1920 x 1080, 60 fps) and a picture (`.png`) from the same scene; post one of them, the video first. Source `video/src/TechPictures.tsx`, commands in `video/src/index-tech.tsx`. All five shipped on 12 or 13 December 2026 and were not posted before.
Times are for the night of 13 to 14 December 2026. The link and the CA go in the first reply.

## 1. 00:30 WIB (12:30 PM ET), `1-colors.mp4`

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

## 2. 02:30 WIB (2:30 PM ET), `2-names.mp4`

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

## 3. 04:30 WIB (4:30 PM ET), `3-shapes.mp4`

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

## 4. 06:30 WIB (6:30 PM ET), `4-link.mp4`

```
Tech update: a leaked link can't move your Brand alarm.

The link that connects Telegram is signed. It works for one page and for one hour. Once your alarm is on, the same link is refused, so the alerts keep coming to your group.
```

First reply:

```
Find your project and turn it on: lumeo.technology/hub/robinhood

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

Alt: A link for your page connects your group within the hour. Changed to another page, opened an hour later, or used with the alarm already on, it is refused.

## 5. 08:30 WIB (8:30 PM ET), `5-speed.mp4`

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
- 3: `src/lib/chain-visuals.ts`, live since 12 December. The pattern has four kinds, so two addresses can share one kind.
- 4: `alarmCode` and `connect` in `src/server/telegram/alarm.ts`, live since 13 December; each refusal is a case in `tests/chain-hub.test.ts`. Until the alarm is on, whoever opens a fresh link first connects their own group, so a team should open its link right away.
- 5: processor time on local workerd, 12 December (commit 87b84f8): 107 ms before, 32 ms with the page cache uploaded, 11 ms as a file. It is server work, not the time a visitor waits. 20 pages in the build of 13 December.
