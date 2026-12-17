# Open joining

Anyone with a GitHub account can play: they sign in and have an Ooga at once, with no pull request, no invite and no
wait. A custom look comes from a repository of their own ([character-repos.md](character-repos.md)), with no pull
request either. This page is the design, its limits, and how it is turned on.

Status: built behind `OPEN_JOINING` (Wrangler config), `"1"` on staging and `"0"` in production. **Islands** below is
designed and not built, and should come before production is opened: one island holds 32 players.

## Who is who

- **The cast** (`src/characters/`, `src/characters-baked/`) is the crew that lives on the island whether or not its
  owners are here. It ships in the page, so it stays bounded (`MAX_CHARACTERS`, 128). Joining no longer adds to it.
- **Everyone else** is a player whose Ooga exists while they are here. It is named by their GitHub login in lower case.
  Its default look is hashed from that name, and a published one is fetched by the pages that meet it.
- **Ooga Chat** keeps its own rule: speaking there by a GitHub account alone still takes a contributor
  (`chat-capability.js`).

An account is decided by `accountDecision` (`worker/src/open-joining.js`): the cast's owner, else a contributor Oogatron
vouches for, else open joining. An Oogatron outage cannot stop a newcomer. Display names are free
to match; only the GitHub login tells two accounts apart. Every Ooga in the cast is named for its owner's login
too (`scripts/character-rename.mjs` follows a rename), so a clash needs an owner who renamed their GitHub account and a
stranger who then took the old login before the cast followed. That stranger gets no Ooga until it has
(`?signin=name-taken`), since the island would take the two for one.

## What grows with the players, and what does not

| | Cost |
|---|---|
| The page | Nothing. It ships the cast alone. |
| `GET /api/characters/published` | The cast's rows alone, at the edge for 30 s. |
| `GET /api/characters/published?handles=a,b` | What a page asks for the players it meets, one request for those of a moment, 40 handles at most, one indexed read. |
| A character's file | In R2 (`CHARACTERS`) by its digest, a year in browsers and a day at the edge. D1 keeps the row. A replaced file is deleted. |
| A page's memory | The players met, with those gone forgotten past 96 (`character-live.js` `MET_KEEP`). |
| GitHub's limit (5,000 requests an hour on one token) | One request a sign-in, then free conditional reads. Once GitHub says the limit is spent, nothing asks again until it lifts. |
| `GET /api/profiles/sayings` | The cast's alone. |

## Limits

| Limit | Value | Where |
|---|---|---|
| Sign-in attempts | 10 a minute an address | `AUTH_LIMITER` |
| Revisions published | 20 a UTC day an account; the newest is read the day after | `PUBLISH_PER_DAY` |
| Detail of a character outside the cast | 40,000 vertices, 30,000 faces, 1 MiB | `characterBaked.JOIN_LIMITS` |
| Its name | The account's login; the file may name no other | `checkCharacter` |
| Public character reads the edge does not hold | 120 a minute an address | `CHARACTER_READ_LIMITER` |
| Reports | 20 a day a player, one kept for each Ooga | `REPORTS_PER_DAY` |

There is no account age limit and no daily cap on joining, on purpose: many players make their GitHub account to play.

## Moderation

Nobody approves a character first, so what the validator cannot judge is handled after. A player's profile has **Report
this Ooga**. For Team Ooga Booga (the `TEAM_IDS` secret) it also has **Remove character**, which takes the character off
every page and publishes no more of it (they play on as a default Ooga), and **Ban account**, which puts them out at
once and refuses their next sign-in. A report alone hides nothing. A removal outlives a deleted account.

The rest is `/api/characters/moderation` (`worker/src/character-moderation.js`). From the browser console on the island,
signed in as a team member:

```js
const moderate = (body) => fetch("/api/characters/moderation", body && { method: "POST", body: JSON.stringify(body) }).then((r) => r.json());
await moderate();                                           // what is paused, what is reported, who is blocked
await moderate({ action: "pause", what: "joining" });       // no new accounts; everyone who has joined still plays
await moderate({ action: "pause", what: "publishing" });    // no new characters or changes
await moderate({ action: "resume", what: "joining" });
await moderate({ action: "unblock", handle: "someone" });   // also: block, ban, unban, dismiss (their reports)
```

## Turning it on

1. Make the buckets once, private, before the first deploy that names them (a deploy fails without): from `worker/`,
   `npx wrangler r2 bucket create oogaboogaland-staging-characters` and
   `npx wrangler r2 bucket create oogaboogaland-production-characters`. Characters already in D1 stay there and are
   served from there until their next revision.
2. Deploy staging (migrations `0028_open_joining.sql` and `0029_match_ooga_names.sql`). Sign in with an account that has never contributed, publish a
   repository for it, and meet it from a second account.
3. Production: set `OPEN_JOINING` to `"1"` and deploy.
4. Set the repository variable `CHARACTER_OPEN_JOINING` to `true`. The intake then turns away a pull request that adds a
   new character and says to sign in instead. Changes to characters in the cast still land as they do today, until each
   moves to its owner's repository ([character-repos.md](character-repos.md), Moving the current cast).

To go back, set `OPEN_JOINING` to `"0"`: newcomers' sessions read as signed out, and nothing of theirs is deleted.

## Islands (to build)

One Durable Object holds the island and refuses the 33rd player (`MAX_PLAYERS`, 32). Raising that number helps only so
far: every player's movement goes to every other near them, so the work grows with the square of the crowd. The answer is
more islands, each the same place with its own crowd:

- **Rooms.** `island` stays the first; `island:2`, `island:3` and on are the same class. Each has its own aquarium room,
  since the two are ordered together, its own game tables, and its own NPC crew on the server.
- **Who goes where.** A small directory object hears each room's head count and answers with an island at sign-in: the one
  a friend's link names, else the fullest with space kept for friends, else a new one. Nobody is refused while
  another island can be made. An empty one sleeps and costs nothing.
- **What is shared by all.** Accounts, chips, high scores, equipment, characters, the pile and Ooga Chat's live stage.
- **What belongs to one island.** Movement, voice, text chat, props, seats, duels and games.
- **What has to change.** Every place that names `"island"` or `"emberden-aquarium"` (the account's own room must be
  looked up, and news for everyone must reach every room), the World Map, Online Oogas, and a way to choose an island.
