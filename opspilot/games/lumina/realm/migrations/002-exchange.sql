-- Additive upgrade: the small launch rectangle is embedded in v1 CHECK
-- constraints. Preserve both original columns for provenance. v2 reads/writes
-- world_x and world_y, and never uses x or y as active positions.
ALTER TABLE players ADD COLUMN zone TEXT NOT NULL DEFAULT 'field'
  CHECK(zone IN ('field','mine'));
ALTER TABLE players ADD COLUMN world_x REAL NOT NULL DEFAULT 0
  CHECK(world_x BETWEEN -12 AND 67);
ALTER TABLE players ADD COLUMN world_y REAL NOT NULL DEFAULT 14
  CHECK(world_y BETWEEN -78 AND 52);
UPDATE players SET world_x=x, world_y=y;
ALTER TABLE world ADD COLUMN encounters TEXT NOT NULL DEFAULT '{}'
  CHECK(json_valid(encounters) AND json_type(encounters)='object');

-- Original stag and bell claim keys remain in rewards with their v1 checks.
CREATE TABLE field_rewards (
  player_id INTEGER NOT NULL REFERENCES players(id),
  kind TEXT NOT NULL CHECK(length(kind) BETWEEN 1 AND 80),
  cycle INTEGER NOT NULL CHECK(cycle>=0),
  awarded_at INTEGER NOT NULL,
  PRIMARY KEY(player_id,kind,cycle)
) STRICT;

-- A live row represents exactly the lot removed from its seller. Keep settled
-- rows so old listing IDs can never be reused after a restart.
CREATE TABLE listings (
  id INTEGER PRIMARY KEY,
  seller_id INTEGER NOT NULL REFERENCES players(id),
  item TEXT NOT NULL CHECK(item IN ('fish','ore','pearl','scale','essence','shard','potion')),
  qty INTEGER NOT NULL CHECK(qty BETWEEN 1 AND 99),
  price INTEGER NOT NULL CHECK(price BETWEEN 1 AND 99999),
  created_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','bought','cancelled')),
  buyer_id INTEGER REFERENCES players(id),
  closed_at INTEGER,
  CHECK (
    (status='open' AND buyer_id IS NULL AND closed_at IS NULL)
    OR (status='bought' AND buyer_id IS NOT NULL AND buyer_id!=seller_id AND closed_at IS NOT NULL)
    OR (status='cancelled' AND buyer_id IS NULL AND closed_at IS NOT NULL)
  )
) STRICT;
CREATE INDEX open_listings ON listings(seller_id,id) WHERE status='open';

-- One receipt per committed action and account, including the input key.
-- No client-supplied profile or message body enters this audit trail.
CREATE TABLE trade_log (
  player_id INTEGER NOT NULL REFERENCES players(id),
  request_id TEXT NOT NULL CHECK(length(request_id) BETWEEN 1 AND 80),
  action TEXT NOT NULL,
  listing_id INTEGER REFERENCES listings(id),
  item TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK(qty BETWEEN 1 AND 99),
  gold_delta INTEGER NOT NULL,
  gold_after INTEGER NOT NULL CHECK(gold_after>=0),
  recorded_at INTEGER NOT NULL,
  PRIMARY KEY(player_id,request_id)
) STRICT;
CREATE INDEX trade_history ON trade_log(player_id,recorded_at DESC);

ALTER TABLE players ADD COLUMN spell_at INTEGER NOT NULL DEFAULT 0 CHECK(spell_at>=0);
ALTER TABLE players ADD COLUMN heal_at INTEGER NOT NULL DEFAULT 0 CHECK(heal_at>=0);
ALTER TABLE players ADD COLUMN kills INTEGER NOT NULL DEFAULT 0 CHECK(kills>=0);
ALTER TABLE players ADD COLUMN drake INTEGER NOT NULL DEFAULT 0 CHECK(drake>=0);
ALTER TABLE players ADD COLUMN golem INTEGER NOT NULL DEFAULT 0 CHECK(golem>=0);
ALTER TABLE players ADD COLUMN essence INTEGER NOT NULL DEFAULT 0 CHECK(essence>=0);
ALTER TABLE players ADD COLUMN shard INTEGER NOT NULL DEFAULT 0 CHECK(shard>=0);
ALTER TABLE players ADD COLUMN potion INTEGER NOT NULL DEFAULT 3 CHECK(potion>=0);
ALTER TABLE players ADD COLUMN gear INTEGER NOT NULL DEFAULT 0 CHECK(gear BETWEEN 0 AND 3);
ALTER TABLE players ADD COLUMN crafting INTEGER NOT NULL DEFAULT 0 CHECK(crafting>=0);
ALTER TABLE players ADD COLUMN contract INTEGER NOT NULL DEFAULT -1 CHECK(contract>=-1);

-- Zone-specific bounds in addition to the global coordinate checks.
CREATE TRIGGER check_new_position BEFORE INSERT ON players WHEN
  (NEW.zone='field' AND NEW.world_x < -11) OR
  (NEW.zone='mine' AND (NEW.world_x>12 OR NEW.world_y NOT BETWEEN -42 AND 12))
BEGIN SELECT RAISE(ABORT, 'Invalid position'); END;
CREATE TRIGGER check_saved_position BEFORE UPDATE OF world_x,world_y,zone ON players WHEN
  (NEW.zone='field' AND NEW.world_x < -11) OR
  (NEW.zone='mine' AND (NEW.world_x>12 OR NEW.world_y NOT BETWEEN -42 AND 12))
BEGIN SELECT RAISE(ABORT, 'Invalid position'); END;

PRAGMA user_version=2;
