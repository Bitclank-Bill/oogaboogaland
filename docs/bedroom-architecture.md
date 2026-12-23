# Personal bedroom architecture

This draft runs only in the [local HQ preview](debug.md). It does not change
the public room file format. The editor owns the complete layout and its byte
limit. Before accepting the architecture member, run
`BL.bedroomDesign.valid(architecture)` on both the Worker and the page.
Reject the entire update on failure and retain the last authorized layout.
Never accept a URL, geometry, numeric opening size or permission in this member.

A sample architecture member for the editor is

```json
{
  "window": { "material": "stained", "cover": "curtains", "trim": "#e7a24d" },
  "door": { "material": "timber", "pattern": "bands" },
  "partition": {
    "material": "stone",
    "door": { "material": "bronze", "pattern": "steps", "studs": true },
    "airlock": true
  },
  "master": "side",
  "lights": [
    { "kind": "wall", "at": "window", "switch": "window", "color": "#ffb752", "brightness": 1 }
  ]
}
```

## Entrances

The island owns the corridor and window dimensions. For an installed layout
the gate controller calls `BL.bedroomArchitecture.fromLayout(root, hq, row, controls)`.
The resolved row carries the island room object, public owner handle and
`row.layout.architecture` from the active slot. The call returns null when
that member is absent. The installed site is also available on
`row.architecture` for interior cover motion and firelight. Keep one site
per installed room. The controller calls
`site.dispose()` when the claim changes or the visit ends. This releases the
walls, lighting and visual nodes. Only the site nearest the eye can reserve
light slots. Switch interaction uses the player's position.

For the private cutaway call
`BL.bedroomArchitecture.create(root, room, aperture, design, controls)`
with the editor's room and aperture in the same local frame. Preserve the
island radius and entrance for the partition depth. Omit the prop registry.
This preview has no world collision, no live registration and no socket.
Dispose the site when switching slots or closing the preview. Omitting
controls in either builder leaves switches read-only with the lights on.

The entrance controller keeps the usual LifeHash panel when there is no
`doorFace`. Otherwise it supplies the dimensions to that builder and keeps its
own core, mount and blocker. For an operable window the controller supplies
eased motion to `pose(slide, drawn)` instead of mounting a second window.
`cover(amount)` changes the cover even when the leaves are stationary. Both
values run from zero to one. Keep a wall permanently solid and exclude it
from the window controls and acoustic openings.

The partition leaves a corridor-width centre. Its depth runs from the room
centre toward the hall. Use `BL.bedroomDesign.partitionDepth(room)` to
reserve standing room between the panels in short basement passages.
Keep this space clear in the editor. The installed partition registers its
two fixed walls with the island prop registry and removes them on disposal.
Pass the camera sweep in the gate controller's radial frame to
`partition.wallClear`, including when the centre is open.
When there is a panel, the controller registers a separate threshold and
feeds its normalized slide to `partition.pose`. Both entrances inherit the
room's permissions. Closed panels
and walls must obstruct the camera and sound. Never grant passage on the
strength of a visual slide.

For a pair, feed authorized requests, moving or open thresholds and occupied
thresholds as OUTER and INNER bit masks to `BL.bedroomDesign.targets`.
An empty mask asks both to close. The requested side waits for the other to
close. Occupancy holds a moving or open panel clear. Someone waiting at a
closed panel cannot start it while the opposite panel is closing. Leave
Door Open overrides pairing. The controller must detect a
retreat to the hall, keep the exit available after a revocation or disconnect,
and never close across a body.

The [offline presets](debug.md) use the Stage 2 entrance controller when
available. Create the architecture first so the controller can find the
partition and window. The fixture steps one local player and installs the
controller's camera sweep and sound filter until disposal. The standalone
static inner panel has no access effect. Multiplayer acceptance is pending.

## Lighting

Use a single light reservation in the hub for architecture and interiors.
After pickups, keep one slot for the island and one for the first active
fire source, with the hearth first. Pass the remaining budget to
`site.wanted(eye, budget)`. Lamps take priority over daylight and then
exterior spill. Any spare slots go to the other burning fixtures.
Call each light writer once with its reservation, even on the fallback renderer.

The interiors controller calls `site.firelight(level)` independently of
electrical power. The spill samples the window mouth. Drawing the cover
cuts both spill and incoming daylight without moving the panes. A closed
cover does not silence an open window. Sound uses the gate controller's
transmission at the listener and the source.
The sunlight and spill are local point-light approximations. They do not trace
individual shadows. Validate the provisional lamp budget on both device sizes
before enabling multiple rooms.

Supply initial `bits`, a local permission check `can(index)` and a setter
`set(index, on)`. The offline sample applies a change in memory. Online,
keep switches disabled until authoritative room state arrives. On the server
load lighting by owner and zero-based saved slot. Check admission, current
design, rate and reach against the live body before calling `writeLighting`.
Supply the actor ID and verified guest flag from the server session and
access decision. Only the requested index, on/off and expected version come
from the player.
At commit the write rechecks the Stage 1 owner and grant tables and the
Stage 2 guest suspension setting. Both migrations must be present. Do Not
Disturb alone leaves approved guest switches available. Bit zero is
owner-only power. The following bits correspond to lights in layout order.

Broadcast the committed bits, version and switch index to subscribed views.
Apply a new acknowledgement with `site.circuit.apply(bits, index)` within
the same design. It sends one switch cue at the physical rocker through the
interior's spatial sound path. Use `site.circuit.apply(bits)` for silent
initial and replacement snapshots. On a failed write
refresh the authoritative snapshot. Clear the subscription at a slot change
or move. The store has no public endpoint and needs the access migration and
the live room controller before use. Test on staging before enabling it.
