-- HQ 2, LifeHash 9EA934A5. Only the existing verified public link for
-- w-s-bitcoin/ooga can receive this assignment. Fresh databases stay empty.
INSERT INTO main_room_claims (room_key, player_id, repo_id)
SELECT '10.915214,-7,20.528532', player_id, repo_id FROM character_repos
WHERE player_id = 95375789 AND repo_id = 1487313291;
