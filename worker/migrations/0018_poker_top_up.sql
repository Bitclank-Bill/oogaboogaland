-- Whether a player has ever held 10,000 chips in all (worker/src/games/poker-bank.js): their free top-ups then bring them to
-- 10,000 rather than 1,000, for good. Whoever holds that many now has it already.
ALTER TABLE poker_chips ADD COLUMN unlocked INTEGER NOT NULL DEFAULT 0 CHECK (unlocked IN (0, 1));
UPDATE poker_chips SET unlocked = 1
  WHERE chips + COALESCE((SELECT SUM(json_extract(j.value, '$.chips')) FROM json_each(poker_chips.play) j), 0) >= 10000;
