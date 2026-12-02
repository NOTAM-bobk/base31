import { NextResponse } from "next/server";

/**
 * The "Launched on base31.org" badge a submitter can embed on their own site.
 *
 * It is a route handler rather than a page so it ships as one self-contained
 * document: no header, footer, consent banner or analytics, and nothing that
 * could grow the iframe past the size the snippet declares.
 *
 * `frame-ancestors *` is deliberate: the whole point is to be framed by the site
 * that just joined the directory.
 */
const CARD = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Launched on base31.org</title>
<style>
  :root { color-scheme: dark light; }
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; background: transparent; }
  body { font-family: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
  .card {
    display: flex; flex-direction: column; justify-content: space-between; gap: 6px;
    width: 100%; height: 100%; padding: 12px 14px; overflow: hidden;
    border: 1px solid #2a2a2a; border-radius: 12px; color: #ededed; text-decoration: none;
    background: radial-gradient(120% 140% at 100% 0%, rgb(70 232 145 / 10%), transparent 55%), #0a0a0a;
  }
  .eyebrow { font-family: "SFMono-Regular", Consolas, monospace; font-size: 9px; letter-spacing: .14em; text-transform: uppercase; color: #8a8a8a; }
  .brand { font-size: 15px; font-weight: 600; letter-spacing: -.02em; color: #fff; }
  .brand span { color: #46e891; }
  .foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .cta { font-family: "SFMono-Regular", Consolas, monospace; font-size: 9px; letter-spacing: .1em; text-transform: uppercase; color: #46e891; }
  .dot { display: inline-block; width: 5px; height: 5px; margin-right: 6px; border-radius: 50%; background: #46e891; vertical-align: 1px; }
  @media (prefers-color-scheme: light) {
    .card { border-color: #e2e2e2; background: radial-gradient(120% 140% at 100% 0%, rgb(15 157 88 / 10%), transparent 55%), #fff; }
    .brand { color: #050505; }
    .eyebrow { color: #8a8a8a; }
    .brand span, .cta { color: #0f9d58; }
    .dot { background: #0f9d58; }
  }
</style>
</head>
<body>
  <a class="card" href="https://base31.org/explore" target="_blank" rel="noopener">
    <span class="eyebrow"><span class="dot" aria-hidden="true"></span>Launched on</span>
    <span class="brand">base31<span>.org</span></span>
    <span class="foot"><span class="cta">Explore the directory →</span></span>
  </a>
</body>
</html>`;

export function GET() {
  return new NextResponse(CARD, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      // The badge says the same thing for every submitter.
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "frame-ancestors *",
    },
  });
}
