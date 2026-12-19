// Move the solid, seat and stand-up point together. The room decides claims and
// simulates the tow from the player's normal poses. Solo uses the same solver.
(() => {
  "use strict";
  const BL = window.BL, { createNode, addChild, updateLocal } = BL.scene;
  const { quat } = BL.math, chairs = BL.outlookChairs;
  const place = (seat, x, z, ry) => {
    seat.node.position.x = seat.x = x;
    seat.node.position.z = seat.z = z;
    seat.node.rotation.y = seat.ry = ry;
    seat.walkAt.x = x + 1.1 * Math.sin(ry);
    seat.walkAt.z = z + 1.1 * Math.cos(ry);
  };

  // The grip bearing stays in chair space throughout a turn. Lift the near
  // feet, leaving the opposite pair on the floor. Taller shoulders lift more.
  const frame = quat.create(), turn = quat.create(), wrist = quat.create();
  const target = new Float64Array(3);
  const pull = (seat, cave) => {
    const { armL, forearmL, fingersL } = cave.parts, root = cave.root;
    const { node, grip } = seat, shoulder = armL.position;
    const sx = Math.sin(grip), sz = Math.cos(grip), side = Math.abs(sx) > Math.abs(sz);
    const rail = Math.sign(Math.abs(sx) < 0.25 ? sz : sx);
    const ax = rail * 0.56;
    const az = side ? BL.math.clamp(0.56 * sz / Math.abs(sx) - rail * 0.26, -0.31, 0.34) : sz > 0 ? 0.44 : -0.72;
    const tilt = seat.lift * BL.math.clamp(0.05 + (cave.baseY + shoulder.y - 0.73) * 0.36, 0.04, 0.27);
    const r = node.rotation;
    r.x = side ? 0 : -Math.sign(sz) * tilt;
    r.z = side ? rail * tilt : 0;
    node.position.y = seat.floor + (side ? 0.625 : sz > 0 ? 0.46 : 0.39) * Math.sin(tilt);
    quat.fromEuler(turn, r.x, seat.ry, r.z);
    quat.rotateVec(target, turn, ax, 0.855 + 0.35 * cave.fist.palm, az);

    // Measure from the posed shoulder, including the walk's lean. Slide the
    // raised chair just far enough to keep the elbow bent within its reach.
    updateLocal(armL);
    const m = armL.local, c = Math.cos(root.rotation.y), s = Math.sin(root.rotation.y);
    const dx = seat.x - root.position.x + target[0] - c * m[12] - s * m[14];
    const dy = node.position.y - root.position.y + target[1] - m[13];
    const dz = seat.z - root.position.z + target[2] + s * m[12] - c * m[14];
    const reach = (Math.hypot(cave.elbow.y, cave.elbow.z) + cave.elbow.length) * cave.armScale * 0.96;
    const k = Math.min(1, Math.sqrt(Math.max(0, reach * reach - dy * dy)) / Math.max(0.001, Math.hypot(dx, dz)));
    node.position.x = seat.x + (k - 1) * dx;
    node.position.z = seat.z + (k - 1) * dz;

    // Undo the body pose for the arm solver, then undo the solved forearm
    // rotation for the hand. Local +Z is the palm and faces down into the oak.
    quat.fromEuler(frame, armL.poseTip, root.rotation.y, armL.poseLean);
    quat.fromEuler(wrist, 0, armL.poseYaw, 0);
    quat.multiply(frame, frame, wrist);
    quat.fromEuler(wrist, Math.PI / 2, grip, 0);
    quat.multiply(wrist, turn, wrist);
    frame[0] *= -1; frame[1] *= -1; frame[2] *= -1;
    quat.rotateVec(target, frame, dx * k, dy, dz * k);
    BL.crew.reachArm(cave, armL, forearmL, cave.reachL,
      shoulder.x + target[0], shoulder.y + target[1], shoulder.z + target[2], 1, 0.6, -0.3);
    quat.multiply(wrist, frame, wrist);
    quat.fromEuler(turn, forearmL.rotation.x, 0, 0);
    quat.multiply(turn, armL.quaternion, turn);
    turn[0] *= -1; turn[1] *= -1; turn[2] *= -1;
    quat.multiply(fingersL.quaternion, turn, wrist);
    if (fingersL.skins) fingersL.geometry = fingersL.skins.closed || fingersL.skins.fist;
  };

  const create = (root, placed, solids, seats, flushPose) => {
    const solo = chairs.create(), net = BL.net;
    const list = chairs.homes.map(({ x, z, ry, floor }, i) => {
      const node = createNode({ geometry: BL.headquartersModels.loungeChair(floor === -23.5 ? 1 : 0) });
      node.position.y = floor;
      addChild(root, node);
      placed.push(node);
      solids.add(node);
      const seat = { i, kind: "chair", node, y: floor + BL.headquartersModels.seatHeight, floor, sitter: null,
        seatFront: 0.41, frontClearance: 0.16, walkAt: {}, lift: 0, actor: null };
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
    const pose = dt => {
      for (let i = 0; i < list.length; i++) {
        const seat = list[i], body = seat.actor;
        const held = !!body && body.modelled && body.root.visible;
        if (held) {
          seat.lift = Math.min(1, seat.lift + dt * 7);
          pull(seat, body);
        } else if (seat.lift) {
          const k = Math.min(1, dt * 12 / seat.lift), n = seat.node;
          seat.lift = Math.max(0, seat.lift - dt * 12);
          n.rotation.x *= 1 - k; n.rotation.z *= 1 - k;
          n.position.x += (seat.x - n.position.x) * k;
          n.position.y += (seat.floor - n.position.y) * k;
          n.position.z += (seat.z - n.position.z) * k;
        }
      }
    };
    return { grab, request, drop, update, pose, get dragging() { return mine && !mine.sitter; } };
  };
  BL.outlookLounge = { create };
})();
