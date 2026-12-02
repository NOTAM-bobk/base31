import type { Metadata } from "next";
import Link from "next/link";
import SubmitWizard from "@/components/submit-wizard";

export const metadata: Metadata = {
  title: "Submit a URL — base31.org",
  description: "Send a link to the base31.org directory. Every submission publishes itself: the address, what it is, and an optional badge for your own site.",
  alternates: { canonical: "/submit" },
  openGraph: {
    type: "website",
    url: "https://base31.org/submit",
    title: "Submit a URL — base31.org",
    description: "Send a link to the base31.org directory. Every submission publishes itself.",
    siteName: "base31.org",
  },
  twitter: { card: "summary", title: "Submit a URL — base31.org", description: "Send a link to the base31.org directory." },
};

export default function SubmitPage() {
  return (
    <main className="privacy-page submit-page">
      <Link className="privacy-back mono" href="/">← base31.org</Link>
      <p className="eyebrow mono">submit a url</p>
      <h1>Put a link in the directory.</h1>
      <p className="privacy-updated">
        Three short steps: the address, what it is, and an optional badge you can put on your own site.
        There is no review queue — the link is live in the list the moment you submit it.
      </p>
      <SubmitWizard />
    </main>
  );
}
