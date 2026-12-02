import { NextResponse, type NextRequest } from "next/server";

/**
 * The counter Worker, reached from this site's own origin.
 *
 * The submissions list and the vote buttons used to call the Worker's
 * `*.workers.dev` address from the browser. That host is blocked on plenty of
 * restricted devices and networks, so the list never loaded and votes never
 * saved there even though the Worker was up. The browser now talks to
 * `/api/counter/...` on this domain and the server forwards it, which is a
 * request no client-side filter touches.
 *
 * Only the endpoints the page actually uses are forwarded. This is not a
 * general proxy: the Worker's admin, publish and report routes stay unreachable
 * through it.
 */
const ALLOWED = new Set(["submissions", "votes", "vote", "fire", "discussion", "request-url"]);

const workerUrl = (
  process.env.COUNTER_URL ||
  process.env.NEXT_PUBLIC_COUNTER_URL ||
  "https://base31-directory-counter.sawyerbobk563.workers.dev"
).replace(/\/$/, "");

const forward = async (request: NextRequest, { params }: { params: { path?: string[] } }) => {
  const path = params.path ?? [];
  if (path.length !== 1 || !ALLOWED.has(path[0])) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const target = `${workerUrl}/${path[0]}${request.nextUrl.search}`;
  const headers: Record<string, string> = { Accept: "application/json" };
  const contentType = request.headers.get("content-type");
  if (contentType) headers["Content-Type"] = contentType;

  // The connection is the server's, so a per-IP limit on the Worker would see
  // one client. None of these four routes is IP limited; the body is passed
  // through untouched.
  const body = request.method === "GET" || request.method === "HEAD" ? undefined : await request.text();

  try {
    const cacheSubmissions = request.method === "GET" && path[0] === "submissions";
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body,
      ...(cacheSubmissions ? { next: { revalidate: 60 } } : { cache: "no-store" as const }),
    });
    const payload = await upstream.text();
    return new NextResponse(payload, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
        "Cache-Control": cacheSubmissions && upstream.ok
          ? "public, max-age=60, s-maxage=300, stale-while-revalidate=600"
          : "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "The directory counter is unavailable right now." }, { status: 503 });
  }
};

export const GET = forward;
export const POST = forward;
export const dynamic = "force-dynamic";
