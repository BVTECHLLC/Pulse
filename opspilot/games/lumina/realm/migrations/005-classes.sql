-- Keep existing appearance, health, inventory, quest history and position.
-- Existing travelers keep the original caster base kit as the Arcanist.
ALTER TABLE players ADD COLUMN job INTEGER NOT NULL DEFAULT 0 CHECK(job BETWEEN 0 AND 3);
ALTER TABLE players ADD COLUMN skill_a_at INTEGER NOT NULL DEFAULT 0
  CHECK(skill_a_at BETWEEN 0 AND 9007199254740991);
ALTER TABLE players ADD COLUMN skill_b_at INTEGER NOT NULL DEFAULT 0
  CHECK(skill_b_at BETWEEN 0 AND 9007199254740991);
ALTER TABLE players ADD COLUMN ultimate_at INTEGER NOT NULL DEFAULT 0
  CHECK(ultimate_at BETWEEN 0 AND 9007199254740991);
-- The class switch recovery window also covers incoming hits across reconnects.
ALTER TABLE players ADD COLUMN hurt_at INTEGER NOT NULL DEFAULT 0
  CHECK(hurt_at BETWEEN 0 AND 9007199254740991);
ALTER TABLE players ADD COLUMN charge INTEGER NOT NULL DEFAULT 0 CHECK(charge BETWEEN 0 AND 100);
PRAGMA user_version=5;
