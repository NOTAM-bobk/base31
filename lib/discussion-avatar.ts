// Avatars for the community discussion.
//
// The seed is the display name, so the same name always produces the same
// picture — no accounts, no stored image, no upload.
// Routed through the same-origin /api/icon Vercel proxy so avatars render
// reliably even on restricted networks (such as school or corporate filters)
// that block third-party avatar CDNs.

/** The DiceBear collection used for every message. */
export const DISCUSSION_AVATAR_STYLE = "bottts";

/** A stable avatar URL for a display name, proxied through base31's Vercel route. */
export function discussionAvatarUrl(name: string): string {
  return `/api/icon?type=avatar&seed=${encodeURIComponent(name.trim())}`;
}
