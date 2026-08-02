/**
 * Cloudflare Worker — a transparent reverse proxy for player.videasy.to that
 * strips the `ab.js` ad script.
 *
 *   https://<your-worker>.workers.dev/tv/1434/1/1   ->  player.videasy.to/tv/1434/1/1
 *   https://<your-worker>.workers.dev/movie/550     ->  player.videasy.to/movie/550
 *
 * Every request path is proxied to the upstream. All of the player's scripts
 * and assets load through the worker, EXCEPT the ad script (`ab.js`), which is
 * both removed from the HTML and blocked if requested directly.
 *
 * To point this at a different upstream or block a different script, change the
 * two constants below.
 */

const UPSTREAM_HOST = "player.videasy.to";
const UPSTREAM = "https://" + UPSTREAM_HOST;

// Filename of the ad script to strip/block (matched against the last path segment).
const AD_SCRIPT = "ab.js";

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const workerHost = url.host;

    // 1) Block the ad script wherever it's requested through the worker.
    if (isAdScript(url.pathname)) {
      return new Response("/* blocked */", {
        headers: {
          "content-type": "application/javascript; charset=utf-8",
          "cache-control": "public, max-age=86400",
          "access-control-allow-origin": "*",
        },
      });
    }

    // 2) Proxy the request to the upstream (same path + query).
    const upstreamUrl = UPSTREAM + url.pathname + url.search;
    const reqHeaders = new Headers(request.headers);
    reqHeaders.set("Host", UPSTREAM_HOST);
    reqHeaders.set("Referer", UPSTREAM + "/");
    reqHeaders.set("Origin", UPSTREAM);
    // Ask for an uncompressed body so we can rewrite HTML safely.
    reqHeaders.delete("accept-encoding");

    const method = request.method;
    const upstream = await fetch(upstreamUrl, {
      method,
      headers: reqHeaders,
      body: method === "GET" || method === "HEAD" ? undefined : request.body,
      redirect: "manual",
    });

    // 3) Clean response headers: allow embedding + cross-origin use.
    const headers = new Headers(upstream.headers);
    headers.delete("content-security-policy");
    headers.delete("content-security-policy-report-only");
    headers.delete("x-frame-options");
    headers.delete("content-encoding");
    headers.delete("content-length");
    headers.set("access-control-allow-origin", "*");

    // Keep redirects flowing through the worker.
    const location = upstream.headers.get("location");
    if (location) {
      headers.set("location", replaceAll(location, UPSTREAM_HOST, workerHost));
    }

    const contentType = upstream.headers.get("content-type") || "";

    // 4) HTML: remove the ad script tag and route the page through the worker.
    if (contentType.includes("text/html")) {
      let html = await upstream.text();

      // Remove <script ... ab.js ...></script> (paired or self-closing).
      const esc = AD_SCRIPT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      html = html.replace(
        new RegExp(`<script\\b[^>]*\\b${esc}\\b[^>]*>\\s*</script>`, "gi"),
        ""
      );
      html = html.replace(
        new RegExp(`<script\\b[^>]*\\b${esc}\\b[^>]*/?>`, "gi"),
        ""
      );

      // Rewrite the upstream host to the worker host so the player's own
      // scripts/assets/API calls route back through this proxy.
      html = replaceAll(html, UPSTREAM_HOST, workerHost);

      return new Response(html, { status: upstream.status, headers });
    }

    // 5) Everything else: stream through unchanged.
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};

function isAdScript(pathname) {
  const last = (pathname.split("/").pop() || "").toLowerCase();
  return last === AD_SCRIPT.toLowerCase();
}

function replaceAll(str, find, replace) {
  return str.split(find).join(replace);
}
