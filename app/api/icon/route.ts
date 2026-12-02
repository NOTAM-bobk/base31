import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Procedural fallback SVG icon for sites when upstream favicon fetches fail
 * or are unreachable.
 */
function fallbackSvg(domain: string, size: number): string {
  const rawChar = (domain.replace(/^www\./, "")[0] || "•").toUpperCase();
  const char = rawChar.replace(/[&<>"']/g, (value) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&apos;" })[value] || value);
  // Deterministic accent color based on domain
  let hash = 0;
  for (let i = 0; i < domain.length; i++) {
    hash = (hash * 31 + domain.charCodeAt(i)) >>> 0;
  }
  const hues = [210, 38, 155, 275, 340, 190];
  const hue = hues[hash % hues.length];

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <rect width="${size}" height="${size}" rx="${Math.round(size * 0.28)}" fill="hsl(${hue}, 45%, 18%)" stroke="hsl(${hue}, 60%, 35%)" stroke-width="1"/>
  <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="hsl(${hue}, 90%, 85%)" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-weight="700" font-size="${Math.round(size * 0.52)}">${char}</text>
</svg>`;
}

/**
 * Procedural fallback SVG avatar for community discussions when DiceBear is blocked.
 */
function fallbackAvatarSvg(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const hues = [200, 35, 145, 260, 330, 175, 45, 280];
  const bgHue = hues[hash % hues.length];
  const eyeType = hash % 3;
  const mouthType = (hash >> 3) % 3;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="36" height="36">
  <rect width="36" height="36" rx="8" fill="hsl(${bgHue}, 50%, 16%)" stroke="hsl(${bgHue}, 65%, 32%)" stroke-width="1.5"/>
  <line x1="18" y1="5" x2="18" y2="9" stroke="hsl(${bgHue}, 80%, 70%)" stroke-width="2" stroke-linecap="round"/>
  <circle cx="18" cy="4" r="2" fill="hsl(${bgHue}, 90%, 65%)"/>
  <rect x="7" y="9" width="22" height="20" rx="4" fill="hsl(${bgHue}, 40%, 24%)" stroke="hsl(${bgHue}, 70%, 45%)" stroke-width="1"/>
  ${
    eyeType === 0
      ? `<circle cx="13" cy="17" r="2.5" fill="#38bdf8"/><circle cx="23" cy="17" r="2.5" fill="#38bdf8"/>`
      : eyeType === 1
      ? `<rect x="11" y="15" width="4" height="4" rx="1" fill="#fbbf24"/><rect x="21" y="15" width="4" height="4" rx="1" fill="#fbbf24"/>`
      : `<line x1="11" y1="17" x2="15" y2="17" stroke="#34d399" stroke-width="2.5" stroke-linecap="round"/><line x1="21" y1="17" x2="25" y2="17" stroke="#34d399" stroke-width="2.5" stroke-linecap="round"/>`
  }
  ${
    mouthType === 0
      ? `<line x1="13" y1="24" x2="23" y2="24" stroke="hsl(${bgHue}, 80%, 75%)" stroke-width="2" stroke-linecap="round"/>`
      : mouthType === 1
      ? `<rect x="13" y="23" width="10" height="2.5" rx="1" fill="hsl(${bgHue}, 80%, 75%)"/>`
      : `<path d="M13 23 Q18 26 23 23" fill="none" stroke="hsl(${bgHue}, 80%, 75%)" stroke-width="2" stroke-linecap="round"/>`
  }
</svg>`;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams } = request.nextUrl;
  const type = searchParams.get("type");
  const seed = searchParams.get("seed");
  const rawDomain = searchParams.get("domain") || searchParams.get("url") || "";
  const sz = Math.min(128, Math.max(16, parseInt(searchParams.get("sz") || searchParams.get("size") || "32", 10) || 32));

  // 1. Handle DiceBear discussion avatars
  if (type === "avatar" || seed) {
    const avatarSeed = (seed || "user").trim();
    const dicebearUrl = `https://api.dicebear.com/9.x/bottts/svg?seed=${encodeURIComponent(avatarSeed)}`;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const upstream = await fetch(dicebearUrl, {
        signal: controller.signal,
        headers: { Accept: "image/svg+xml" },
      });
      clearTimeout(timeout);

      if (upstream.ok) {
        const svgBody = await upstream.text();
        return new NextResponse(svgBody, {
          status: 200,
          headers: {
            "Content-Type": "image/svg+xml; charset=utf-8",
            "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
            "Access-Control-Allow-Origin": "*",
          },
        });
      }
    } catch {
      // DiceBear unreachable or timed out; proceed to fallback avatar
    }

    return new NextResponse(fallbackAvatarSvg(avatarSeed), {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }

  // 2. Handle website favicon
  let domain = rawDomain.trim();
  if (domain.startsWith("http://") || domain.startsWith("https://")) {
    try {
      domain = new URL(domain).hostname;
    } catch {
      domain = domain.replace(/^https?:\/\//, "").split("/")[0];
    }
  }
  domain = domain.replace(/:[0-9]+$/, "").toLowerCase();

  if (!domain || !domain.includes(".")) {
    return new NextResponse(fallbackSvg(domain || "site", sz), {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }

  // Try Google's s2 favicon service through server-side fetch
  try {
    const googleFaviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=${sz}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const upstream = await fetch(googleFaviconUrl, {
      signal: controller.signal,
      headers: {
        Accept: "image/png,image/webp,image/*;q=0.9,*/*;q=0.8",
        "User-Agent": "Mozilla/5.0 (compatible; base31-icon-proxy/1.0)",
      },
    });
    clearTimeout(timeout);

    if (upstream.ok) {
      const buffer = await upstream.arrayBuffer();
      const contentType = upstream.headers.get("content-type") || "image/png";
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
          "Access-Control-Allow-Origin": "*",
        },
      });
    }
  } catch {
    // If Google favicon fails, fall through to fallback
  }

  // Fallback SVG
  return new NextResponse(fallbackSvg(domain, sz), {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
