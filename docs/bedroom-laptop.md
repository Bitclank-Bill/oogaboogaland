# Bedroom laptop preview

[Issue #1796](https://github.com/OogaBoogaX/oogaboogaland/issues/1796) is approved for local implementation and review. Leave public deployments and paid media services unchanged.

## Local setup

Use the integrated Personal Bedrooms build (#1778, #1781, #1780, #1779 and #1783), including bedroom migrations 0048–0053. The editor branch alone can render furniture. Live controls require the island’s bedroom admission service from #1781.

1. Stage the local site with `BEDROOM_LAPTOP_OWNER=95375789 npm run build:site`. This adds the same-origin audio worklet and the privacy-enhanced YouTube frame permission to that site only.
2. Use the local Worker with `ENVIRONMENT=local`, a loopback HTTP `SITE_ORIGIN`, character repositories, bedroom access, privacy, interiors and editor enabled. Set `BEDROOM_LAPTOP_OWNER` to the same numeric GitHub ID on the Worker. The example selects w-s-bitcoin.
3. Publish the ordinary `writing-desk` preset in the owner's verified room. The [HQ 2 example](https://github.com/w-s-bitcoin/ooga/blob/46317a1/main-room/room.json) uses cedar and amber. No custom script, link or account identifier belongs in the layout.
4. Sign in and approach the laptop. Open **Laptop** to paste a YouTube URL or select a browser tab. Stop the current source before switching. The editor shows the idle laptop and moves it with the worktop.

### HQ 2 furnishings

The pilot owner’s unpartitioned writing desk preset with empty shelves and no explicit window cover selects the simple study. A low walnut table holds the laptop in the window corner. Both beanbags sit against the north wall, facing the projector screen. Approach either empty bag from the front and choose **Sit** to enter first person facing the screen. Press **X** to switch between carry and combat while seated. In carry, drag to look around with the pointer free. Combat captures the mouse and shows a small dot. Both modes stay in first person. Standing restores your previous camera perspective and keeps the mode you chose. Sitting keeps the laptop open. The Ooga settles against the raised back of the bag with short legs up on the cushion or longer legs hanging over the rim. Both hands relax. Weapons and the removable jetpack lean against the stone wall, and the jetpack button hides until you stand. The head turns around a vertical axis so the view stays level. The shoulders turn slightly while the elbows bend to keep both open hands resting on the raised sides of the cushion. Other players see the same turn. Standing returns the gear.

The narrow study rug runs beneath the pull-down screen, opposite the beanbags. The owner’s active companion settles on it while the owner is inside and follows again on exit. The crocodile lies lengthwise facing the door. It lifts its head to follow nearby visitors inside the room and lunges forward with one quick snap if someone crowds its snout. This is a visual warning with no damage. It ignores its owner, settles again when visitors back away and stands before following its owner out. Direct pet control still takes priority.

The rust beanbag nearest the laptop also keeps the lower bed’s rest ID and the owner’s home assignment. Approach from the table side for **Sleep**. The owner’s Ooga sleeps in the same reclined position with eyes closed, without changing sides. The returning NPC takes priority over a visitor sitting there. Sleep ends playback, closes the lid and retracts the screen. Waking opens the laptop with its idle picture.

The west wall north of the entrance has a shallow inset fireplace with softened coal sounds. The window stays bare. The room omits the upper bunk, dresser, drawers, rocker, candle, torch, sign and lanterns. The editor also checks saved placements against the ordinary layout for use with the pilot off.

Keep the required welcome text in the repository preset for the standard room. The pilot leaves it off the wall. Other owners keep their usual furnishings.

## What each person controls

Only the owner can start playback, seek for everyone, toggle the projector or stop playback. The island verifies the socket, claimed bedroom, numeric owner and current admission. It checks the published writing desk on start and every five seconds during playback. A missing publication, departure, lost connection or expired watch ends the session. The owner sees subscriber counts, which include browsers waiting for playback permission.

**Projector.** Open **Laptop** and choose **Turn projector on**. The projector above the centre of the north wall lights up and the screen unrolls on the south wall. The 5.6 m × 3.15 m picture keeps the laptop’s 16:9 aspect ratio. Each speaker sits midway between the black border and the start of the cut corner, with the cabinet front level with the screen. The screen shows the idle desktop until playback starts. For a shared browser tab both surfaces display the same frame, and each channel plays from its own wall speaker. **Turn projector off** rolls up the screen and returns audio to the laptop. Switching preserves the playback clock, fullscreen and personal volume. Stopping playback also turns off the projector.

**YouTube.** Watch, short, live and embed links reduce to a video ID and optional time. Joining uses the server start clock. Use **Seek everyone** for shared time changes. Native scrubbing, pause, volume and fullscreen affect only that viewer. **Sync to room** rejoins the shared clock. Buffering, ads, autoplay restrictions and unavailable embeds can interrupt alignment. The single native player moves from the lid to the deployed screen. It docks if the chosen surface is too small, behind the camera or offscreen. This iframe cannot use the room depth buffer or spatial audio.

**Browser tab.** Select only a tab you intend to show, including any subsequent navigation. Enable tab audio in Chrome. Pause and scrub at the source. The laptop shows a depth-tested image.

**Live tab** starts in **Fill video** mode. Fullscreen the video in its source tab and let the controls fade. The host trims stable pairs of black bars in the capture and fills the room screens without stretching. Use **Zoom** for borders that remain. This crop also goes to visitors. Fill can clip the picture when aspect ratios differ. Choose **Fit entire tab** to restore the edges, including controls or captions. The whole tab remains shared, so cropping is not a privacy control.

**Fullscreen** uses the host’s original capture with the detected crop, or the visitor’s received picture. Move the pointer to the bottom and choose **Fit picture** to see the whole available frame. This choice affects only your fullscreen view. Press Escape to return.

Listeners may need **Enable audio** after joining. Shared tab volume is personal and starts at 70%. At 100% with master volume at 100%, the laptop plays at the captured level within two metres. At the default level the laptop boosts the difference between left and right by 24% while keeping centred sound steady. The boost tapers off as the combined volume approaches 100% to leave room for peaks. The far side gets gently quieter as you walk away. Across the room, distance alone reduces gain by at most 10%. The projector uses the physical direction of each wall speaker without extra stereo widening. Door settings and mute still apply. A browser that keeps playing the original tab can produce a second, non-spatial copy.

Room membership governs video. The entrance passage carries audio only. Outside on the same floor, sound fades to silence eight metres from the open door or window. Hold the door open to hear the full fade in the hall. An automatic door can shut earlier. Opening the window alone does not send audio into the hall. Receivers apply distance, direction and gate transmission. Only the captured tab has spatial audio. The local prototype uses independent JPEG frames (640 × 360, up to 10 fps) and 16-bit stereo PCM at 48 kHz (about 1.54 Mbit/s per listener before transport overhead). It drops oversized or backlogged frames. Review bandwidth, privacy and the audience transitions before considering any public rollout. Coordinate with the author of #1001 before adapting Lecture Hall transport.
