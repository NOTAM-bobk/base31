import seeded from "@/config/submissions.json";
import { externalVoteKey } from "@/lib/directory";

// A URL a visitor sent in. Every submission is published the moment it arrives,
// so there is no status here: a record either exists or it does not.
export type Submission = {
  name: string;
  url: string;
  tags: string[];
  addedAt?: string;
  createdAt?: number;
};

/** The addresses compare without a trailing slash or a fragment, so the same
    link sent twice is one row here and one row in the repository. */
export const normalizedSubmissionUrl = (value: string): string => {
  try {
    const parsed = new URL(value);
    parsed.hash = "";
    return parsed.href.replace(/\/$/, "");
  } catch {
    return value.trim();
  }
};

/**
 * The vote key a submission shares with the rest of the directory.
 *
 * It is namespaced by hostname and URL hash like every external pick, so a
 * submitted link and the same link in a curated collection read the same
 * totals. A malformed address falls back to a private key instead of throwing,
 * because a bad row should never take the whole list down.
 */
export const submissionVoteKey = (url: string): string => {
  try {
    return externalVoteKey(url);
  } catch {
    return `external:invalid:${normalizedSubmissionUrl(url).length}`;
  }
};

const asSubmission = (value: Partial<Submission> | null | undefined): Submission | null => {
  if (!value || typeof value.url !== "string" || typeof value.name !== "string") return null;
  const url = value.url.trim();
  if (!url) return null;
  return {
    name: value.name.trim().slice(0, 120) || url,
    url,
    tags: Array.isArray(value.tags)
      ? value.tags.filter((tag): tag is string => typeof tag === "string").slice(0, 8)
      : [],
    ...(typeof value.addedAt === "string" ? { addedAt: value.addedAt } : {}),
    ...(typeof value.createdAt === "number" ? { createdAt: value.createdAt } : {}),
  };
};

/** The entries committed to the repository, which the site is built from. */
export const seededSubmissions: Submission[] = (Array.isArray(seeded) ? seeded : [])
  .map((entry) => asSubmission(entry as Partial<Submission>))
  .filter((entry): entry is Submission => entry !== null);

/**
 * One list, without duplicates.
 *
 * The repository copy is the durable one (each submission commits itself to
 * `config/submissions.json`), while the Worker's copy renders a submission
 * immediately, before its commit has deployed. A link present in both is one
 * row, and the seeded copy wins because it carries the tags that were stored
 * with the commit.
 */
export const mergeSubmissions = (...groups: Submission[][]): Submission[] => {
  const merged: Submission[] = [];
  const map = new Map<string, Submission>();

  for (const group of [seededSubmissions, ...groups]) {
    for (const raw of group) {
      const entry = asSubmission(raw);
      if (!entry) continue;
      const key = normalizedSubmissionUrl(entry.url);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, entry);
        merged.push(entry);
      } else {
        // If existing is missing addedAt or createdAt, enhance it from the incoming record
        if (!existing.addedAt && entry.addedAt) existing.addedAt = entry.addedAt;
        if (!existing.createdAt && entry.createdAt) existing.createdAt = entry.createdAt;
      }
    }
  }
  return merged;
};
