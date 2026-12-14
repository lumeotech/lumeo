/** A kit's moving scene, alone on a page, for an iframe on the team's own website (src/lib/scene-embed.ts). */
const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Scene by Lumeo</title>
<style>html,body{margin:0;height:100%;overflow:hidden;font:14px/1.5 system-ui;color:#888}canvas{display:block;width:100%;height:100%;object-fit:cover}</style><body><script src="/scene.js"></script></body></html>`;

export const GET = () => new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600" } });
