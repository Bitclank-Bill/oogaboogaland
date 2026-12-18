# Cross-Room voice coordinator

This is the internal #1484 checkpoint in the [presence plan](https://github.com/OogaBoogaX/oogaboogaland/issues/1480). The public Worker and browser still use [the existing voice protocol](auth-and-presence.md). Only the offline tests construct this coordinator. The private receiver adapter runs against a synthetic provider.

## Ownership

One trusted owner constructs `createVoiceCoordinator` in `worker/src/voice-coordinator.js`. Its synchronous `committed(id)` lookup must read the last committed, authenticated membership. The key consists of a positive numeric account ID, private session identifier, positive owner and generation, and zone. A caller derives it from authenticated state. The browser cannot supply ownership, provider session references, a speaker grant or its own expiry.

Membership includes an absolute `expiresAt` in milliseconds, explicit `eligible` and `canPublish` decisions, and the server-side player fields for the existing voice rules. A held player, a missing record, an expired lease and stage takeover all fail closed. The host supplies current Studio policy, a synchronous `canHear` decision including private admission and hearing restrictions, and a separate `canLink` decision for the pair. Account visibility alone is insufficient. Mutual links carry the two accounts' own microphones through private thresholds. They never propagate another guest's tracks or grant publication rights.

Give the coordinator only confirmed receiver and optional microphone sessions through `bind` after opt-in. The coordinator owns at most one binding per account, 2,048 at a time in this implementation. This is a memory guard, not a measured capacity target. A move within the same session can change owner, zone and generation while keeping both SFU sessions. Notify `changed(id)` on commit or policy change. A prepared move or a failed move leaves the previous membership intact. Each notification checks the affected receiver and its listeners. A second device must retire the previous binding before reuse.

## Consent and cleanup

`worker/src/voice-consent.js` reuses the island's existing `voiceLinks` format, caps, token bucket and reciprocal consent policy. Before activation, the island must hand over exclusive write authority. Running both writers risks lost changes. Link-all accepts eligible incoming asks or withdraws the caller's asks when none are waiting. A withdrawal begins closing unauthorized subscriptions before storage acknowledges it. A write failure disables link grants pending recovery. For deletion, invalidate the directory entry first, then await `forget(id)` to remove both directions. Revocation alone retires the binding.

## Receiver and provider boundary

Construct `voiceMedia(sfu)` from `worker/src/voice-media.js` with the existing server SFU interface. Pass it as `media` to the coordinator. The host still owns opt-in and session creation. The #1489 planner can read `delivery(key)` for an explicit receiver sync. It gets all authorized IDs and publication generations, current subscriptions and busy or cleanup state. A snapshot checks each bound account once. Avoid triggering this scan on pose updates. Grants and subscription demand stay separate.

1. Use `pull(key, id, version)` to reserve one of 64 receiver slots. Only the server resolves the provider identity. The response must confirm exactly that publication. A pending offer blocks further pulls and voluntary closes.
2. If the result includes an offer, send its SDP to that receiver and return the answer through `answer(key, ticket, sdp)`. The one-use ticket expires after ten seconds. Revocation, missed deadlines and failed confirmation retire the binding. Keep SDP and tickets in memory only.
3. Use `drop(key, id, version)` for a voluntary close. Failed closes occupy their slots until confirmed. `changed(id)` and `revoke(id)` remain independent of the listener's preferences. Recheck current membership before playback.

## Cleanup and cold wake

The host must arm an alarm using `nextSweep()` after opening and after each mutation, then run `sweep()` on wake and rearm. A null deadline means idle. An uncertain pull triggers inspection of both abandoned sessions for at least twenty seconds to catch a late allocation. A failed inspection or missing confirmation remains pending.

When supplied a dedicated SQLite store, the coordinator journals only the provider receiver and optional publisher references in `voice_cleanup`. In this pilot the store is in memory. On a cold wake the owner has lost the authenticated assignments. It drains all orphan references through bounded cleanup passes before accepting any binding. An outage can therefore delay all new bindings on that owner. References remain until confirmed retirement. There are at most 2,048 rows, with no SDP, account ID, peer graph, mute choices or audio. Review retention, handling of permanent failures and the alarm host before enabling persistent use. Without SQLite the fixture cannot recover after eviction.

## Before activation

Wire committed membership, venue policy, consent notifications, opt-in browser signalling, real provider cleanup, deadlines, account deletion, stage ownership and rollback together. Keep screen-share permissions independent. Test both directions of travel, linked and isolated listeners, mute, listen-only, private venues, concurrent devices, reconnects and stage transitions with encoded audio under #1482. The local contracts exercise authorization and cleanup with a fake provider. They establish no audio continuity, device capacity or billing result.
