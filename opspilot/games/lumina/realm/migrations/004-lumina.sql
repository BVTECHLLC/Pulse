-- Realm of Lumina. Keep the original two coordinate generations frozen.
-- v2's field / mine constraints and triggers remain attached to the old
-- coordinates. New maps share a distinct active position and zone.
ALTER TABLE players ADD COLUMN active_x REAL NOT NULL DEFAULT 0
  CHECK(active_x BETWEEN -13 AND 67);
ALTER TABLE players ADD COLUMN active_y REAL NOT NULL DEFAULT 14
  CHECK(active_y BETWEEN -78 AND 52);
ALTER TABLE players ADD COLUMN active_zone TEXT NOT NULL DEFAULT 'field' CHECK(
  (active_zone IN ('field','coast') AND active_x BETWEEN -11 AND 67 AND active_y BETWEEN -78 AND 52) OR
  (active_zone IN ('mine','caldera','astral','heart') AND active_x BETWEEN -12 AND 12 AND active_y BETWEEN -42 AND 12) OR
  (active_zone='arena' AND active_x BETWEEN -13 AND 13 AND active_y BETWEEN -13 AND 13)
);
UPDATE players SET active_x=world_x,active_y=world_y,active_zone=zone;

ALTER TABLE players ADD COLUMN hero INTEGER NOT NULL DEFAULT 0 CHECK(hero BETWEEN 0 AND 3);
ALTER TABLE players ADD COLUMN hair INTEGER NOT NULL DEFAULT 0 CHECK(hair BETWEEN 0 AND 4);
ALTER TABLE players ADD COLUMN skin INTEGER NOT NULL DEFAULT 0 CHECK(skin BETWEEN 0 AND 3);
-- Contiguous key count rather than arbitrary flags. The server grants them
-- one at a time only after physically collecting a personal guardian relic.
ALTER TABLE players ADD COLUMN key_count INTEGER NOT NULL DEFAULT 0 CHECK(key_count BETWEEN 0 AND 4);
ALTER TABLE players ADD COLUMN prime INTEGER NOT NULL DEFAULT 0
  CHECK(prime=0 OR (prime=1 AND key_count=4));
ALTER TABLE players ADD COLUMN power TEXT NOT NULL DEFAULT 'flare'
  CHECK(power IN ('flare','shield','dash'));
ALTER TABLE players ADD COLUMN power_at INTEGER NOT NULL DEFAULT 0 CHECK(power_at>=0);
-- The private drop queue, node timers and mission state commit together with
-- the character's balances. No separate out-of-transaction pickup journal.
ALTER TABLE players ADD COLUMN pending_drops TEXT NOT NULL DEFAULT '[]'
  CHECK(json_valid(pending_drops) AND json_type(pending_drops)='array');
ALTER TABLE players ADD COLUMN node_timers TEXT NOT NULL DEFAULT '{}'
  CHECK(json_valid(node_timers) AND json_type(node_timers)='object');
ALTER TABLE players ADD COLUMN mission_state TEXT NOT NULL DEFAULT '{}'
  CHECK(json_valid(mission_state) AND json_type(mission_state)='object');
PRAGMA user_version=4;
