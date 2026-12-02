"use client";

import { useEffect, useMemo, useState } from "react";
import { useSiteVotes } from "@/components/site-votes";
import { mergeSubmissions, submissionVoteKey, type Submission } from "@/lib/submissions";
import { compareVotes, totalVotes } from "@/lib/vote-ranking";
import { tagTone } from "@/lib/directory";
import { tick } from "@/lib/haptics";
import { COUNTER_PROXY } from "@/lib/counter-proxy";
import { proxiedIconUrl } from "@/lib/icon-proxy";
import { buildSubmissionWeeks, filterSubmissionsByWeek } from "@/lib/submission-weeks";
import premiumSpots from "@/config/premium-spots.json";

type LiveSubmission = {
  name?: unknown;
  url?: unknown;
  tags?: unknown;
  createdAt?: unknown;
  addedAt?: unknown;
};

const fromWorker = (value: LiveSubmission): Submission | null => {
  if (typeof value?.url !== "string" || typeof value?.name !== "string") return null;
  const createdAt = typeof value.createdAt === "number" ? value.createdAt : undefined;
  const addedAt =
    typeof value.addedAt === "string"
      ? value.addedAt
      : createdAt
      ? new Date(createdAt).toISOString().slice(0, 10)
      : undefined;

  return {
    name: value.name.trim().slice(0, 120) || value.url,
    url: value.url.trim(),
    tags: Array.isArray(value.tags)
      ? value.tags.filter((tag): tag is string => typeof tag === "string").slice(0, 8)
      : [],
    ...(addedAt ? { addedAt } : {}),
    ...(createdAt ? { createdAt } : {}),
  };
};

type PremiumSpot = { name?: string; url?: string; tags?: string[] };

const premiumList: Submission[] = (Array.isArray(premiumSpots) ? premiumSpots : [])
  .slice(0, 3)
  .map((entry: PremiumSpot) => {
    if (typeof entry?.url !== "string" || typeof entry?.name !== "string") return null;
    return {
      name: entry.name.trim().slice(0, 120) || entry.url,
      url: entry.url.trim(),
      tags: Array.isArray(entry.tags) ? entry.tags.filter((t): t is string => typeof t === "string").slice(0, 8) : [],
    };
  })
  .filter((entry): entry is Submission => entry !== null);

export default function SubmissionList({
  query = "",
  activeTag = null,
  onTagChange,
  showFilters = false,
}: {
  query?: string;
  activeTag?: string | null;
  onTagChange?: (tag: string | null) => void;
  showFilters?: boolean;
}) {
  const [live, setLive] = useState<Submission[]>([]);
  const [failed, setFailed] = useState(false);
  const [selectedWeekId, setSelectedWeekId] = useState<string>("current");

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${COUNTER_PROXY}/submissions`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Live submissions are unavailable");
        return response.json();
      })
      .then((data: { submissions?: LiveSubmission[] }) => {
        const list = Array.isArray(data?.submissions) ? data.submissions.map(fromWorker) : [];
        setLive(list.filter((entry): entry is Submission => entry !== null));
        setFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);

  const allSubmissions = useMemo(() => mergeSubmissions(live), [live]);

  // Build 7-day week intervals based on submission dates
  const weeks = useMemo(() => buildSubmissionWeeks(allSubmissions), [allSubmissions]);

  // Submissions filtered by chosen 7-day week cycle
  const weekSubmissions = useMemo(
    () => filterSubmissionsByWeek(allSubmissions, selectedWeekId, weeks),
    [allSubmissions, selectedWeekId, weeks]
  );

  // Premium spots are rendered from the committed config rather than the
  // submission feed, so their keys have to be requested too; otherwise their
  // buttons read as a dash until the same URL also arrives through the API.
  const keys = useMemo(
    () => [...allSubmissions, ...premiumList].map((entry) => submissionVoteKey(entry.url)),
    [allSubmissions]
  );
  const votes = useSiteVotes(keys);

  // Tag chips auto-created from submission tags in the active week
  const tagChips = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of weekSubmissions) {
      for (const tag of entry.tags ?? []) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag]) => tag);
  }, [weekSubmissions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return weekSubmissions.filter((entry) => {
      if (activeTag && !(entry.tags ?? []).includes(activeTag)) return false;
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.url.toLowerCase().includes(q) ||
        (entry.tags ?? []).some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [weekSubmissions, activeTag, query]);

  const ranked = useMemo(
    () =>
      [...filtered].sort(
        (a, b) =>
          compareVotes(votes.totals[submissionVoteKey(a.url)], votes.totals[submissionVoteKey(b.url)]) ||
          a.name.localeCompare(b.name)
      ),
    [filtered, votes.totals]
  );

  const currentWeekIndex = weeks.findIndex((w) => w.id === selectedWeekId);
  const activeWeekObj = weeks.find((w) => w.id === selectedWeekId) || (selectedWeekId === "all" ? null : weeks[0]);

  const goToPrevWeek = () => {
    tick(8);
    if (selectedWeekId === "all") {
      setSelectedWeekId(weeks[0]?.id || "current");
      return;
    }
    if (currentWeekIndex < weeks.length - 1) {
      setSelectedWeekId(weeks[currentWeekIndex + 1].id);
    }
  };

  const goToNextWeek = () => {
    tick(8);
    if (selectedWeekId === "all") {
      setSelectedWeekId(weeks[0]?.id || "current");
      return;
    }
    if (currentWeekIndex > 0) {
      setSelectedWeekId(weeks[currentWeekIndex - 1].id);
    }
  };

  return (
    <section id="submissions" className="submission-list directory-section" aria-labelledby="submissions-heading">
      <div className="submission-heading">
        <div>
          <h2 id="submissions-heading">Every submitted URL</h2>
          <p className="submission-note">
            Visitor-submitted sites and tools, partitioned into 7-day cycles. Switch weeks to explore what was submitted
            in past weeks, or vote up this week&rsquo;s favorites.
          </p>
        </div>
        <span className="submission-count mono">
          {ranked.length} {ranked.length === 1 ? "link" : "links"}
        </span>
      </div>

      {/* Week switcher header: resets every 7 days from URL entry date */}
      <div className="week-switcher-band" role="region" aria-label="Submission week switcher">
        <div className="week-switcher-controls">
          <div className="week-switcher-nav" role="group" aria-label="Step between weeks">
            <button
              type="button"
              className="week-nav-btn mono"
              onClick={goToPrevWeek}
              disabled={selectedWeekId !== "all" && currentWeekIndex >= weeks.length - 1}
              aria-label="View previous week"
              title="View previous week"
            >
              ← Past week
            </button>
            <div className="week-switcher-current mono">
              <span className="week-current-title">
                {selectedWeekId === "all" ? "All submissions (All time)" : activeWeekObj?.label || "Selected week"}
              </span>
              {activeWeekObj && (
                <span className="week-current-badge mono">
                  {activeWeekObj.count} {activeWeekObj.count === 1 ? "link" : "links"}
                </span>
              )}
            </div>
            <button
              type="button"
              className="week-nav-btn mono"
              onClick={goToNextWeek}
              disabled={selectedWeekId === "all" || currentWeekIndex <= 0}
              aria-label="View newer week"
              title="View newer week"
            >
              Newer week →
            </button>
          </div>

          <div className="week-tabs" role="tablist" aria-label="Select week">
            {weeks.map((week) => (
              <button
                key={week.id}
                type="button"
                role="tab"
                aria-selected={selectedWeekId === week.id}
                className={`week-tab mono${selectedWeekId === week.id ? " is-active" : ""}`}
                onClick={() => {
                  tick(6);
                  setSelectedWeekId(week.id);
                }}
              >
                {week.shortLabel}
                <span className="week-tab-count">({week.count})</span>
              </button>
            ))}
            <button
              type="button"
              role="tab"
              aria-selected={selectedWeekId === "all"}
              className={`week-tab mono${selectedWeekId === "all" ? " is-active" : ""}`}
              onClick={() => {
                tick(6);
                setSelectedWeekId("all");
              }}
            >
              All weeks <span className="week-tab-count">({allSubmissions.length})</span>
            </button>
          </div>
        </div>
      </div>

      {failed && (
        <p className="submission-note" role="status">
          Live URL submissions are temporarily unavailable. Showing the saved directory entries.
        </p>
      )}

      {premiumList.length > 0 && (
        <div className="premium-spots" aria-label="Premium spots">
          <p className="eyebrow mono">premium spots</p>
          <ol className="submission-rows">
            {premiumList.map((entry, index) => {
              const key = submissionVoteKey(entry.url);
              return (
                <li key={`premium-${key}-${entry.url}`} className="submission-row is-premium">
                  <span className="submission-rank mono" aria-hidden="true">
                    {index + 1}
                  </span>
                  <div className="submission-body">
                    <div className="submission-title-row">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        className="submission-icon"
                        src={proxiedIconUrl(entry.url, 32)}
                        alt=""
                        width={18}
                        height={18}
                        loading="lazy"
                      />
                      <a
                        className="submission-name"
                        href={entry.url}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => tick(12)}
                      >
                        {entry.name} <span aria-hidden="true">↗</span>
                      </a>
                    </div>
                    <span className="submission-link mono">{entry.url}</span>
                    {entry.tags.length > 0 && (
                      <span className="submission-tags">
                        {entry.tags.map((tag) => (
                          <span key={tag} className={`tag mono tone-${tagTone(tag)}`}>
                            #{tag}
                          </span>
                        ))}
                      </span>
                    )}
                  </div>
                  <div className="submission-vote">
                    <button
                      type="button"
                      className={`external-vote${votes.choices[key] === 1 ? " is-active" : ""}`}
                      disabled={votes.pending[key]}
                      aria-pressed={votes.choices[key] === 1}
                      aria-label={`Vote up ${entry.name}`}
                      onClick={() => void votes.vote(key, 1)}
                    >
                      <span aria-hidden="true">↑</span> {votes.totals[key]?.up ?? "—"}
                    </button>
                    <span className="submission-total mono">{totalVotes(votes.totals[key])} votes</span>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {showFilters && tagChips.length > 0 && (
        <div className="filter-bar" data-reveal>
          <div className="tag-filters" role="group" aria-label="Filter by tag">
            <button
              type="button"
              className={`tag-chip${activeTag === null ? " is-active" : ""}`}
              aria-pressed={activeTag === null}
              onClick={() => {
                tick(6);
                onTagChange?.(null);
              }}
            >
              all
            </button>
            {tagChips.map((tag) => (
              <button
                key={tag}
                type="button"
                className={`tag-chip${activeTag === tag ? " is-active" : ""}`}
                aria-pressed={activeTag === tag}
                onClick={() => {
                  tick(6);
                  onTagChange?.(activeTag === tag ? null : tag);
                }}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      )}

      {ranked.length === 0 ? (
        <div className="submission-empty">
          <p>
            {selectedWeekId === "all"
              ? "No links have been submitted yet — the form below puts the first one here."
              : `No URLs were submitted during this 7-day week cycle (${activeWeekObj?.dateRange || ""}).`}
          </p>
          {selectedWeekId !== "all" && (
            <button
              type="button"
              className="week-empty-action mono"
              onClick={() => {
                tick(8);
                setSelectedWeekId("all");
              }}
            >
              View all weeks ({allSubmissions.length} links)
            </button>
          )}
        </div>
      ) : (
        <ol className="submission-rows">
          {ranked.map((entry, index) => {
            const key = submissionVoteKey(entry.url);
            return (
              <li key={`${key}-${entry.url}`} className="submission-row">
                <span className="submission-rank mono" aria-hidden="true">
                  {index + 1}
                </span>
                <div className="submission-body">
                  <div className="submission-title-row">
                    {/* Proxied through same-origin Vercel route to load on restricted networks */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      className="submission-icon"
                      src={proxiedIconUrl(entry.url, 32)}
                      alt=""
                      width={18}
                      height={18}
                      loading="lazy"
                    />
                    <a
                      className="submission-name"
                      href={entry.url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => tick(12)}
                    >
                      {entry.name} <span aria-hidden="true">↗</span>
                    </a>
                  </div>
                  <span className="submission-link mono">{entry.url}</span>
                  {entry.tags.length > 0 && (
                    <span className="submission-tags">
                      {entry.tags.map((tag) => (
                        <span key={tag} className={`tag mono tone-${tagTone(tag)}`}>
                          #{tag}
                        </span>
                      ))}
                    </span>
                  )}
                </div>
                <div className="submission-vote">
                  <button
                    type="button"
                    className={`external-vote${votes.choices[key] === 1 ? " is-active" : ""}`}
                    disabled={votes.pending[key]}
                    aria-pressed={votes.choices[key] === 1}
                    aria-label={`Vote up ${entry.name}`}
                    onClick={() => void votes.vote(key, 1)}
                  >
                    <span aria-hidden="true">↑</span> {votes.totals[key]?.up ?? "—"}
                  </button>
                  <span className="submission-total mono">{totalVotes(votes.totals[key])} votes</span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
