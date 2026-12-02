/**
 * The same-origin address the browser uses for the counter Worker.
 *
 * Networks and devices with a restrictive filter — school and office proxies,
 * some mobile carriers, ad-blocking profiles — block `*.workers.dev` outright,
 * so a page that called the Worker directly lost its submissions list and its
 * vote buttons even while the Worker itself was healthy. The calls now go to
 * this site's own domain, and the route at `app/api/counter/[...path]` makes the
 * last hop from the server, where the filter does not apply.
 */
export const COUNTER_PROXY = "/api/counter";
