import type { Submission } from "@/lib/submissions";

export type SubmissionWeek = {
  id: string; // e.g. "current", "week-1", "all"
  label: string; // e.g. "Current Week", "Past Week", "Week of Nov 19 – Nov 25"
  shortLabel: string; // e.g. "This Week", "Nov 26–Dec 2"
  startMs: number;
  endMs: number;
  dateRange: string;
  isCurrent: boolean;
  count: number;
};

const MS_PER_DAY = 86_400_000;
const MS_PER_WEEK = 7 * MS_PER_DAY;

/**
 * Extracts a normalized timestamp in milliseconds for a submission.
 */
export function getSubmissionTimestamp(entry: Submission): number {
  if (typeof entry.createdAt === "number" && !isNaN(entry.createdAt) && entry.createdAt > 0) {
    return entry.createdAt;
  }
  if (typeof entry.addedAt === "string" && entry.addedAt.trim()) {
    const parsed = Date.parse(entry.addedAt.trim());
    if (!isNaN(parsed)) return parsed;
  }
  // Default to today if unstated
  return Date.now();
}

/**
 * Formats a Date into a human-readable date string, e.g. "Dec 2" or "Nov 26, 2026".
 */
function formatDateShort(date: Date, includeYear = false): string {
  const month = date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
  const day = date.getUTCDate();
  if (includeYear) {
    return `${month} ${day}, ${date.getUTCFullYear()}`;
  }
  return `${month} ${day}`;
}

/**
 * Builds the 7-day week intervals based on the current anchor date and submission history.
 * Resets every 7 days from the entry dates, allowing visitors to switch between weeks
 * to view past weeks.
 */
export function buildSubmissionWeeks(
  submissions: Submission[],
  anchorMs: number = Date.now()
): SubmissionWeek[] {
  // Normalize anchor to end of today UTC (23:59:59.999)
  const anchorDate = new Date(anchorMs);
  const endOfTodayUtc = Date.UTC(
    anchorDate.getUTCFullYear(),
    anchorDate.getUTCMonth(),
    anchorDate.getUTCDate(),
    23,
    59,
    59,
    999
  );

  // Collect all timestamps to find the earliest submission
  const timestamps = submissions.map(getSubmissionTimestamp);
  const earliestTs = timestamps.length > 0 ? Math.min(...timestamps) : anchorMs;

  // Determine how many 7-day intervals exist between earliest submission and anchor
  const ageMs = Math.max(0, endOfTodayUtc - earliestTs);
  const totalWeeks = Math.max(1, Math.ceil(ageMs / MS_PER_WEEK) + 1);

  const weeks: SubmissionWeek[] = [];

  for (let i = 0; i < totalWeeks; i++) {
    const endMs = endOfTodayUtc - i * MS_PER_WEEK;
    const startMs = endMs - MS_PER_WEEK + 1; // 7 full days
    const startDate = new Date(startMs);
    const endDate = new Date(endMs);

    const isCurrent = i === 0;
    const isPrevious = i === 1;

    const count = submissions.filter((s) => {
      const ts = getSubmissionTimestamp(s);
      return ts >= startMs && ts <= endMs;
    }).length;

    const rangeStr = `${formatDateShort(startDate)} – ${formatDateShort(endDate, true)}`;
    const shortRange = `${formatDateShort(startDate)}–${formatDateShort(endDate)}`;

    const label = isCurrent
      ? `Current Week (${rangeStr})`
      : isPrevious
      ? `Past Week (${rangeStr})`
      : `Week of ${rangeStr}`;

    const shortLabel = isCurrent ? "This Week" : isPrevious ? "Last Week" : shortRange;

    weeks.push({
      id: isCurrent ? "current" : `week-${i}`,
      label,
      shortLabel,
      startMs,
      endMs,
      dateRange: rangeStr,
      isCurrent,
      count,
    });
  }

  // Filter out excessive empty weeks beyond the earliest submission, keeping at least 2 weeks
  return weeks.filter((w, index) => index < 2 || w.count > 0);
}

/**
 * Filters submissions by the selected week ID ("current", "week-1", etc., or "all").
 */
export function filterSubmissionsByWeek(
  submissions: Submission[],
  weekId: string,
  weeks: SubmissionWeek[]
): Submission[] {
  if (weekId === "all") return submissions;
  const targetWeek = weeks.find((w) => w.id === weekId) || weeks[0];
  if (!targetWeek) return submissions;

  return submissions.filter((entry) => {
    const ts = getSubmissionTimestamp(entry);
    return ts >= targetWeek.startMs && ts <= targetWeek.endMs;
  });
}
