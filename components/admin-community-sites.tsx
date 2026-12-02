"use client";

import { useCallback, useState } from "react";

type AdminSite = { slug: string; title: string; description: string; url: string; active: boolean; lastCheckedAt: number | null; healthFailures: number };
type UrlRequest = { id: string; url: string; title: string; note: string; email?: string; createdAt: number };
type DmcaRequest = { id: string; name: string; email: string; organization?: string; infringingUrl: string; originalWork: string; details: string; signature: string; createdAt: number };
type Subscriber = { email: string; verified: boolean };
type BugReport = { id: string; message: string; page: string; email?: string; createdAt: number };

// Premium spots are a fixed three-slot form: the site renders at most three,
// and every slot is optional so a blank row simply is not saved.
type PremiumSlot = { name: string; url: string; tags: string };
const MAX_PREMIUM_SPOTS = 3;

const blankPremiumSlots = (): PremiumSlot[] =>
  Array.from({ length: MAX_PREMIUM_SPOTS }, () => ({ name: "", url: "", tags: "" }));

const premiumSlotsFrom = (value: unknown): PremiumSlot[] => {
  const list = Array.isArray(value) ? value : [];
  return blankPremiumSlots().map((slot, index) => {
    const entry = list[index] as { name?: unknown; url?: unknown; tags?: unknown } | undefined;
    if (!entry || typeof entry !== "object") return slot;
    return {
      name: typeof entry.name === "string" ? entry.name : "",
      url: typeof entry.url === "string" ? entry.url : "",
      tags: Array.isArray(entry.tags) ? entry.tags.filter((tag): tag is string => typeof tag === "string").join(", ") : "",
    };
  });
};

export default function AdminCommunitySites() {
  const [password, setPassword] = useState("");
  const [sites, setSites] = useState<AdminSite[]>([]);
  const [requests, setRequests] = useState<UrlRequest[]>([]);
  const [dmca, setDmca] = useState<DmcaRequest[]>([]);
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [reports, setReports] = useState<BugReport[]>([]);
  const [signedIn, setSignedIn] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  // Slugs committed during this visit, and the one currently being committed.
  // The Worker has no approval flag, so a reload starts this list empty again.
  const [approved, setApproved] = useState<Record<string, string | null>>({});
  const [approving, setApproving] = useState<string | null>(null);
  const [premium, setPremium] = useState<PremiumSlot[]>(blankPremiumSlots);
  const [premiumCommit, setPremiumCommit] = useState<string | null>(null);
  const [savingPremium, setSavingPremium] = useState(false);

  // Empties the inbox. Called whenever the page stops being signed in, so the
  // section counts can never keep showing the last admin's numbers.
  const clearData = useCallback(() => {
    setSites([]); setRequests([]); setDmca([]); setSubscribers([]); setReports([]); setSignedIn(false);
    setApproved({}); setApproving(null);
    setPremium(blankPremiumSlots()); setPremiumCommit(null);
  }, []);

  const authHeaders = useCallback(() => ({ "x-admin-password": password.trim(), "Content-Type": "application/json" }), [password]);
  const loadData = useCallback(async () => {
    if (!password.trim()) { clearData(); setStatus("Enter your admin password to continue."); return; }
    setBusy(true); setStatus("");
    try {
      const response = await fetch("/api/admin", { headers: authHeaders() });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Could not load admin data.");
      setSites(Array.isArray(data?.sites) ? data.sites : []);
      setRequests(Array.isArray(data?.requests) ? data.requests : []);
      setDmca(Array.isArray(data?.dmca) ? data.dmca : []);
      setSubscribers(Array.isArray(data?.subscribers) ? data.subscribers : []);
      setReports(Array.isArray(data?.reports) ? data.reports : []);
      setPremium(premiumSlotsFrom(data?.premiumSpots));
      setPremiumCommit(null);
      setSignedIn(true);
      setStatus("Admin data loaded.");
    } catch (error) {
      // A wrong, changed or expired password signs the page out: clear the
      // inbox so the numbers fall back to their empty state instead of
      // lingering from the previous successful load.
      clearData();
      setStatus(error instanceof Error ? error.message : "Could not load admin data.");
    }
    finally { setBusy(false); }
  }, [authHeaders, clearData, password]);

  const signOut = useCallback(() => {
    setPassword("");
    clearData();
    setStatus("Signed out. The inbox is hidden until you sign in again.");
  }, [clearData]);

  // Clearing the password field is the other way to sign out; do it there too
  // so the count update is immediate rather than waiting for a failed load.
  const changePassword = (value: string) => {
    setPassword(value);
    if (!value.trim()) { clearData(); setStatus(""); }
  };

  // Approval is the hand-off from the Worker's storage to the repository: the
  // API reads the site's files back from the Worker and commits them under
  // public/sites/<slug>/ with the Vercel GITHUB_TOKEN.
  const approveSite = async (site: AdminSite) => {
    if (!window.confirm(`Approve ${site.title} and commit its files to the GitHub repository?`)) return;
    setApproving(site.slug); setStatus("");
    try {
      const response = await fetch("/api/admin", { method: "POST", headers: authHeaders(), body: JSON.stringify({ kind: "approve", slug: site.slug }) });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Could not commit that site.");
      setApproved((current) => ({ ...current, [site.slug]: typeof data?.commitUrl === "string" ? data.commitUrl : null }));
      setStatus(`${site.title} was committed to the repository${typeof data?.files === "number" ? ` (${data.files} ${data.files === 1 ? "file" : "files"})` : ""}.`);
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not commit that site."); }
    finally { setApproving(null); }
  };

  // Saving commits config/premium-spots.json through the GitHub API, exactly
  // like a submission commits itself: the commit is the change, and the push
  // rebuild is what puts the spots above the live list.
  const savePremium = async (slots: PremiumSlot[]) => {
    const spots = slots
      .map((slot) => ({
        name: slot.name.trim(),
        url: slot.url.trim(),
        tags: slot.tags.split(",").map((tag) => tag.trim().replace(/^#/, "")).filter(Boolean).slice(0, 8),
      }))
      .filter((spot) => spot.name || spot.url);
    if (spots.some((spot) => !spot.name || !spot.url)) {
      setStatus("Every premium spot needs both a name and a link.");
      return;
    }
    setSavingPremium(true); setStatus("");
    try {
      const response = await fetch("/api/admin", { method: "POST", headers: authHeaders(), body: JSON.stringify({ kind: "premium", spots }) });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Could not save the premium spots.");
      setPremium(premiumSlotsFrom(Array.isArray(data?.spots) ? data.spots : spots));
      setPremiumCommit(typeof data?.commitUrl === "string" ? data.commitUrl : null);
      setStatus(spots.length === 0
        ? "Premium spots cleared. The next build shows the list without them."
        : `Saved ${spots.length} premium ${spots.length === 1 ? "spot" : "spots"}. The next build pins them above the list.`);
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not save the premium spots."); }
    finally { setSavingPremium(false); }
  };

  const removeSite = async (site: AdminSite) => {
    if (!window.confirm(`Remove ${site.title} (${site.slug})? This deletes its hosted files from the Worker.`)) return;
    setBusy(true);
    try {
      const response = await fetch("/api/admin", { method: "DELETE", headers: authHeaders(), body: JSON.stringify({ kind: "site", id: site.slug }) });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Could not remove that site.");
      setSites((current) => current.filter((entry) => entry.slug !== site.slug)); setStatus(`${site.title} was removed.`);
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not remove that site."); }
    finally { setBusy(false); }
  };

  const dismissRequest = async (item: UrlRequest) => {
    setBusy(true);
    try {
      const response = await fetch("/api/admin", { method: "DELETE", headers: authHeaders(), body: JSON.stringify({ kind: "request", id: item.id }) });
      if (!response.ok) throw new Error("Could not dismiss that request.");
      setRequests((current) => current.filter((entry) => entry.id !== item.id)); setStatus("Request dismissed.");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not dismiss that request."); }
    finally { setBusy(false); }
  };

  const resolveDmca = async (item: DmcaRequest) => {
    if (!window.confirm(`Mark the takedown request from ${item.name} as resolved? It will be removed from the inbox.`)) return;
    setBusy(true);
    try {
      const response = await fetch("/api/admin", { method: "DELETE", headers: authHeaders(), body: JSON.stringify({ kind: "dmca", id: item.id }) });
      if (!response.ok) throw new Error("Could not resolve that takedown request.");
      setDmca((current) => current.filter((entry) => entry.id !== item.id)); setStatus("Takedown request resolved.");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not resolve that takedown request."); }
    finally { setBusy(false); }
  };

  // A report is only ever filed by the site's own form and only ever read here:
  // dismissing it deletes the record rather than resolving anything a visitor
  // could see, so no confirmation step is needed.
  const dismissReport = async (item: BugReport) => {
    setBusy(true);
    try {
      const response = await fetch("/api/admin", { method: "DELETE", headers: authHeaders(), body: JSON.stringify({ kind: "report", id: item.id }) });
      if (!response.ok) throw new Error("Could not dismiss that report.");
      setReports((current) => current.filter((entry) => entry.id !== item.id)); setStatus("Report dismissed.");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not dismiss that report."); }
    finally { setBusy(false); }
  };

  return (
    <main className="admin-shell">
      <a className="privacy-back mono" href="/">← base31.org</a>
      <p className="eyebrow mono">moderation</p>
      <h1>Community inbox</h1>
      <p className="admin-lede">Review DMCA takedown requests, URL suggestions, bug and feature reports, published community sites, and newsletter signups. Nothing submitted here is published automatically.</p>
      <form className="admin-form" onSubmit={(event) => { event.preventDefault(); void loadData(); }}>
        <label htmlFor="admin-password">Admin password</label>
        <input id="admin-password" type="password" value={password} onChange={(event) => changePassword(event.target.value)} autoComplete="current-password" placeholder="Your private password" />
        <button type="submit" disabled={busy}>{busy ? "Loading…" : "Open inbox"}</button>
        {password && <button type="button" className="admin-signout" onClick={signOut} disabled={busy}>Sign out</button>}
      </form>
      {status && <p className="admin-status" role="status">{status}</p>}

      {!signedIn ? (
        <p className="admin-empty" role="status">Sign in to load the inbox. While you are signed out no counts or entries are shown, so the page never displays the last loaded numbers.</p>
      ) : (
        <>
          <section className="admin-section" id="premium"><div className="admin-section-head"><h2>Premium spots</h2><span className="mono">{premium.filter((slot) => slot.name.trim() || slot.url.trim()).length} / {MAX_PREMIUM_SPOTS}</span></div>
            <p className="admin-hint">Pin up to three URLs above the vote list. Saving commits <code>config/premium-spots.json</code>, and the build that follows is what shows them; leave a slot empty to skip it.</p>
            <form className="admin-premium-form" onSubmit={(event) => { event.preventDefault(); void savePremium(premium); }}>
              {premium.map((slot, index) => (
                <fieldset className="admin-premium-slot" key={index}>
                  <legend className="mono">spot {index + 1}</legend>
                  <label>Name
                    <input value={slot.name} onChange={(event) => { const value = event.target.value; setPremium((current) => current.map((entry, at) => at === index ? { ...entry, name: value } : entry)); }} placeholder="Site name" disabled={savingPremium} />
                  </label>
                  <label>Link
                    <input value={slot.url} onChange={(event) => { const value = event.target.value; setPremium((current) => current.map((entry, at) => at === index ? { ...entry, url: value } : entry)); }} placeholder="https://example.com" inputMode="url" disabled={savingPremium} />
                  </label>
                  <label>Tags
                    <input value={slot.tags} onChange={(event) => { const value = event.target.value; setPremium((current) => current.map((entry, at) => at === index ? { ...entry, tags: value } : entry)); }} placeholder="utility, design" disabled={savingPremium} />
                  </label>
                </fieldset>
              ))}
              <div className="admin-premium-actions">
                <button type="submit" disabled={savingPremium}>{savingPremium ? "Saving…" : "Save premium spots"}</button>
                <button type="button" className="admin-signout" disabled={savingPremium} onClick={() => void savePremium(blankPremiumSlots())}>Clear all</button>
                {premiumCommit && <a className="admin-approved mono" href={premiumCommit} target="_blank" rel="noreferrer">Saved · view commit</a>}
              </div>
            </form>
          </section>
          <section className="admin-section" id="dmca"><div className="admin-section-head"><h2>DMCA takedown requests</h2><span className="mono">{dmca.length}</span></div>
            {dmca.length === 0 ? <p className="admin-empty">No takedown requests.</p> : dmca.map((item) => (
              <article className="admin-site" key={item.id}><div><h3>{item.name}{item.organization ? ` · ${item.organization}` : ""}</h3><p><strong>Remove:</strong> <a href={item.infringingUrl} target="_blank" rel="noreferrer">{item.infringingUrl}</a></p><p><strong>Original work:</strong> {item.originalWork}</p>{item.details && <p>{item.details}</p>}<p className="mono"><a href={`mailto:${item.email}`}>{item.email}</a> · signed &ldquo;{item.signature}&rdquo; · {new Date(item.createdAt).toLocaleString()}</p></div><button type="button" className="admin-remove" disabled={busy} onClick={() => void resolveDmca(item)}>Resolve</button></article>
            ))}
          </section>

          <section className="admin-section"><div className="admin-section-head"><h2>URL requests</h2><span className="mono">{requests.length}</span></div>
            {requests.length === 0 ? <p className="admin-empty">No pending suggestions.</p> : requests.map((item) => (
              <article className="admin-site" key={item.id}><div><h3>{item.title}</h3><p><a href={item.url} target="_blank" rel="noreferrer">{item.url}</a></p>{item.note && <p>{item.note}</p>}<p className="mono">{item.email || "No reply email"} · {new Date(item.createdAt).toLocaleString()}</p></div><button type="button" className="admin-remove" disabled={busy} onClick={() => void dismissRequest(item)}>Dismiss</button></article>
            ))}
          </section>

          <section className="admin-section"><div className="admin-section-head"><h2>Bug and feature reports</h2><span className="mono">{reports.length}</span></div>
            {reports.length === 0 ? <p className="admin-empty">No reports waiting.</p> : reports.map((item) => (
              <article className="admin-site" key={item.id}><div><p className="admin-report-body">{item.message}</p><p className="mono"><a href={item.page} target="_blank" rel="noreferrer">{item.page}</a></p><p className="mono">{item.email || "No reply email"} · {new Date(item.createdAt).toLocaleString()}</p></div><button type="button" className="admin-remove" disabled={busy} onClick={() => void dismissReport(item)}>Dismiss</button></article>
            ))}
          </section>

          <section className="admin-section"><div className="admin-section-head"><h2>Newsletter subscribers</h2><span className="mono">{subscribers.length}</span></div>
            {subscribers.length === 0 ? <p className="admin-empty">No saved addresses yet.</p> : <ul className="admin-subscriber-list">{subscribers.map((subscriber) => <li key={subscriber.email}><span>{subscriber.email}</span><span className="mono">{subscriber.verified ? "active" : "pending"}</span></li>)}</ul>}
          </section>

          <section className="admin-section"><div className="admin-section-head"><h2>Published sites</h2><span className="mono">{sites.length}</span></div>
            {sites.length === 0 ? <p className="admin-empty">No community sites loaded.</p> : sites.map((site) => (
              <article className={`admin-site${site.active ? "" : " is-inactive"}`} key={site.slug}><div><h3>{site.title}</h3><p className="mono">/s/{site.slug}/ · {site.active ? "visible" : "hidden"} · {site.healthFailures} failed checks</p><p>{site.description || "No description"}</p><p className="mono">Last check: {site.lastCheckedAt ? new Date(site.lastCheckedAt).toLocaleString() : "not checked yet"}</p></div><div className="admin-actions">{site.slug in approved ? <a className="admin-approved mono" href={approved[site.slug] ?? undefined} target="_blank" rel="noreferrer">{approved[site.slug] ? "Approved · view commit" : "Approved"}</a> : <button type="button" className="admin-approve" disabled={busy || approving !== null} onClick={() => void approveSite(site)}>{approving === site.slug ? "Committing…" : "Approve & submit"}</button>}<button type="button" className="admin-remove" disabled={busy || approving !== null} onClick={() => void removeSite(site)}>Remove</button></div></article>
            ))}
          </section>
        </>
      )}
    </main>
  );
}
