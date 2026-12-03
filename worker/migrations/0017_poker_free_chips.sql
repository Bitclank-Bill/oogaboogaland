-- The free chips each player has been given since their first 1,000 (worker/src/games/poker-bank.js): the cashier's
-- top-ups and a table's. Below 0 while some of that first 1,000 is still to be taken. Everyone starts again at 0 here.
ALTER TABLE poker_chips ADD COLUMN free INTEGER NOT NULL DEFAULT 0;
