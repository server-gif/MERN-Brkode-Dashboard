CREATE TABLE users (
  id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE TABLE invite_codes (
  code_hash TEXT PRIMARY KEY, created_at TEXT NOT NULL,
  used_by TEXT REFERENCES users(id) ON DELETE SET NULL, used_at TEXT
);
CREATE TABLE domains (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  host TEXT NOT NULL UNIQUE, verified_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE links (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  short_code TEXT NOT NULL UNIQUE, custom_alias TEXT, original_url TEXT NOT NULL,
  domain_id TEXT REFERENCES domains(id), expires_at TEXT,
  rules TEXT NOT NULL DEFAULT '{}', fallback_config TEXT NOT NULL DEFAULT '{}',
  is_active INTEGER NOT NULL DEFAULT 1, click_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE INDEX links_user ON links(user_id, created_at);
CREATE INDEX links_domain ON links(domain_id);

CREATE TABLE google_accounts (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL, refresh_token TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active',
  search_console INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, UNIQUE (user_id, email)
);
CREATE TABLE destinations (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, platform TEXT NOT NULL, source_type TEXT NOT NULL, source_url TEXT, base_domain TEXT,
  google_account_id TEXT REFERENCES google_accounts(id) ON DELETE SET NULL, blogger_blog_id TEXT,
  last_sync_at TEXT, created_at TEXT NOT NULL
);
CREATE INDEX destinations_user ON destinations(user_id);
-- source: 'list' rows are replaced by a sync or an edit, 'article' rows are published articles and stay.
CREATE TABLE destination_urls (
  destination_id TEXT NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  url TEXT NOT NULL, source TEXT NOT NULL DEFAULT 'list', PRIMARY KEY (destination_id, url)
);
CREATE TABLE assets (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX assets_user ON assets(user_id);
CREATE TABLE templates (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, data TEXT NOT NULL, is_default INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE INDEX templates_user ON templates(user_id);
CREATE TABLE ad_configs (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX ad_configs_user ON ad_configs(user_id);
CREATE TABLE link_routing (
  link_id TEXT PRIMARY KEY REFERENCES links(id) ON DELETE CASCADE, id TEXT NOT NULL UNIQUE,
  enabled INTEGER NOT NULL,
  destination_pool_id TEXT REFERENCES destinations(id) ON DELETE SET NULL,
  asset_pool_id TEXT REFERENCES assets(id) ON DELETE SET NULL,
  ad_config_id TEXT REFERENCES ad_configs(id) ON DELETE SET NULL,
  template_ids TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE clicks (
  id TEXT PRIMARY KEY, link_id TEXT NOT NULL REFERENCES links(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, ts INTEGER NOT NULL,
  host TEXT, visitor TEXT, ip_address TEXT, country TEXT, city TEXT, asn INTEGER, network TEXT,
  device_type TEXT, os TEXT, browser TEXT, referer TEXT, campaign_id TEXT, reason TEXT NOT NULL,
  is_proxy INTEGER NOT NULL DEFAULT 0, proxy_type TEXT, is_bot INTEGER NOT NULL DEFAULT 0,
  is_suspect INTEGER NOT NULL DEFAULT 0, suspect_reason TEXT
);
CREATE INDEX clicks_link ON clicks(link_id, ts);
CREATE INDEX clicks_user ON clicks(user_id, ts);
CREATE TABLE click_daily (
  link_id TEXT NOT NULL REFERENCES links(id) ON DELETE CASCADE, user_id TEXT NOT NULL,
  date TEXT NOT NULL, clicks INTEGER NOT NULL, PRIMARY KEY (link_id, date)
);
CREATE INDEX click_daily_user ON click_daily(user_id, date);
-- Queues can deliver a click twice. INSERT OR IGNORE skips the copy, and because
-- the counters live in a trigger they only move for rows really inserted.
CREATE TRIGGER clicks_count AFTER INSERT ON clicks BEGIN
  UPDATE links SET click_count = click_count + 1 WHERE id = NEW.link_id;
  INSERT INTO click_daily (link_id, user_id, date, clicks)
    VALUES (NEW.link_id, NEW.user_id, date(NEW.ts / 1000, 'unixepoch'), 1)
    ON CONFLICT (link_id, date) DO UPDATE SET clicks = clicks + 1;
END;

CREATE TABLE search_console_links (
  destination_id TEXT PRIMARY KEY REFERENCES destinations(id) ON DELETE CASCADE,
  google_account_id TEXT NOT NULL REFERENCES google_accounts(id) ON DELETE CASCADE,
  property TEXT NOT NULL, last_sync_at TEXT, last_error TEXT
);
-- kind: total | page | query. type: web | discover.
CREATE TABLE search_console_stats (
  destination_id TEXT NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  type TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL,
  clicks INTEGER NOT NULL, impressions INTEGER NOT NULL, ctr REAL NOT NULL, position REAL NOT NULL,
  PRIMARY KEY (destination_id, type, kind, key)
);
CREATE TABLE content_settings (
  destination_id TEXT PRIMARY KEY REFERENCES destinations(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL, schedule_enabled INTEGER NOT NULL, data TEXT NOT NULL,
  research_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE topics (
  id TEXT PRIMARY KEY, destination_id TEXT NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  topic TEXT NOT NULL, topic_key TEXT NOT NULL, keywords TEXT NOT NULL DEFAULT '[]',
  source TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', created_at TEXT NOT NULL,
  UNIQUE (destination_id, topic_key)
);
CREATE TABLE content_jobs (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  destination_id TEXT NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  topic TEXT NOT NULL, keywords TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'pending',
  generated_title TEXT, generated_html TEXT, meta_description TEXT, meta TEXT NOT NULL DEFAULT '{}',
  review_score INTEGER, image_status TEXT NOT NULL DEFAULT 'none', error TEXT, published_url TEXT,
  local_date TEXT NOT NULL, created_at TEXT NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX content_jobs_user ON content_jobs(user_id, created_at);
CREATE INDEX content_jobs_day ON content_jobs(destination_id, local_date);
