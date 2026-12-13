# Poker recordings

Poker and blackjack share the approved CC0 recordings in [CREDITS.md](../CREDITS.md). Multi-take selections use **Take C**, except the chip landing and the bet, which rotate through several takes (`VARIANTS` in `poker-foley.js`). The player varies the speed and strength of each physical sound slightly. A low-pass filter softens contacts on the felt. As the table fades with distance, the filter closes and two short reflections become more audible relative to the direct sound. The clock and turn cues bypass these effects.

| Event | Approved mix |
| --- | --- |
| Animated riffle | `shuffle-short.wav`, the short riffle cut for each animated pass |
| Dealt card | `deal-3.wav` (C) |
| Chip landing (winnings stacked, pots pushed) | `chip.wav` (A) and `chip-2.wav` (B), alternating |
| A seat's chip shuffle (`poker-chip-shuffle.js`) | the chip landing's two takes, alternating, for each chip landing in the riffle and each squaring tap, at a level and pan from the seat's distance and side, never taking the last three ordinary voices |
| Bet, raise, call or blind | `bet.wav` (A), `bet-2.wav` (B) and `bet-3.wav` (C) in turn, each cut before its second chip hit (at 0.22, 0.30 and 0.29 s, a 50 ms fade out): `bet-1-short.wav`, `bet-2-short.wav`, `bet-3-short.wav` |
| Check | `check-3.wav` (C) twice, a double knock: each knock meets the felt as the checking hand raps it (`pokerTells.RAPS`, 0.36 and 0.52 s into the tell), the second a little softer |
| Fold | `fold-3.wav` (C) |
| Your turn | Silent at poker. Blackjack uses `your-turn.wav` at reduced volume |
| Three seconds left | `low-time.wav`, clock ticks (at three seconds since 2026-12-02) |
| Time bank begins | none (since 2026-12-02; `time-bank.wav`, knock and ticks, is still packaged) |
| Your clock expires | `turn-bell-short.wav`, the desk bell (`turn-bell.wav`) cut to 0.7 s with a 0.35 s fade |
| Any player goes all in | `all-in.wav`, larger chip-stack shove |
| Pot you win (including a split pot, excluding refunds) or a net win at blackjack | `win.wav` |
| Other pot collected or blackjack settlement | `pot.wav`. A table of pushes gets a single chip sound |
| Room hum | `casino-room.wav`, the 32-second casino/crowd loop: **off** since 2026-12-02 (the poker room no longer starts it, and nothing synthesized stands in); the clip and its player are kept |

Each bet starts with the single contact in the approved take. Two or more chips add a softer click and five or more add a second, leaving at least three ordinary voices free for other play. The count uses the denominations each game puts on the felt. Simultaneous blackjack stakes sound together. Early collections and payouts follow the dealer's chip slides.

Enable **Table sounds** in either game's table settings. The choice is remembered in this browser under `ooga-poker-table-sound`. When saved on, sounds start with the first press or key. The **Table sounds** volume and global mute apply. Lounge music has its own controls.

Hosted builds defer a small descriptor until poker audio starts and fetch only the enabled player's recordings, from hashed same-origin `/audio/poker-*.mp3` files. The portable page embeds the same bytes. No third-party runtime requests, dependencies or content-policy changes. Each clip shares one pending fetch/decode across retries. Loads are bounded, failed table loads show a quiet-play notice and may be retried by checking the option again. Missed events are never queued for playback after loading.

Each table player has eight physical voices, one clock voice and one reserved all-in/win voice; gain and pan nodes are reused. Web Audio requires a fresh one-shot source for each recording; sources are capped by those slots, disconnected when done and stopped on deselection/disposal. A clock-stage transition replaces the preceding alert, except that an immediate next-turn knock is skipped while the expiration bell finishes. Returning to an already-running turn does not replay its expired stages. Switching tables and reconnecting establish a new baseline rather than replaying actions. The room holds one looping source and releases it and its decoded buffer on exit.

`node scripts/poker-foley.mjs <approved-review/v2-directory>` packages the approved WAVs with the host's ffmpeg. It is an authoring tool, not a build dependency. Input filenames and SHA-256 hashes are recorded beside the committed bytes in `poker-foley-data.js`; ordinary builds need only those committed bytes. MP3s are written to seekable files before packaging to retain encoder-delay/padding metadata for the room loop.

For the maintainer play-test, enable Table sounds and play a practice and a live hand in both views. Check deals, checks, folds, small and large bets, an all-in call and raise, a split pot, an uncalled refund and the clock. At blackjack try side bets, a split, a double and a push. Listen beside a table and from the quartet couch, then check table switching, reconnection, mute, both volume controls and exit during loading. Browser and full-suite testing require the task's explicit testing scope (AGENTS.md).
