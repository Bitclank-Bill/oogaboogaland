// Move the solid, seat and stand-up point together. The room decides claims and
// simulates the tow from the player's normal poses. Solo uses the same solver.
(() => {
  "use strict";
  const BL = window.BL, { createNode, addChild, updateLocal } = BL.scene;
  const { mat4, quat } = BL.math, chairs = BL.outlookChairs;
  const place = (seat, x, z, ry) => {
    seat.node.position.x = seat.x = x;
    seat.node.position.z = seat.z = z;
    seat.node.rotation.y = seat.ry = ry;
    seat.walkAt.x = x + 1.1 * Math.sin(ry);
    seat.walkAt.z = z + 1.1 * Math.cos(ry);
  };

  // A short leather loop from the grabbed rail to a wooden grip. Fit it to the
  // actual closed fist, so small Oogas never have to stretch a limb to reach.
  const beam = (node, x, y, z, u, v, w) => {
    node.position.x = (x + u) / 2; node.position.y = (y + v) / 2; node.position.z = (z + w) / 2;
    const dx = u - x, dy = v - y, dz = w - z;
    node.scale.z = Math.hypot(dx, dy, dz);
    node.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz));
    node.rotation.y = Math.atan2(dx, dz);
  };
  const hand = mat4.create();
  const pull = (seat, cave, grip) => {
    const { armL, forearmL, fingersL } = cave.parts, root = cave.root;
    const sx = Math.sin(grip), sz = Math.cos(grip);
    const side = Math.abs(sx) > Math.abs(sz);
    const ax = side ? Math.sign(sx) * 0.56 : sx * 0.5;
    const az = side ? sz * 0.42 : sz > 0 ? 0.39 : -0.59;
    const cs = Math.cos(seat.ry), sn = Math.sin(seat.ry);
    const x = seat.x + ax * cs + az * sn, y = seat.floor + (side ? 0.8 : sz > 0 ? 0.43 : 0.92);
    const z = seat.z + az * cs - ax * sn;
    const dx = x - root.position.x, dz = z - root.position.z, c = Math.cos(root.rotation.y), s = Math.sin(root.rotation.y);
    const shoulder = armL.position, reach = (Math.hypot(cave.elbow.y, cave.elbow.z) + cave.elbow.length) * cave.armScale;
    const tx = Math.max(0, dx * c - dz * s - shoulder.x) + 0.06;
    const ty = Math.min(-0.18, y - root.position.y - shoulder.y), tz = dx * s + dz * c - shoulder.z;
    const k = 0.9 * reach / Math.hypot(tx, ty, tz);
    BL.crew.reachArm(cave, armL, forearmL, cave.reachL, shoulder.x + k * tx, shoulder.y + k * ty, shoulder.z + k * tz, 1, -0.6, -0.3);
    if (fingersL.skins) fingersL.geometry = fingersL.skins.closed || fingersL.skins.fist;
    quat.fromEuler(fingersL.quaternion, 0, 0, 0);
    updateLocal(root); updateLocal(armL); updateLocal(forearmL); updateLocal(fingersL);
    mat4.multiply(hand, root.local, armL.local);
    mat4.multiply(hand, hand, forearmL.local);
    mat4.multiply(hand, hand, fingersL.local);
    const hx = hand[12], hy = hand[13], hz = hand[14];
    const u = 0.16 * hand[0], v = 0.16 * hand[1], w = 0.16 * hand[2];
    beam(seat.handle, hx - u, hy - v, hz - w, hx + u, hy + v, hz + w);
    beam(seat.left, hx - u, hy - v, hz - w, x, y, z);
    beam(seat.right, hx + u, hy + v, hz + w, x, y, z);
  };

  const create = (root, placed, solids, seats, flushPose) => {
    const solo = chairs.create(), net = BL.net;
    const wood = BL.models.box({ w: 0.055, h: 0.055, d: 1, color: "#cd8946" });
    const leather = BL.models.box({ w: 0.033, h: 0.033, d: 1, color: "#813e1c" });
    const part = geometry => {
      const n = createNode({ geometry, visible: false, sightHidden: true });
      addChild(root, n);
      return n;
    };
    const list = chairs.homes.map(({ x, z, ry, floor }, i) => {
      const node = createNode({ geometry: BL.headquartersModels.loungeChair(floor === -23.5 ? 1 : 0) });
      node.position.y = floor;
      addChild(root, node);
      placed.push(node);
      solids.add(node);
      const seat = { i, kind: "chair", node, y: floor + BL.headquartersModels.seatHeight, floor, sitter: null,
        seatFront: 0.41, frontClearance: 0.16, walkAt: {}, handle: part(wood), left: part(leather), right: part(leather), actor: null };
      place(seat, x, z, ry);
      seats.push(seat);
      return seat;
    });
    let mine = null, pending = null, actor = null, live = null;
    const drop = () => {
      const seat = mine || pending;
      if (!seat) return;
      if (live && live === net.outlook) { flushPose(); net.chairAction(seat.i, "drop"); }
      else chairs.release(solo[seat.i]);
      if (seat.actor) seat.actor.pullingChair = false;
      seat.actor = mine = pending = actor = null;
    };
    const request = (seat, player, mode, crew) => {
      if (pending || mine || seat.busy) return;
      const p = player.root.position;
      if (live) {
        flushPose();
        net.chairAction(seat.i, mode);
        pending = seat;
      } else {
        if (!chairs.take(solo[seat.i], 1, mode, p.x, p.y - player.baseY, p.z)) return;
        mine = seat;
        if (mode === "sit" && !crew.sitPlayer(seat)) { drop(); return; }
      }
      actor = player;
    };
    const grab = (player, repeat) => {
      if (mine || pending) {
        if (player?.camp.seat) return false;
        if (!repeat) drop();
        return true;
      }
      if (!player || player.camp.seat || player.hop > 0.03 || player.hopV > 0 || player.health.stunned ||
          player.camp.burning || player.camp.rolling || player.bedTravel.mode || player.grabbedBy) return false;
      const p = player.root.position;
      let nearest = null, distance = 1.5;
      for (const seat of list) {
        if (Math.abs(p.y - player.baseY - seat.floor) > 0.12) continue;
        const d = Math.hypot(p.x - seat.x, p.z - seat.z);
        if (d < distance) { nearest = seat; distance = d; }
      }
      if (!nearest) return false;
      if (!repeat && !nearest.sitter) request(nearest, player, "drag");
      return true;
    };
    const predicted = { x: 0, z: 0, ry: 0 };
    const update = (dt, player, crew, remotes) => {
      if (live !== net.outlook) {
        drop();
        live = net.outlook;
        if (player?.camp.seat?.kind === "chair") crew.standPlayer();
      }
      const states = live ? live.seats : solo, self = live ? net.state.selfId : 1;
      if (pending && live.refused === pending.i) pending = actor = null;
      if (actor && (actor !== player || player.health.stunned || player.grabbedBy || player.camp.burning)) drop();
      if (mine && (states[mine.i].owner !== self || (states[mine.i].mode === "sit") !== (player.camp.seat === mine))) drop();
      for (let i = 0; i < list.length; i++) {
        const seat = list[i], state = states[i];
        // The puller's hand moves between room samples. Predict only the displayed
        // pose, never the packet. Everyone takes the exact drop from the room.
        let target = state;
        if (state.mode === "drag" && mine === seat) {
          const p = player.root.position;
          if (chairs.tow(state, states, p.x, p.y - player.baseY, p.z, live ? predicted : state)) {
            if (live) target = predicted;
          } else if (!live) drop();
        }
        if (seat.x !== target.x || seat.z !== target.z || seat.ry !== target.ry) {
          if (live && state.mode === "drag" && state.owner !== self && seat.actor) {
            const k = 1 - Math.exp(-30 * dt), a = target.ry - seat.ry;
            place(seat, seat.x + (target.x - seat.x) * k, seat.z + (target.z - seat.z) * k,
              seat.ry + Math.atan2(Math.sin(a), Math.cos(a)) * k);
          } else place(seat, target.x, target.z, target.ry);
        }
        if (state.owner === self && pending === seat) {
          mine = seat; pending = null;
          if (state.mode === "sit" && !crew.sitPlayer(seat)) drop();
        }
        seat.busy = !!state.owner;
        let body = null;
        if (state.mode === "drag") {
          if (state.owner !== self) body = remotes.body(state.owner);
          else if (mine === seat) body = player;
        }
        if (seat.actor && seat.actor !== body) seat.actor.pullingChair = false;
        seat.actor = body;
        if (body) body.pullingChair = true;
        seat.grip = state.grip;
      }
    };
    const pose = () => {
      for (let i = 0; i < list.length; i++) {
        const seat = list[i], body = seat.actor;
        const held = !!body && body.modelled && body.root.visible;
        seat.handle.visible = seat.left.visible = seat.right.visible = held;
        if (held) pull(seat, body, seat.grip);
      }
    };
    return { grab, request, drop, update, pose, get dragging() { return mine && !mine.sitter; } };
  };
  BL.outlookLounge = { create };
})();
