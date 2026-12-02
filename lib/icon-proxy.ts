/**
 * Icon proxy helper.
 *
 * Ensures all website icons, favicons, and avatars route through base31's same-origin
 * Vercel proxy so they load reliably on restricted networks (such as schools, universities,
 * or corporate networks) that block external favicon services like Google or DiceBear.
 */

export function proxiedIconUrl(urlOrDomain: string, size = 32): string {
  if (!urlOrDomain) return "";
  try {
    let domain = urlOrDomain.trim();
    if (domain.startsWith("http://") || domain.startsWith("https://")) {
      domain = new URL(domain).hostname;
    }
    return `/api/icon?domain=${encodeURIComponent(domain)}&sz=${size}`;
  } catch {
    return `/api/icon?domain=${encodeURIComponent(urlOrDomain.trim())}&sz=${size}`;
  }
}
