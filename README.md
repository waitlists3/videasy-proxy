# videasy-proxy

A tiny **Cloudflare Worker** that reverse-proxies [`player.videasy.to`](https://player.videasy.to) and **strips the `ab.js` ad script**. You get the full Videasy player on your own `*.workers.dev` URL, ad-script removed, embeddable anywhere.

```
https://<your-worker>.workers.dev/tv/1434/1/1   →  player.videasy.to/tv/1434/1/1
https://<your-worker>.workers.dev/movie/550     →  player.videasy.to/movie/550
```

## Deploy

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/fartboblover3/videasy-proxy)

Click the button, connect your Cloudflare account, and it deploys straight from this repo — no local setup. When it's done you'll get a `https://videasy-proxy.<your-subdomain>.workers.dev` URL.

## Usage

Once deployed, use it exactly like the Videasy player, but on your worker URL:

```html
<!-- Movie -->
<iframe src="https://your-worker.workers.dev/movie/550" allowfullscreen></iframe>

<!-- TV episode: /tv/{tmdbId}/{season}/{episode} -->
<iframe src="https://your-worker.workers.dev/tv/1434/1/1" allowfullscreen></iframe>
```

Any path works — the worker proxies whatever you request to the same path on `player.videasy.to`.

## What it does

- **Proxies every request** (the player page and *all* of its scripts, styles, and assets) to `player.videasy.to`.
- **Removes the `ab.js` ad script** — the `<script>` tag is stripped from the HTML, and any direct request for `ab.js` through the worker returns an empty response. Every other script loads normally.
- **Rewrites the upstream host** to your worker host so the player's own assets/API calls flow back through the proxy.
- **Drops `Content-Security-Policy` / `X-Frame-Options`** and adds permissive CORS, so the player embeds cleanly in an iframe from any site.

## Configuration

Everything lives in [`src/index.js`](src/index.js). Two constants at the top control it:

```js
const UPSTREAM_HOST = "player.videasy.to"; // the site to proxy
const AD_SCRIPT = "ab.js";                 // the script filename to block
```

Change `UPSTREAM_HOST` to proxy a different site, or `AD_SCRIPT` to block a different script.

To rename the worker (and its URL), edit `name` in [`wrangler.toml`](wrangler.toml).

## Local development

```bash
npm install
npm run dev        # runs the worker locally at http://localhost:8787
# then open http://localhost:8787/movie/550
```

Deploy manually (instead of the button) with:

```bash
npx wrangler login
npm run deploy
```

## Disclaimer

This proxies a third-party service you do not control; it does not host or store any media. You are responsible for how you deploy and use it and for complying with the terms of the upstream service and the laws in your jurisdiction. Provided as-is, no warranty.
