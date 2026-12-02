"use client";

import { useState, type FormEvent } from "react";
import { tick } from "@/lib/haptics";
import { COUNTER_PROXY } from "@/lib/counter-proxy";

const counterUrl = COUNTER_PROXY;

/**
 * The "Launched on base31.org" badge a submitter can put on their own site.
 *
 * It points at the route below (`app/badge/route.ts`), which renders one small,
 * self-contained card. The snippet is the only code the directory hands out,
 * so there is exactly one place its size and address are decided.
 */
const BADGE_SNIPPET = `<iframe src="https://base31.org/badge" title="Launched on base31.org" width="260" height="78" style="border:0;overflow:hidden" loading="lazy"></iframe>`;

const STEP_LABELS = ["The URL", "The profile", "The badge"] as const;

type Step = 1 | 2 | 3;

/**
 * The submission flow: three short steps, then straight into the directory.
 *
 * The URL, then what the site is, then the optional badge — and the last step
 * submits. There is no review queue: the Worker stores the submission and it is
 * live in the list immediately, so this form asks for exactly what the entry
 * holds and nothing more.
 */
export default function SubmitWizard() {
  const [step, setStep] = useState<Step>(1);
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [tags, setTags] = useState("");
  const [note, setNote] = useState("");
  const [email, setEmail] = useState("");
  const [badge, setBadge] = useState(true);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const trimmedUrl = url.trim();
  const urlOk = (() => {
    if (!trimmedUrl || trimmedUrl.length > 2048) return false;
    try {
      const parsed = new URL(trimmedUrl);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      return false;
    }
  })();
  const nameOk = name.trim().length > 0;
  const tagsOk = tags.split(",").map((tag) => tag.trim()).filter(Boolean).length > 0;

  const goTo = (next: Step) => {
    tick(10);
    setError("");
    setStep(next);
  };

  const next = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step === 1) {
      if (!urlOk) {
        setError("Enter a full web address, starting with http:// or https://.");
        return;
      }
      goTo(2);
      return;
    }
    if (step === 2) {
      if (!nameOk) {
        setError("Give the site a name, so the list can show it.");
        return;
      }
      if (!tagsOk) {
        setError("Add at least one tag, so the link can be categorized.");
        return;
      }
      goTo(3);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    if (!urlOk || !nameOk || !tagsOk) {
      setError("The URL, the site's name and at least one tag are all needed.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${counterUrl}/request-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: trimmedUrl,
          title: name.trim().slice(0, 100),
          tags: tags
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean)
            .slice(0, 6),
          note: note.trim().slice(0, 500),
          email: email.trim(),
        }),
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || "Could not submit that URL right now.");
      tick([18, 60, 18]);
      setDone(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not submit that URL right now.");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <section className="submit-success" aria-live="polite">
        <p className="eyebrow mono">submitted</p>
        <h2>It is in the list.</h2>
        <p>
          <strong>{name.trim()}</strong> is live in the directory now — no review, no waiting.
          It ranks by votes, so it can climb as visitors find it.
        </p>
        {badge && (
          <div className="submit-badge">
            <p className="eyebrow mono">your badge</p>
            <p>Paste this into your site&rsquo;s HTML wherever you want the card to show.</p>
            <pre className="submit-snippet mono">{BADGE_SNIPPET}</pre>
            <button
              type="button"
              className="url-submit-button"
              onClick={() => {
                void navigator.clipboard.writeText(BADGE_SNIPPET).then(() => setCopied(true)).catch(() => setCopied(false));
                tick(12);
              }}
            >
              {copied ? "Copied" : "Copy the iframe code"}
            </button>
          </div>
        )}
        <p>
          <a className="submit-home-link mono" href="/">← Back to the directory</a>
        </p>
      </section>
    );
  }

  return (
    <form className="submit-wizard" onSubmit={step === 3 ? submit : next}>
      <ol className="submit-progress" aria-label="Submission progress">
        {STEP_LABELS.map((label, index) => {
          const number = (index + 1) as Step;
          return (
            <li
              key={label}
              className={`submit-step${step === number ? " is-current" : ""}${step > number ? " is-done" : ""}`}
              aria-current={step === number ? "step" : undefined}
            >
              <span className="submit-step-number mono" aria-hidden="true">
                {step > number ? "✓" : number}
              </span>
              <span className="submit-step-label">{label}</span>
            </li>
          );
        })}
      </ol>

      {step === 1 && (
        <div className="submit-field">
          <label htmlFor="submit-url">The URL</label>
          <input
            id="submit-url"
            name="url"
            type="url"
            required
            maxLength={2048}
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://your-favorite-find.com"
            autoComplete="url"
            autoFocus
          />
          <p className="submit-hint">The address of the site you want in the directory.</p>
        </div>
      )}

      {step === 2 && (
        <>
          <div className="submit-field">
            <label htmlFor="submit-name">Site name</label>
            <input
              id="submit-name"
              name="name"
              required
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="What should the list call it?"
              autoFocus
            />
          </div>
          <div className="submit-field">
            <label htmlFor="submit-tags">Tags <span>(required, comma separated)</span></label>
            <input
              id="submit-tags"
              name="tags"
              maxLength={120}
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder="utility, design"
            />
          </div>
          <div className="submit-field">
            <label htmlFor="submit-note">What makes it worth a visit? <span>(optional)</span></label>
            <textarea
              id="submit-note"
              name="note"
              maxLength={500}
              rows={3}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="A line or two the directory can keep with the link."
            />
          </div>
          <div className="submit-field">
            <label htmlFor="submit-email">Your email <span>(optional)</span></label>
            <input
              id="submit-email"
              name="email"
              type="email"
              maxLength={254}
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="For a reply if something needs checking"
            />
          </div>
        </>
      )}

      {step === 3 && (
        <div className="submit-field">
          <label className="submit-toggle">
            <input type="checkbox" checked={badge} onChange={(event) => setBadge(event.target.checked)} />
            <span>Add a &ldquo;Launched on base31.org&rdquo; badge to my site</span>
          </label>
          <p className="submit-hint">
            Nothing changes on your site unless you paste the code in yourself. It is an iframe,
            so the card is drawn by base31 and stays up to date on its own.
          </p>
          {badge && (
            <>
              <pre className="submit-snippet mono">{BADGE_SNIPPET}</pre>
              <button
                type="button"
                className="submit-copy mono"
                onClick={() => {
                  void navigator.clipboard.writeText(BADGE_SNIPPET).then(() => setCopied(true)).catch(() => setCopied(false));
                  tick(10);
                }}
              >
                {copied ? "Copied" : "Copy the iframe code"}
              </button>
            </>
          )}
        </div>
      )}

      {error && <p className="discussion-error" role="alert">{error}</p>}

      <div className="submit-actions">
        {step > 1 ? (
          <button type="button" className="submit-back mono" onClick={() => goTo((step - 1) as Step)}>
            ← Back
          </button>
        ) : (
          <a className="submit-back mono" href="/">← Back to the directory</a>
        )}
        <button className="url-submit-button" type="submit" disabled={busy}>
          {step === 3 ? (busy ? "Publishing…" : "Submit the URL ↗") : "Next →"}
        </button>
      </div>
    </form>
  );
}
