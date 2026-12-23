// The nearest installed circuit has one subscription on the island socket.
// Switches only move on an authoritative reply. A reconnect never retries a tap.
(() => {
  "use strict";
  const BL = window.BL;
  let send = null, current = null, serial = 0, wait = 0, ready = false;
  let master = false, operate = false, version = 0;
  const clear = () => {
    current = null;
    ready = false;
    wait = 0;
  };
  const connect = socket => { clear(); send = socket; };
  const create = row => {
    const can = index => current === row && ready && (index ? operate : master);
    return {
      row, bits: 0, can,
      set(index, on) {
        if (!can(index)) return;
        ready = false;
        wait = 2;
        send(JSON.stringify({ t: "lighting", watch: serial, index, on, version }));
      },
      dispose() { if (current === row) clear(); }
    };
  };
  const step = (hq, p, dt) => {
    if (!send) return;
    const site = p && BL.bedroomArchitecture.nearest(hq, p.x, p.y, p.z);
    const room = site?.room;
    if (!site?.power || Math.abs(p.y - room.floor - 2) > 3 ||
      (p.x - room.x) ** 2 + (p.z - room.z) ** 2 > 12 ** 2) {
      if (current) clear();
      return;
    }
    if (current === site.power.row && (wait -= dt) > 0) return;
    current = site.power.row;
    ready = false;
    wait = 2;
    send(JSON.stringify({ t: "lighting", watch: ++serial, key: current.key, revision: current.revision }));
  };
  const receive = msg => {
    if (!current || msg.watch !== serial) return;
    if (msg.reset) { clear(); return; }
    if (msg.denied) { ready = false; wait = 1; return; }
    if (msg.index === undefined) {
      master = msg.master;
      operate = msg.operate;
    } else if (msg.version <= version) return;
    version = msg.version;
    current.architecture.circuit.apply(msg.bits, msg.index);
    ready = true;
    wait = 15;
  };
  BL.bedroomPower = { create, connect, receive, step };
})();
