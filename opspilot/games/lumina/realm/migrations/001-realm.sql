-- Vesperwake has a dedicated database. Signal accounts and inventory are separate.
PRAGMA application_id=0x56535052;
CREATE TABLE players (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash BLOB NOT NULL,
  salt BLOB NOT NULL,
  palette INTEGER NOT NULL CHECK (palette BETWEEN 0 AND 4),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  x REAL NOT NULL DEFAULT 0 CHECK(x BETWEEN -11 AND 13),
  y REAL NOT NULL DEFAULT 14 CHECK(y BETWEEN -14 AND 18),
  hp INTEGER NOT NULL DEFAULT 100 CHECK(hp>0),
  level INTEGER NOT NULL DEFAULT 1 CHECK(level BETWEEN 1 AND 20),
  xp INTEGER NOT NULL DEFAULT 0 CHECK(xp>=0),
  gold INTEGER NOT NULL DEFAULT 0 CHECK(gold>=0),
  quest INTEGER NOT NULL DEFAULT 0 CHECK(quest BETWEEN 0 AND 3),
  scale INTEGER NOT NULL DEFAULT 0 CHECK(scale>=0),
  ore INTEGER NOT NULL DEFAULT 0 CHECK(ore>=0),
  fish INTEGER NOT NULL DEFAULT 0 CHECK(fish>=0),
  pearl INTEGER NOT NULL DEFAULT 0 CHECK(pearl>=0),
  mining INTEGER NOT NULL DEFAULT 0 CHECK(mining>=0),
  fishing INTEGER NOT NULL DEFAULT 0 CHECK(fishing>=0),
  mine_at INTEGER NOT NULL DEFAULT 0,
  fish_at INTEGER NOT NULL DEFAULT 0,
  attacked_at INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  player_id INTEGER NOT NULL UNIQUE REFERENCES players(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX sessions_exp ON sessions(expires_at);
CREATE TABLE world (
  id INTEGER PRIMARY KEY CHECK(id=1),
  bell INTEGER NOT NULL DEFAULT 0 CHECK(bell IN(0,1)),
  spawn INTEGER NOT NULL DEFAULT 1,
  hp INTEGER NOT NULL DEFAULT 105 CHECK(hp BETWEEN 0 AND 105),
  respawn_at INTEGER NOT NULL DEFAULT 0,
  last_hit INTEGER NOT NULL DEFAULT 0
) STRICT;
INSERT INTO world(id) VALUES(1);
CREATE TABLE hits (
  player_id INTEGER PRIMARY KEY REFERENCES players(id),
  hit_at INTEGER NOT NULL
) STRICT;
-- A reward key can commit once per account per encounter or quest.
CREATE TABLE rewards (
  player_id INTEGER NOT NULL REFERENCES players(id),
  kind TEXT NOT NULL CHECK(kind IN ('bell','stag')),
  cycle INTEGER NOT NULL,
  awarded_at INTEGER NOT NULL,
  PRIMARY KEY(player_id,kind,cycle)
) STRICT;
PRAGMA user_version=1;
