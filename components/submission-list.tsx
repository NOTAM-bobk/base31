"use client";

import { useEffect, useMemo, useState } from "react";
import { useSiteVotes } from "@/components/site-votes";
import { mergeSubmissions, submissionVoteKey, type Submission } from "@/lib/submissions";
import { compareVotes, totalVotes } from "@/lib/vote-ranking";
import { tagTone } from "@/lib/directory";
import { tick } from "@/lib/haptics";
import { COUNTER_PROXY } from "@/lib/counter-proxy";
import premiumSpots from "@/config/premium-spots.json";

type LiveSubmission = { name?: unknown; url?: unknown; tags?: unknown };

const fromWorker = (value: LiveSubmission): Submission | null => {
  if (typeof value?.url !== "string" || typeof value?.name !== "string") return null;
  return {
    name: value.name.trim().slice(0, 120) || value.url,
    url: value.url.trim(),
    tags: Array.isArray(value.tags)
      ? value.tags.filter((tag): tag is string => typeof tag === "string").slice(0, 8)
      : [],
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

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${COUNTER_PROXY}/submissions`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { submissions?: LiveSubmission[] } | null) => {
        const list = Array.isArray(data?.submissions) ? data.submissions.map(fromWorker) : [];
        setLive(list.filter((entry): entry is Submission => entry !== null));
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);

  const submissions = useMemo(() => mergeSubmissions(live), [live]);
  const keys = useMemo(() => submissions.map((entry) => submissionVoteKey(entry.url)), [submissions]);
  const votes = useSiteVotes(keys);

  // Tag chips auto-created from submission tags.
  const tagChips = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of submissions) {
      for (const tag of entry.tags ?? []) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag]) => tag);
  }, [submissions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return submissions.filter((entry) => {
      if (activeTag && !(entry.tags ?? []).includes(activeTag)) return false;
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.url.toLowerCase().includes(q) ||
        (entry.tags ?? []).some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [submissions, activeTag, query]);

  const ranked = useMemo(
    () => [...filtered].sort((a, b) => compareVotes(votes.totals[submissionVoteKey(a.url)], votes.totals[submissionVoteKey(b.url)]) || a.name.localeCompare(b.name)),
    [filtered, votes.totals],
  );

  return (
    <section id="submissions" className="submission-list directory-section" aria-labelledby="submissions-heading">
      <div className="submission-heading">
        <h2 id="submissions-heading">Every submitted URL</h2>
        <span className="submission-count mono">{ranked.length} {ranked.length === 1 ? "link" : "links"}</span>
      </div>
      <p className="submission-note">
        Every link visitors have sent in, published the moment it arrives. The list ranks by the votes on the right, so it reorders as people vote.
      </p>

      {premiumList.length > 0 && (
        <div className="premium-spots" aria-label="Premium spots">
          <p className="eyebrow mono">premium spots</p>
          <ol className="submission-rows">
            {premiumList.map((entry, index) => {
              const key = submissionVoteKey(entry.url);
              return (
                <li key={`premium-${key}-${entry.url}`} className="submission-row is-premium">
                  <span className="submission-rank mono" aria-hidden="true">{index + 1}</span>
                  <div className="submission-body">
                    <a className="submission-name" href={entry.url} target="_blank" rel="noreferrer" onClick={() => tick(12)}>
                      {entry.name} <span aria-hidden="true">↗</span>
                    </a>
                    <span className="submission-link mono">{entry.url}</span>
                    {entry.tags.length > 0 && (
                      <span className="submission-tags">
                        {entry.tags.map((tag) => (
                          <span key={tag} className={`tag mono tone-${tagTone(tag)}`}>#{tag}</span>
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
              onClick={() => { tick(6); onTagChange?.(null); }}
            >
              all
            </button>
            {tagChips.map((tag) => (
              <button
                key={tag}
                type="button"
                className={`tag-chip${activeTag === tag ? " is-active" : ""}`}
                aria-pressed={activeTag === tag}
                onClick={() => { tick(6); onTagChange?.(activeTag === tag ? null : tag); }}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      )}

      {ranked.length === 0 ? (
        <p className="submission-empty">
          {failed
            ? "The live list could not be loaded right now."
            : "No links have been submitted yet — the form below puts the first one here."}
        </p>
      ) : (
        <ol className="submission-rows">
          {ranked.map((entry, index) => {
            const key = submissionVoteKey(entry.url);
            return (
              <li key={`${key}-${entry.url}`} className="submission-row">
                <span className="submission-rank mono" aria-hidden="true">{index + 1}</span>
                <div className="submission-body">
                  <a
                    className="submission-name"
                    href={entry.url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => tick(12)}
                  >
                    {entry.name} <span aria-hidden="true">↗</span>
                  </a>
                  <span className="submission-link mono">{entry.url}</span>
                  {entry.tags.length > 0 && (
                    <span className="submission-tags">
                      {entry.tags.map((tag) => (
                        <span key={tag} className={`tag mono tone-${tagTone(tag)}`}>#{tag}</span>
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
