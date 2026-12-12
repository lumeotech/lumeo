# Post: MCP fun fact ("No passing layout, no post.")

Still: `brand/x/mcp-fun-fact/mcp-refuses-16x9.png` (1600x900). Source: `video/src/McpRefuses.tsx`, with the render
command in the file.

The cards show two real calls to `https://lumeo.technology/api/mcp` on Dec 12, 2026 at 12:04 UTC, with the same sentence
and kit. As an X banner it is refused: 62 characters against a limit of 48. As a 16:9 post it passes 6 of 6. The raw
requests and answers are in `calls.json`, and `returned-image.png` is a capture of the image link the second call gave.
The refusal is shown word for word. The passing card shows the first line of the answer and the six check names. The
dashed "No image returned" frame is drawn by us and is not part of the answer.

"Says which check failed" is true for every refusal since the deploy of Dec 12, 2026, 12:45 UTC (Worker version 0e8b28f1,
commit 7ec4713). Checked on the live server with three refusals: 62 and 136 characters as an X banner, and one 30
character word as a square. The answers in the still are the same before and after that deploy.

Video: `brand/video/lumeo-mcp-refuses-v2.mp4` (1920x1080, 36 s, with music). **Ready to post: the poster look has
been live since Dec 12, 2026, 17:56 UTC** (Worker version 9e4faa44, commit 99bb51e). Planned for Monday, Dec 14, 20:00 WIB. Attach the video or the still to the post, not
both. The first version, `brand/video/lumeo-mcp-refuses.mp4`, is replaced by this one.

The composition is the Hub upgrade film's: headline and captions on top, large visuals below, the same wipes and end card.
The scenes are this film's own: the request, the sentence counted to 62 against a limit of 48, the refusal word for word,
the same sentence passing 6 of 6 as a 16:9 post, then that sentence in all ten ready-made kits.

Where the pictures come from: every post in the film is an image `make_post` returned, drawn with its new opt-in look
(`look: "poster"`). The raw requests and answers are in `v2/calls.json`, with one capture of each returned link next to it:
one refusal and ten passes, 6 of 6 each. These calls ran on a local build of
the site on Dec 12, 2026, 17:21 UTC, before the poster look was live, so the film says "make_post · Lumeo's MCP server" and
shows no live address on those scenes. The same 11 calls to `https://lumeo.technology/api/mcp` at 18:00 UTC, after the
deploy, gave the same answers word for word and the same ten pictures pixel for pixel. The opening marquee and the tiles that show the request are drawn
for the film. Source: `video/src/McpFilm2.tsx`, music `video/scripts/mcp-music.mjs`.

Owner's rule: no URL and no CA in the main post. Both go in the first reply. English, no emoji. A person posts.

## Main post (with the video or the still)

```
Fun fact: Lumeo's MCP server will refuse to give your AI an image.

If no layout passes the six brand checks (logo, clear space, color, contrast, safe area, text limits), make_post returns no image and says which check failed.

No passing layout, no post.
```

## First reply

```
Add Lumeo to Claude, ChatGPT or Claude Code as a connector: lumeo.technology/docs#mcp

CA: 0x5be717bedbd31be918e7ba830da24b851055454d
```
