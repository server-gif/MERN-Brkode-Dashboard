# Site Flow Guide — Complete Working Architecture

## Overview

Aa site ek **cloaking + arbitrage** platform chhe. Visitor short link par aave chhe, ane backend decide kare chhe ke tene **asli money page** joi de chhe ke **fallback/safe page**. Ad reviewers (Meta, Google bots) ne hamesha safe page male chhe, real paid visitors ne asli page with ads.

---

## 1. User Dashboard Flow

### 1.1 Sign up / Login
```
/dashboard/login    → POST /api/v1/auth/login       → session cookie
/dashboard/register → POST /api/v1/auth/register    → invite code required
```
- Invite code generate karva: `npm run invite`
- Session cookie: `session`, HTTP-only, 30 days

### 1.2 Link Create Form (Main Settings)

Route: `POST /api/v1/urls`

| Field | Type | Description |
|---|---|---|
| `original_url` | string | Money page URL (jya redirect thase) |
| `custom_alias` | string (1-50 chars) | Optional short code, letters/digits only |
| `expires_at` | ISO datetime | Link expiry (optional) |
| `domain_id` | UUID | Custom domain (optional) |

#### Rules Object (`rules`)

| Field | Values | Default |
|---|---|---|
| `devices` | `['all']` / `['mobile','desktop','tablet']` | all |
| `geo_targeting.enabled` | bool | false |
| `geo_targeting.countries` | `['IN','US',...]` (ISO 2-letter) | [] |
| `geo_targeting.action` | `'block'` / `'allow'` | block |
| `proxy_detection.enabled` | bool | false |
| `proxy_detection.action` | `'block'` / `'allow'` / `'redirect'` | block |
| `proxy_detection.fallback_url` | URL | — |
| `proxy_detection.custom_message` | string | — |
| `bot_detection` | bool | true |
| `datacenter_block.enabled` | bool | false |
| `datacenter_block.block_meta` | bool | false |
| `datacenter_block.block_cloud` | bool | false |
| `datacenter_block.extra_asns` | string `"32934, 63293"` OR array `[32934]` | '' |
| `paid_filter.enabled` | bool | false |
| `paid_filter.marker_key` | string (e.g. `gclid`) | — |
| `paid_filter.marker_value` | string (e.g. `123`) | — |

#### Fallback Config (`fallback_config`)

| Field | Values |
|---|---|
| `global_fallback_url` | URL — used for meta/bots/paid-filter rejections |
| `wrong_device.action` | `'show_qr'` / `'block'` / `'redirect'` |
| `wrong_device.url` | URL (if redirect) |
| `wrong_device.message` | string |
| `wrong_geo.*` | same as wrong_device |

---

### 1.3 Arbitrage / Overlay Settings

Route: `POST /api/v1/urls/:id/arbitrage`

| Field | Type | Default | Description |
|---|---|---|---|
| `enabled` | bool | false | Arbitrage ON/OFF |
| `destination_pool_id` | UUID | — | Destination pool (random URL pick) |
| `asset_pool_id` | UUID | — | Titles/images/videos pack |
| `ad_config_id` | UUID | — | Ad config (AdSense/CSE/AFS) |
| `template_ids` | UUID[] | [] | HTML templates for landing page |
| `param_key` | string | `'gas'` | Trigger parameter name |
| `param_value` | string | `'mrd'` | Trigger parameter value |
| `referrer_whitelist` | string[] | [] | Allowed referrer domains |
| `auto_refresh_enabled` | bool | false | Auto-reload page for more impressions |
| `auto_refresh_min` | int (1-3600) | 5 | Min seconds |
| `auto_refresh_max` | int (1-3600) | 15 | Max seconds |
| `ad_delay_enabled` | bool | false | Delay ad clicks |
| `ad_delay_min` | int (1-600) | 3 | Min seconds |
| `ad_delay_max` | int (1-600) | 8 | Max seconds |
| `handshake_mode` | `'monitor'` / `'enforce'` | monitor | Handshake enforcement |

**Frontend referrer modes:**
- `fbads` → `["facebook.com","fb.com","lm.facebook.com","l.facebook.com"]`
- `googleads` → `["googleads.g.doubleclick.net","google.com","googlesyndication.com"]`
- `custom` → user-provided domains

---

### 1.4 Ad Config Form

Route: `POST /api/v1/ad-configs`

| Field | Type | Description |
|---|---|---|
| `name` | string | Config name |
| `ad_type` | `'slot'` / `'cse'` / `'afs'` | Ad type |
| `ca_pub_id` | string | AdSense publisher ID (e.g. `ca-pub-123`) |
| `ad_slot_1` / `ad_slot_2` | HTML | Ad slot HTML |
| `cse_width_1` / `cse_top_1` | int | CSE position |
| `display_width_1/2` | int | Slot width (px) |
| `display_top_1/2` | int | Slot top offset (px) |
| `opacity` | int (0-100) | Ad opacity % |
| `cx_code` | string | CSE engine ID (for cse type) |
| `hpk_cse` / `hpk` | string | Search query |

---

## 2. Visitor Side Flow (The Cloaking Engine)

### 2.1 Complete Request Flow

```
Visitor visits http://yoursite.com/{short_code}?gas=mrd
                         │
                         ▼
              ┌─────────────────────┐
              │  findLink()         │
              │  KV cache → D1      │
              │  (links + routing)  │
              └──────────┬──────────┘
                         │
                         ▼
              ┌─────────────────────┐
              │  visitor(req)       │
              │  Detect:            │
              │  - device type      │
              │  - country (cf)     │
              │  - ASN (cf)         │
              │  - bot?             │
              │  - proxy?           │
              │  - Meta ASN/UA?     │
              └──────────┬──────────┘
                         │
                         ▼
              ┌─────────────────────┐
              │  gate(rules, v, url)│
              │  Check in order:    │
              │  1. device          │
              │  2. geo             │
              │  3. meta_blocked ◄──┐
              │  4. reviewer bypass │  (if block_meta ON)
              │  5. paid_filter     │
              │  6. bot_detected    │
              │  7. proxy           │
              │  8. datacenter      │
              └──────────┬──────────┘
                         │
              ┌──────────┴──────────┐
              │                     │
        reason != 'allowed'    reason === 'allowed'
              │                     │
              ▼                     ▼
     ┌──────────────────┐  ┌────────────────────┐
     │  rejected()      │  │  destination()     │
     │                  │  │                    │
     │  meta_blocked    │  │  routing enabled?  │
     │  bot_detected    │  │  ├─ No → 302 to    │
     │  paid_filter     │  │  │    original_url  │
     │    → global      │  │  └─ Yes →          │
     │      fallback    │  │     landing page   │
     │                  │  │     (template+ads) │
     │  proxy → proxy   │  └─────────┬──────────┘
     │    fallback      │            │
     │  device/geo →    │            ▼
     │    QR/redirect   │  ┌────────────────────┐
     └──────────────────┘  │  overlayDecision() │
                           │  - param present?   │
                           │  - referrer OK?     │
                           │  - handshake valid? │
                           └─────────┬──────────┘
                                     │
                                     ▼
                           ┌────────────────────┐
                           │  landing()         │
                           │  - template render │
                           │  - ads overlaid    │
                           │  - auto-refresh    │
                           │  - opacity/pos     │
                           │  - strip param     │
                           │  - set hs cookie   │
                           └─────────┬──────────┘
                                     │
                                     ▼
                           ┌────────────────────┐
                           │  record()          │
                           │  click + outcome   │
                           │  → CLICKS queue    │
                           └────────────────────┘
```

---

### 2.2 Gate Function — Decision Logic

```javascript
gate(rules, visitor, url):
  // 1. Device check
  if visitor.device not in rules.devices → 'device_not_allowed'
  
  // 2. Geo check
  if geo_targeting.enabled:
    if action='block' AND country in list → 'geo_not_allowed'
    if action='allow' AND country NOT in list → 'geo_not_allowed'
  
  // 3. Meta network block (CLOAKING)
  if datacenter_block.enabled AND block_meta AND visitor.isMeta:
    → 'meta_blocked'  (→ global fallback)
  
  // 4. Reviewer bypass — Meta/Google reviewers pass through
  //    (Unless caught by meta_blocked above)
  if visitor.reviewer → 'allowed'
  
  // 5. Paid traffic filter (CLOAKING)
  if paid_filter.enabled:
    if url[marker_key] !== marker_value → 'paid_filter'  (→ global fallback)
  
  // 6. Bot detection
  if bot_detection !== false AND visitor.is_bot → 'bot_detected'  (→ global fallback)
  
  // 7. Proxy detection
  if proxy_detection.enabled AND action !== 'allow' AND visitor.is_proxy:
    → 'proxy_detected'
  
  // 8. Datacenter block
  if datacenter_block.enabled:
    if (block_cloud AND isCloudAsn(asn)) OR asn in extra_asns:
      → 'datacenter_blocked'
  
  → 'allowed'
```

**Key insight:** Meta reviewers (facebookexternalhit UA) bypass proxy/datacenter checks, BUT if `block_meta` is ON, they get `meta_blocked` BEFORE the bypass. So Meta sees the fallback page.

---

### 2.3 Overlay Decision (Landing Page Logic)

```javascript
overlayDecision(link, req, url):
  // Step 1: Trigger parameter must be present
  if url[param_key] !== param_value (default: ?gas=mrd):
    → { show: false, outcome: 'missing' }
  
  // Step 2: Referrer whitelist
  if referrer_whitelist not empty:
    if req.Referer host not in list:
      → { show: false, outcome: 'missing' }
  
  // Step 3: Handshake token
  vh = visitorHash(ip + ua)
  token = cookie['hs_' + short_code]
  outcome = verifyToken(link.id, vh, token)
  // outcomes: valid | missing | malformed | bad_signature 
  //           | wrong_pool | wrong_visitor | expired | replayed
  
  show = (outcome === 'valid') OR (handshake_mode === 'monitor')
  
  → { show, outcome, vh }
```

**Handshake token structure:**
```
{link_id}.{visitor_hash}.{timestamp}.{HMAC_signature}
```
- Signed with HMAC-SHA256 using link ID as key
- TTL: 3600 seconds (1 hour)
- Cookie name: `hs_{short_code}`

---

### 2.4 Landing Page Rendering

When overlay is shown:
1. **Template** rendered with `{{TITLE}}`, `{{IMAGE}}`, `{{VIDEO}}`, `{{URL}}` placeholders
2. **Ads** injected at top/bottom with configured `opacity` and `display_top_N` position
3. **Auto-refresh**: `<meta http-equiv="refresh" content="{random 5-15}">`
4. **Param stripping**: `<script>history.replaceState(null,'','/{code}')</script>` — removes `?gas=mrd` from address bar
5. **Handshake cookie**: `Set-Cookie: hs_{code}={token}; Max-Age=3600`
6. **CSP sandbox** on primary host (prevents dashboard session access from user templates)

When overlay is NOT shown:
- Clean page (template only, no ads) — safe for reviewers/manual checks

---

## 3. Real-World Cloaking Example

### Setup for Meta Ads Campaign

**Link settings:**
```
original_url: https://yourmoneyblog.com/article-123
rules:
  datacenter_block: { enabled: true, block_meta: true }
  paid_filter: { enabled: true, marker_key: 'fbclid', marker_value: 'paid' }
fallback_config:
  global_fallback_url: https://yoursafeblog.com/safe-article-123
arbitrage:
  enabled: true
  destination_pool_id: {pool-uuid}
  template_ids: [{template-uuid}]
  asset_pool_id: {asset-uuid}
  ad_config_id: {ad-config-uuid}
  param_key: 'gas'
  param_value: 'mrd'
  referrer_whitelist: ['facebook.com', 'fb.com']
  auto_refresh_enabled: true
  auto_refresh_min: 10
  auto_refresh_max: 20
  handshake_mode: 'enforce'
```

**What happens:**

| Visitor | URL | Result |
|---|---|---|
| Meta ad reviewer bot | `/{code}` | `meta_blocked` → 302 to safe blog |
| Meta ad reviewer bot | `/{code}?gas=mrd` | `meta_blocked` → 302 to safe blog (meta check first) |
| Real paid user from Facebook | `/{code}?gas=mrd&fbclid=paid` | Landing page with ads overlay |
| Real paid user (2nd visit) | `/{code}?gas=mrd` | Cookie valid → overlay shown |
| Random visitor (no ad) | `/{code}` | `paid_filter` → 302 to safe blog |
| Random visitor | `/{code}?gas=mrd` | No referrer match → clean page (no ads) |
| Googlebot | `/{code}` | `bot_detected` → 302 to safe blog |

---

## 4. Data Flow — Database Tables

| Table | Purpose |
|---|---|
| `users` | User accounts |
| `sessions` | Login sessions |
| `invite_codes` | Registration codes |
| `domains` | Custom domains |
| `links` | Short links + rules + fallback_config |
| `link_routing` | Arbitrage/overlay settings (Section 2) |
| `destinations` | URL pools |
| `destination_urls` | URLs in pools |
| `assets` | Title/image/video packs |
| `templates` | HTML landing page templates |
| `ad_configs` | AdSense/CSE/AFS configs |
| `clicks` | Every visit + gate reason + handshake outcome |
| `click_daily` | Aggregated daily stats |
| `google_accounts` | Google OAuth tokens |
| `search_console_links` | GSC connections |
| `content_settings` | AI article generation config |
| `topics` | Article topics |
| `content_jobs` | Article generation jobs |

---

## 5. Caching & Performance

- **KV cache**: `link:{code}` with 3600s TTL — every edit purges it
- **Click recording**: CLICKS queue (async), fallback to direct DB write
- **Detection**: Cloudflare `request.cf` for country + ASN (no external IP service needed)

---

## 6. Local Testing Commands

```powershell
# Setup (once)
cd d:\check clone\app
npm.cmd install
npx wrangler d1 migrations apply shortlink --local

# Run tests
npm.cmd test

# Start dev server
npx wrangler dev
# → http://127.0.0.1:XXXXX

# Generate invite code
npm run invite
```

**Test URLs after starting dev server:**
```
http://127.0.0.1:XXXXX/dashboard              → login/register
http://127.0.0.1:XXXXX/{code}                 → link redirect
http://127.0.0.1:XXXXX/{code}?gas=mrd         → landing page with overlay
http://127.0.0.1:XXXXX/health                 → health check
```

---

## 7. Deployment (Cloudflare)

```powershell
# Apply migration to production D1
npx wrangler d1 migrations apply shortlink --remote

# Deploy worker
npx wrangler deploy
```

**Required bindings:**
- `DB` → D1 database `shortlink`
- `LINKS` → KV namespace
- `CLICKS` → Queue `shortlink-clicks`
- `JOBS` → Queue `shortlink-jobs`
- `IMAGES` → R2 bucket
- `ASSETS` → Static assets
- `PRIMARY_HOST` → your main domain
- Secrets: Google OAuth keys, AI API keys
