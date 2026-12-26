# Step 1: Audit

Tarikh: 2026-12-26. Source: `preview/` ma no compiled dashboard, homepage, ane login vagar na live API jawab.
Aa mul audit chhe. Kai kadhyu nathi; chhelle section 9 ma shu banyu tenu status umeryu chhe.

**Plan no arth**
- `Banavish`: tamara approval pachhi banavi shakay
- `Badlish`: feature rahe chhe, pan ek bhag alag rite chalse
- `Nahi banavu`: karan section 2 ma
- `Mahiti joiye`: tamara jawab vagar banavi na shakay

## 1. Inputs

| Joiye | Status |
|---|---|
| Frontend clone | Malyu, pan fakt compiled build. Vue source code nathi |
| Tamaro current project (frontend + backend) | **Nathi malyo** |
| Database / backup (users, links, settings, stats) | **Nathi malyo**, etle migration plan bani shakto nathi |
| Dashboard na screenshots | **Nathi malya** |
| Login pachhi na sacha API jawab | **Nathi**. `api-real-responses.json` ma lagbhag badhu 401 chhe |
| Git repository | Nathi. Navi banavvi padshe |
| Cloudflare account ane domain | Mahiti nathi |

## 2. Atyar Purtu lari aap ana jevu  

Dashboard na potana help text pramane aa features sathe mali ne aa kaam kare chhe: Meta ads mathi visitor lavvo,
Meta ane Google na checking ne alag page batavvu, ane article upar ads nu overlay mukvu.

| Feature | Code nu potanu varnan | Karan |
|---|---|---|
| Meta / Facebook network block (`block_meta`) | Meta na crawlers ne Global Fallback URL par mokle chhe | Ad reviewer ne asli page thi alag page dekhay (cloaking) |
| Bots ne fallback URL par mokalva | "Rejected bots are redirected to the Global Fallback URL" | Reviewer bots sathe pan e j thay |
| Paid traffic filter | Fakt paid click ne asli page, bija ne fallback | Je ad mathi na aave tene asli page nathi dekhatu |
| Arbitrage overlay (`param_key` / `param_value`) | WordPress plugin article upar ads valu overlay batave, pachhi parameter address bar mathi kadhi nakhe | Google AdSense ane visitor banne thi chhupavelu page |
| Handshake token | Article seedhu kholnar ne overlay nathi dekhatu | Overlay ne tapas thi chhupave |
| Overlay mate referrer whitelist | Fakt Facebook, Instagram, TikTok, X thi aavnar ne overlay | Upar jevu j |
| Auto refresh | "so a visitor sees several ad impressions" | Khoti ad impressions |
| Ad opacity ane overlay position | Ad container ni opacity 0 thi 100% | Na dekhati ad par click karavi shake |

## 3. Pages

| Page | Route | Bhag | Plan |
|---|---|---|---|
| Homepage | `/` | Nav, hero, demo box, stats, features, CTA, footer | Banavish |
| Login | `/dashboard/login` | Username, password, Sign up link | Banavish |
| Register | `/dashboard/register` | Username (3+), password (8+), invite code | Banavish. Invite code kon aape chhe te mahiti joiye |
| Dashboard | `/dashboard` | Today / Yesterday / 7d / 30d, clicks, unique visitors, proxy rate, suspect rate, clicks chart, device chart, recent links | Banavish |
| My links | `/dashboard/links` | Search, sort, pages, copy, enable / disable, edit, delete, analytics | Banavish |
| Create / Edit link | `/dashboard/links/create`, `/dashboard/links/edit/:id` | Section 4 | Section 4 |
| Analytics | `/dashboard/analytics/:code` | Total, unique, proxy, bot, suspect, devices, countries, gate funnel, domains, campaigns, recent clicks | Banavish. Handshake funnel sivay |
| Destinations | `/dashboard/destinations` | WordPress / Blogger, sitemap / manual URLs, sync, auto-generate, Search Console | Section 5 |
| Content | `/dashboard/content` | Status tabs, search, quality score, approve, reject, retry, retry image, delete | Banavish. AI provider ni mahiti joiye |
| Templates | `/dashboard/templates` | HTML editor, preview, thumbnail, default, delete | Badlish: overlay nahi, potana URL par landing page |
| Assets | `/dashboard/assets` | Titles, media titles, images, videos | Banavish |
| Ad configs | `/dashboard/ad-configs` | Slot, CSE, AFS, publisher ID, sizes, opacity | Badlish: landing page par normal, puri dekhati ad |
| Domains | `/dashboard/domains` | Add, verify, delete, 24h activity | Banavish |
| Settings | `/dashboard/settings` | Theme, account, change password, Google accounts | Banavish |
| 404 | baki badha | Not found page | Banavish |
| About, Privacy, Terms | Live par fakt `#` links | Page j nathi | Lakhan ni mahiti joiye |
| Admin pages | Build ma ekey nathi | | Tamara project ma hoy to mahiti joiye |

## 4. Link form

| Setting | Plan |
|---|---|
| Destination URL, custom alias (1-50), random 6-character code, expiry, domain | Banavish |
| Device rule: all / mobile / desktop / tablet | Banavish |
| Geo: allow only / block, country list | Banavish |
| Proxy / VPN / Tor: block page ke fakt record | Banavish. Residential proxy mate paid IP data service joishe |
| Proxy: fallback URL par redirect | Badlish: "blocked" page, chhupu alag content nahi |
| Datacenter: cloud providers, extra ASNs | Badlish: block page. Known ad reviewers ane crawlers ne asli destination j male |
| Bot detection | Badlish: analytics ma alag gane, alag page na batave |
| Meta network block, paid traffic filter | Nahi banavu |
| Wrong device / wrong country: QR, block, redirect, message | Banavish |
| Global fallback URL | Banavish: device ane country mate |
| Smart routing: destination pool mathi random URL | Banavish, khulla redirect tarike |
| Asset pack, templates, ad config link sathe jodva | Badlish: khullu landing page |
| Trigger key/value, handshake, overlay referrer whitelist, auto refresh | Nahi banavu |

## 5. Destination ane content settings

| Setting | Plan |
|---|---|
| Name, base domain, URL list, sitemap sync | Banavish |
| Blogger: Google account ane blog connect | Banavish. Google OAuth keys joishe |
| WordPress: config ID, publish secret | Mahiti joiye: plugin no code nathi malyo |
| Niche, detect, language, categories (8 sudhi), topics, research | Banavish. AI provider key joishe |
| Manual / full-auto, daily quota (1-50), divas, timezone, active hours | Banavish |
| Cover image, retry image | Banavish. Image provider key joishe |
| Search Console link, sync, unlink, 28 divas na numbers | Banavish. Google OAuth keys joishe |

## 6. API

Badha `/api/v1` niche chhe. Atyare badha mock chhe.

| Group | Endpoints | Plan |
|---|---|---|
| Auth | POST `auth/login`, `auth/register`, `auth/logout`, `auth/change-password`; GET `auth/me` | Banavish |
| Dashboard | GET `dashboard/stats?range=` | Banavish |
| Links | GET, POST `urls`; GET, PUT, DELETE `urls/:id`; PUT `urls/:id/toggle` | Banavish |
| Arbitrage | GET, POST, DELETE `urls/:id/arbitrage` | Badlish: fakt pool, template, asset ane ad config |
| Handshake | GET `urls/:id/handshake` | Nahi banavu |
| Analytics | GET `analytics/:code?days=` | Banavish |
| Domains | GET, POST `domains`; GET `domains/activity`; POST `domains/:id/verify`; DELETE `domains/:id` | Banavish |
| Destinations | GET, POST `destinations`; PUT, DELETE `destinations/:id`; POST `destinations/:id/sync` | Banavish |
| Destination content | GET, PUT `content-settings`; GET, POST `topics`; PUT `topics/:id`; POST `topics/research`, `detect-niche`, `generate` | Banavish |
| Search Console | GET, PUT, DELETE `destinations/:id/search-console`; POST `search-console/sync` | Banavish |
| Google | GET `google/oauth/url`, `google/accounts`, `accounts/:id/blogs`, `accounts/:id/search-console/sites`; OAuth callback | Banavish |
| Content jobs | GET `content-jobs`, `content-jobs/counts`, `content-jobs/:id`; POST `approve`, `retry`, `retry-image`, `reject`; DELETE `content-jobs/:id`; GET `content-quality` | Banavish |
| Library | GET, POST `assets`, `templates`, `ad-configs`; PUT, DELETE `/:id` | Banavish |
| Public | GET `/:code`, `/health`, `/api/public/content-image/:id.png` | Banavish |

## 7. Database (D1)

Aa UI parthi banavelo prastav chhe. Tamaru juno schema malya pachhi j final thashe.

`users`, `sessions`, `invite_codes`, `domains`, `links`, `link_routing`, `destinations`, `destination_urls`,
`assets`, `templates`, `ad_configs`, `clicks`, `click_daily`, `google_accounts`, `search_console_links`,
`search_console_stats`, `content_settings`, `topics`, `content_jobs`

## 8. Cloudflare

| Service | Kaam |
|---|---|
| Workers + Static Assets | API, redirect, frontend |
| D1 | Badho data |
| KV | Jaldi link lookup. Badlav badhe pahonchta 60 second ke vadhu lagi shake |
| R2 | Content images ane uploaded assets |
| Queues | Click record, article generation, sitemap sync |
| Cron | Article schedule, Search Console sync, expired sessions |
| `request.cf` | Country ane ASN, MaxMind ni jagya e |
| Secrets | Google OAuth, AI keys |

## 9. Banavva nu status (2026-12-26)

Code `app/` ma chhe. `preview/` badlyu nathi. Local par test karyu chhe, Cloudflare par haju deploy karyu nathi.

| Bhag | Status |
|---|---|
| Login, register, invite code, password | Banyu. Invite code `npm run invite` thi bane chhe |
| Dashboard, links, analytics, domains, settings, 404 | Banyu |
| Device, country, proxy, datacenter rules, QR, block page, fallback | Banyu. Residential proxy olkhatu nathi |
| Smart routing ane khullu landing page (template, asset, ad config) | Banyu. Asli AdSense account sathe test nathi karyu |
| Destinations, sitemap sync | Banyu |
| Topics, articles, review, schedule (Claude API) | Banyu. Asli key sathe test nathi karyu |
| Cover image (Workers AI) | Banyu. Cloudflare login pachhi `ai` binding umervu padshe, asli model sathe test nathi karyu |
| Google login, Blogger, Search Console | Banyu. Asli Google account sathe test nathi karyu |
| Section 2 na features | Nathi banavya. Dashboard ma switch dekhay chhe, pan chalu kari save karo to API karan sathe na pade chhe |
| Ad click delay | Mul audit ma chhuti gayu hatu. Nathi banavyu, API na pade chhe |
| WordPress plugin sathe jodan | Baki: plugin no code joiye. Tya sudhi article "Ready" par atke chhe |
| About, Privacy, Terms | Baki: lakhan joiye |
| Juna data nu migration | Baki: database backup joiye |
