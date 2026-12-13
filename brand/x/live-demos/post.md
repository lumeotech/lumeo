# Five tech updates, shown working

Each video is one take on lumeo.technology at real speed (`video/scripts/record-live.mjs`, framed by `video/src/LiveDemo.tsx`). No mock-ups: a reader can open the link and do the same. Post one every two hours. The link and the CA go in the first reply.
All five were used on the live site on 14 December 2026 (WIB) before writing this.

## 1. `1-kit.mp4`

```
Tech update: paste a link, get a brand kit.

Lumeo reads your site's logo, exact colors and fonts, then draws your first post in them. Our own site took 0.3 seconds.

That's the live site, in real time. Try yours, no account needed.
```

First reply:

```
Paste your link here: lumeo.technology/studio

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## 2. `2-poster.mp4`

```
Tech update: one sentence now becomes a poster in your brand.

Switch the brand and the colors, the coin and the material behind it change too. Your words and numbers don't.

Recorded on the live site, in real time.
```

First reply:

```
Type your own sentence: lumeo.technology/studio

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## 3. `3-colors.mp4`

```
Tech update: you can now browse Robinhood Chain brands by color.

187 projects. Tap orange and you get 32. Tap pink and you get 3. The colors come from each project's own website.

Which color is yours?
```

First reply:

```
Find your project: lumeo.technology/hub/robinhood

The visuals are examples Lumeo drew, not posts by those teams.

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## 4. `4-check.mp4`

```
Tech update: check whose account it really is.

Anyone can copy a logo. Paste an X account, a website or a post, and Lumeo shows which Robinhood Chain brand it belongs to, and how it knows.

We ran it on ourselves first.
```

First reply:

```
Check an account: lumeo.technology/check

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## 5. `5-receipt.mp4`

```
Tech update: our GPU backgrounds come with a public receipt.

You get the prompt, the seed, the time and the image's hash. Press one button and your own browser checks that the image is the one the network verified.

Don't take our word for it.
```

First reply:

```
Check this one yourself: lumeo.technology/compute/r/0x76c378712a738e5153769ed4a68c12828e17177f4cdd5712970f7aa0d9efb629

GPU backgrounds are open to our team only for now. The receipts are open to everyone.

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```

## What was checked

- 1: 0.3 s is the time the page itself shows for lumeo.technology. Four other sites took 1 to 2.2 s for the whole request.
- 3: counts as shown in the recording; they move as projects come and go.
- 4: an account typed without its @ gave an error until the fix in this commit is deployed.
- 5: two jobs so far, both by the team.
