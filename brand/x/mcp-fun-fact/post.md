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
character word as a square. The answers in the still and the video are the same before and after that deploy.

Video: `brand/video/lumeo-mcp-refuses.mp4` (1920x1080, 32 s, with music). The same two calls in motion: an AI asks, the
request is typed out, the sentence is counted to 62 against a limit of 48, the server refuses word for word, the same
sentence passes 6 of 6 as a 16:9 post, and the end card has the docs address and the CA. Source: `video/src/McpFilm.tsx`,
music `video/scripts/mcp-music.mjs`. Attach the video or the still to the post, not both.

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
