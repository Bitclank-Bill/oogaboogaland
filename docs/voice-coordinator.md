# Cross-Room voice coordinator

This is the internal #1484 checkpoint in the [presence plan](https://github.com/OogaBoogaX/oogaboogaland/issues/1480). The public Worker and browser still use [the existing voice protocol](auth-and-presence.md). Only the offline tests construct this coordinator. There is no deployment switch or live SFU adapter yet.

## Ownership

One trusted owner constructs `createVoiceCoordinator` in `worker/src/voice-coordinator.js`. Its synchronous `committed(id)` lookup must read the last committed, authenticated membership. The key consists of a positive numeric account ID, private session identifier, positive owner and generation, and zone. A caller derives it from authenticated state. The browser cannot supply ownership, provider session references, a speaker grant or its own expiry.

Membership includes an absolute `expiresAt` in milliseconds, explicit `eligible` and `canPublish` decisions, and the server-side player fields for the existing voice rules. A held player, a missing record, an expired lease and stage takeover all fail closed. The host supplies current Studio policy, a synchronous `canHear` decision including private admission and hearing restrictions, and a separate `canLink` decision for the pair. Account visibility alone is insufficient. Mutual links carry the two accounts' own microphones through private thresholds. They never propagate another guest's tracks or grant publication rights.

Give the coordinator only confirmed receiver and optional microphone sessions through `bind` after opt-in. The coordinator owns at most one binding per account, 2,048 at a time in this implementation. This is a memory guard, not a measured capacity target. A move within the same session can change owner, zone and generation while keeping both SFU sessions. Notify `changed(id)` on commit or policy change. A prepared move or a failed move leaves the previous membership intact. Each notification checks the affected receiver and its listeners. A second device must retire the previous binding before reuse.

## Consent and cleanup

`worker/src/voice-consent.js` reuses the island's existing `voiceLinks` format, caps, token bucket and reciprocal consent policy. Before activation, the island must hand over exclusive write authority. Running both writers risks lost changes. Link-all accepts eligible incoming asks or withdraws the caller's asks when none are waiting. A withdrawal begins closing unauthorized subscriptions before storage acknowledges it. A write failure disables link grants pending recovery. For deletion, invalidate the directory entry first, then await `forget(id)` to remove both directions. Revocation alone retires the binding.

`pull` accepts one account ID at a time and returns the account, confirmed MID and publication version. It serializes receiver mutations by refusing overlapping work, keeps the existing 64-track cap, and checks both endpoints before and after provider work. An unconfirmed allocation retires the receiver. Failed closes continue to occupy their slots. The host must drive `sweep()` at lease expiry and on cleanup retries, including after disconnect. The fake adapter models idempotent close and retirement, including unknown allocations. Live integration needs a durable cleanup queue and recovery after object eviction.

## Before activation

Wire committed membership, venue policy, consent notifications, opt-in browser signalling, real provider cleanup, deadlines, account deletion, stage ownership and rollback together. Keep screen-share permissions independent. Test both directions of travel, linked and isolated listeners, mute, listen-only, private venues, concurrent devices, reconnects and stage transitions with encoded audio under #1482. The local contracts exercise authorization and cleanup with a fake provider. They establish no audio continuity, device capacity or billing result.
