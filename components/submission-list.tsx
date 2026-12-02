"use client";

import { useEffect, useMemo, useState } from "react";
import { useSiteVotes } from "@/components/site-votes";
import { mergeSubmissions, submissionVoteKey, type Submission } from "@/lib/submissions";
import { compareVotes, totalVotes } from "@/lib/vote-ranking";
import { tagTone } from "@/lib/directory";
import { tick } from "@/lib/haptics";
import { COUNTER_PROXY } from "@/lib/counter-proxy";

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

/**
 * Every URL visitors have submitted, ranked by the votes on the right.
 *
 * Submissions publish themselves, so the list is the directory rather than a
 * shortlist: the Worker keeps the live copy and each accepted URL is also
 * committed to `config/submissions.json`, which is what a rebuild reads. The
 * two are merged by address so a link that is in both is one row.
 *
 * The ordering is the site's shared rule (`compareVotes`), which reads live
 * totals, so voting moves a row up or down while the page is still open.
 */
export default function SubmissionList() {
  const [live, setLive] = useState<Submission[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    // Same-origin on purpose: the Worker's own workers.dev address is blocked
    // on restricted networks, and this list is the whole home page.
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
  const ranked = useMemo(
    () => [...submissions].sort((a, b) => compareVotes(votes.totals[submissionVoteKey(a.url)], votes.totals[submissionVoteKey(b.url)]) || a.name.localeCompare(b.name)),
    [submissions, votes.totals],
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
