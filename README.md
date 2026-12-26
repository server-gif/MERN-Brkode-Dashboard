# ShortLink on Cloudflare

Backend for the dashboard in `../preview`: one Worker with D1, KV, R2 and Queues.
`npm run assets` copies the homepage and dashboard build from `../preview` into `public/`.

## Run it locally

```
npm install
npm run setup      # copies the frontend, creates the local database
npm run invite     # prints an invite code; needed to register
npx wrangler dev   # http://localhost:8787
```

Stop `wrangler dev` before you run `npm run invite`: the local database allows one of them at a time.

`npm test` runs the tests against a temporary database. Nothing is sent to Google or Anthropic.

## Keys

Copy `.dev.vars.example` to `.dev.vars`. Everything except the features below works without keys.

| Key | Needed for |
|---|---|
| `ANTHROPIC_API_KEY` | Topics, niche detection, articles |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TOKEN_ENCRYPTION_KEY` | Blogger, Search Console |
| `ai` binding in `wrangler.jsonc` | Cover images |

Google's redirect address is `https://YOUR-HOST/api/v1/google/oauth/callback`. Enable the Blogger API and the Search Console API.

## Put it online

1. `npx wrangler login`
2. `npx wrangler d1 create shortlink` and `npx wrangler kv namespace create LINKS`; put both ids in `wrangler.jsonc`.
3. `npx wrangler r2 bucket create shortlink-images`, `npx wrangler queues create shortlink-clicks`, `npx wrangler queues create shortlink-jobs`
4. Set `PRIMARY_HOST` in `wrangler.jsonc` to the dashboard's hostname.
5. `npx wrangler secret put NAME` for each key you use.
6. `npx wrangler d1 migrations apply shortlink --remote`
7. `npm run assets`, then `npx wrangler deploy`
8. Add `PRIMARY_HOST` and every short domain to the Worker as a custom domain in Cloudflare. The hint in the dashboard ("DNS-only, no Cloudflare proxy") was written for the old server and does not apply.
9. `npm run invite -- --remote`

## How links behave

- Rules run in this order: device, country, proxy, datacenter.
- Wrong device or country: global fallback URL, or the link's own block page, QR code or redirect.
- Proxy, VPN, Tor or datacenter: a block page. Detection uses Tor and a list of hosting networks. It does not recognise residential proxies.
- Ad reviewers and search crawlers are never blocked as proxy or datacenter traffic. Bots are counted, not redirected.
- "Arbitrage" on a link sends visitors to a random URL of the destination pool. With a template, asset pack or ad config it shows a landing page at the short URL instead, with labelled ads and a link to the destination. The trigger key and value are ignored.
- Template placeholders: `{{TITLE}}`, `{{MEDIA_TITLE}}`, `{{IMAGE}}`, `{{VIDEO}}`, `{{URL}}`. Without `{{URL}}` a "Continue" button is added.
- On the dashboard's own hostname landing pages run in a sandbox, and ads may not load there. Use a separate short domain for pages with ads.
- An edit clears the cached link. Other locations can serve the old version for about 60 seconds.
- Analytics days are UTC.

The API refuses, with a message, the settings that show ad reviewers another page or create false ad views:
Meta network block, paid traffic filter, proxy redirect, referrer whitelist, handshake token, auto refresh, ad opacity below 100, ad click delay.
