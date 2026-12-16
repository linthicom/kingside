-- Kingside accounts. Apply with:  npx wrangler d1 execute kingside --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS users (
  id       INTEGER PRIMARY KEY,
  name     TEXT NOT NULL,                 -- as typed at sign-up
  name_key TEXT NOT NULL UNIQUE,          -- lower case, for lookups
  pw       TEXT NOT NULL,                 -- pbkdf2$<iterations>$<salt>$<hash>
  created  INTEGER NOT NULL,
  seen     INTEGER NOT NULL DEFAULT 0,
  bio      TEXT NOT NULL DEFAULT '',
  country  TEXT NOT NULL DEFAULT '',
  fav      TEXT NOT NULL DEFAULT '',      -- favourite character id
  lichess  TEXT NOT NULL DEFAULT '',
  chesscom TEXT NOT NULL DEFAULT '',
  pic      TEXT NOT NULL DEFAULT '',      -- '' | 'char:<id>' | 'img:<hash>'
  stats    TEXT NOT NULL DEFAULT '{}'     -- public numbers, worked out from the save
);

CREATE TABLE IF NOT EXISTS sessions (
  hash    TEXT PRIMARY KEY,               -- sha-256 of the cookie token; the token itself is never stored
  user_id INTEGER NOT NULL,
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS saves (
  user_id INTEGER PRIMARY KEY,
  data    TEXT NOT NULL,
  version INTEGER NOT NULL,
  updated INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS avatars (
  user_id INTEGER PRIMARY KEY,
  hash    TEXT NOT NULL,
  data    BLOB NOT NULL
);

-- rate limiting: one row per counted event
CREATE TABLE IF NOT EXISTS hits (
  k  TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS hits_k ON hits(k, ts);

-- sign-in with Google / Lichess: one row per linked outside account
CREATE TABLE IF NOT EXISTS identities (
  provider TEXT NOT NULL,                 -- 'google' | 'lichess'
  sub      TEXT NOT NULL,                 -- the provider's id for the person
  user_id  INTEGER NOT NULL,
  created  INTEGER NOT NULL,
  PRIMARY KEY (provider, sub)
);
CREATE INDEX IF NOT EXISTS identities_user ON identities(user_id);

-- someone who signed in with a provider but hasn't picked a username yet
CREATE TABLE IF NOT EXISTS pending (
  hash     TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  sub      TEXT NOT NULL,
  hint     TEXT NOT NULL DEFAULT '',      -- a suggested username
  expires  INTEGER NOT NULL
);
