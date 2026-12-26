-- Section 2: cloaking / arbitrage routing columns on link_routing
ALTER TABLE link_routing ADD COLUMN param_key TEXT NOT NULL DEFAULT 'gas';
ALTER TABLE link_routing ADD COLUMN param_value TEXT NOT NULL DEFAULT 'mrd';
ALTER TABLE link_routing ADD COLUMN referrer_whitelist TEXT NOT NULL DEFAULT '[]';
ALTER TABLE link_routing ADD COLUMN auto_refresh_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE link_routing ADD COLUMN auto_refresh_min INTEGER NOT NULL DEFAULT 5;
ALTER TABLE link_routing ADD COLUMN auto_refresh_max INTEGER NOT NULL DEFAULT 15;
ALTER TABLE link_routing ADD COLUMN ad_delay_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE link_routing ADD COLUMN ad_delay_min INTEGER NOT NULL DEFAULT 3;
ALTER TABLE link_routing ADD COLUMN ad_delay_max INTEGER NOT NULL DEFAULT 8;
ALTER TABLE link_routing ADD COLUMN handshake_mode TEXT NOT NULL DEFAULT 'monitor';

-- Handshake outcome per click (valid | missing | malformed | bad_signature | wrong_pool | wrong_visitor | expired | replayed)
ALTER TABLE clicks ADD COLUMN handshake_outcome TEXT;
