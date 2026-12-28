-- Wrong invite codes per IP address. Too many within an hour block registration for an hour.
CREATE TABLE register_attempts (
  ip TEXT PRIMARY KEY, fails INTEGER NOT NULL, since INTEGER NOT NULL, blocked_until INTEGER NOT NULL DEFAULT 0
);
