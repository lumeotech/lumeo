import assert from "node:assert/strict";
import { test } from "node:test";
import { formatById } from "../src/lib/formats.ts";
import { kitFromStored } from "../src/lib/design/kits.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";
import { planLayouts, type Layout } from "../src/lib/layout.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";
import { cropIssues, marksOf, middle, xPlacement, type Mark } from "../src/lib/x-preview.ts";

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-3, `${a} vs ${b}`);

test("a post is shown whole between 2:1 and 3:4; outside that the feed shows the middle", () => {
  const post = xPlacement("post-16x9", 1600, 900);
  assert.equal(post.view, "post");
  assert.equal(post.cropped, false);
  assert.match(post.note, /whole/);
  assert.equal(xPlacement("square", 1080, 1080).cropped, false);

  const story = xPlacement("story", 1080, 1920);
  assert.ok(story.cropped);
  near(story.crop.y0, 0.125); near(story.crop.y1, 0.875);
  assert.match(story.note, /middle 3:4/);
  near(story.shownH / story.shownW, 4 / 3);

  const wide = middle(1500, 500, 3 / 4, 2); // a 3:1 page header posted as an image
  near(wide.x0, 1 / 6); near(wide.x1, 5 / 6);
  assert.match(xPlacement("dex-header", 1500, 500).note, /middle 2:1/);
});

test("X draws over the lower left: the ALT label, the link domain, the profile photo", () => {
  assert.deepEqual(xPlacement("post-16x9", 1600, 900).covers, []);
  const alt = xPlacement("post-16x9", 1600, 900, { alt: true }).covers[0];
  assert.equal(alt.name, "ALT label");
  assert.ok(alt.box.x0 < 0.05 && alt.box.y1 > 0.9 && alt.box.y1 < 1);

  const card = xPlacement("link-preview", 1200, 630, { domain: "example.org" });
  assert.equal(card.view, "card");
  assert.equal(card.covers[0].name, "link domain");
  const longer = xPlacement("link-preview", 1200, 630, { domain: "a-much-longer-domain.example.org" });
  assert.ok(longer.covers[0].box.x1 > card.covers[0].box.x1, "the label grows with the domain");

  const header = xPlacement("x-banner", 1500, 500);
  assert.equal(header.view, "header");
  const photo = header.covers[0];
  assert.ok(photo.round && photo.box.x0 < 0.05 && photo.box.x1 < 0.3 && photo.box.y1 === 1);
});

test("a mark that X cuts off or covers is named; a mark in view is not", () => {
  const story = xPlacement("story", 1080, 1920);
  const top: Mark = { label: "“Weekend update”", box: { x0: 0.1, y0: 0.05, x1: 0.9, y1: 0.12 } };
  const mid: Mark = { label: "The logo", box: { x0: 0.4, y0: 0.4, x1: 0.6, y1: 0.5 } };
  assert.deepEqual(cropIssues(story, [top, mid]), ["“Weekend update” is cut off in the feed."]);
  const half: Mark = { label: "The proof QR", box: { x0: 0.8, y0: 0.1, x1: 0.9, y1: 0.15 } };
  assert.match(cropIssues(story, [half])[0], /cut off in the feed \(50 % of it\)/);

  const header = xPlacement("x-banner", 1500, 500);
  const corner: Mark = { label: "“Hello”", box: { x0: 0.05, y0: 0.8, x1: 0.2, y1: 0.95 } };
  assert.deepEqual(cropIssues(header, [corner]), ["“Hello” sits under the profile photo."]);
  // Beside the photo's curve, not under it.
  assert.deepEqual(cropIssues(header, [{ label: "“Hi”", box: { x0: 0.3, y0: 0.8, x1: 0.5, y1: 0.95 } }]), []);

  const card = xPlacement("link-preview", 1200, 630);
  assert.deepEqual(cropIssues(card, [{ label: "“Read more”", box: { x0: 0.05, y0: 0.86, x1: 0.4, y1: 0.93 } }]), ["“Read more” sits under the link domain."]);
});

test("the engine's passing layouts stay in view in every X format, ALT label and a long link domain included", () => {
  const kits = [SAMPLE_KIT, ...STARTER_KITS.map((k) => kitFromStored({ ...k, useExtra: true }))];
  for (const line of ["Weekend update: v2 is live with 3 new formats", "Community call this Friday: roadmap, Q&A and what ships next"]) {
    const p = parseAnnouncement(line);
    for (const kit of kits) for (const id of ["post-16x9", "square", "story", "x-banner", "link-preview"] as const) {
      const f = formatById(id)!;
      const layouts = planLayouts(kit, f, p, 1).filter((l: Layout) => l.pass);
      assert.ok(layouts.length, `${kit.name} ${id}`);
      for (const l of layouts) {
        const marks = marksOf(l);
        assert.ok(marks.some((m) => m.label === "The logo") && marks.some((m) => m.label.startsWith("“")), `${id} marks`);
        const at = xPlacement(id, l.width, l.height, { alt: true, domain: "a-longer-domain.example.org" });
        assert.deepEqual(cropIssues(at, marks), [], `${kit.name} ${id} ${l.variant}`);
      }
    }
  }
});
