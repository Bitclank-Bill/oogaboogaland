// Personal HQ decorations. The server supplies the permanent room key and
// approved settings. Geometry lives in the room's own frame, +z toward the
// window, +x toward the bunk. Nothing here owns a collider, light or bed.
(() => {
  "use strict";
  const BL = window.BL;
  const { createNode, addChild, removeChild } = BL.scene;
  const { box, merge, noShadow } = BL.models;
  const palettes = {
    cedar: ["#4a251c", "#ad5b37", "#b34934", "#fac478"],
    lagoon: ["#192c33", "#975633", "#137877", "#f3b463"],
    midnight: ["#191b39", "#604460", "#463d83", "#ef9b79"]
  };
  // A bounded canvas per surface, rebuilt only when a published layout changes.
  const panel = (w, h, px, py, paint) => {
    const canvas = document.createElement("canvas");
    canvas.width = px; canvas.height = py;
    paint(canvas.getContext("2d"), px, py);
    const x = w / 2, y = h / 2;
    return { verts: [-x, -y, 0, x, -y, 0, x, y, 0, -x, y, 0], lines: [], castShadow: false,
      faces: [{ i: [0, 1, 2, 3], color: [255, 255, 255], emissive: 0.36 }],
      imageSurface: { canvas, version: 1, rect: [-x, -y, w, h], background: null, tessellated: false, smooth: true } };
  };
  const dress = (room, row) => {
    const l = row.layout, [dark, wood, cloth, trim] = palettes[l.palette];
    const light = l.lighting === "ice" ? "#8fe7ff" : l.lighting === "amber" ? "#ffbe53" : dark;
    const glow = l.lighting === "off" ? 0 : 0.95, back = room.depth / 2 - 0.25, side = room.width / 2 - 0.25;
    const group = createNode({ position: { x: room.x, y: room.floor, z: room.z },
      rotation: { x: 0, y: Math.PI - room.angle, z: 0 }, visible: false });
    const parts = [];
    const slab = (x, y, z, w, h, d, color, emissive = 0.07) =>
      parts.push(box({ w, h, d, color, emissive, offset: { x, y, z } }));
    const picture = (geometry, x, y, z, yaw, pitch = 0) =>
      addChild(group, createNode({ geometry, position: { x, y, z }, rotation: { x: pitch, y: yaw, z: 0 }, sightHidden: true }));
    // Keep the swinging LifeHash board in place. Set the owner's plate
    // just inside the passage, facing the hall and clear of the visitor.
    const entry = (room.entrance.x - room.x) * Math.sin(room.angle) - (room.entrance.z - room.z) * Math.cos(room.angle);
    picture(panel(2.08, 0.38, 512, 96, (g, w, h) => {
      g.fillStyle = dark; g.fillRect(0, 0, w, h);
      g.strokeStyle = trim; g.lineWidth = 5; g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = "#fff4cc"; g.font = "bold 56px monospace"; g.textAlign = "center";
      g.fillText(row.owner, w / 2, 66, w - 36);
    }), 0, 3.06, entry + 0.75, Math.PI);
    // Two lanterns frame the view, above the headboard and the work surface.
    for (const s of [-1, 1]) {
      slab(s * 1.6, 2.91, back, 0.38, 0.75, 0.12, dark);
      slab(s * 1.6, 2.91, back - 0.13, 0.23, 0.49, 0.2, light, glow);
      for (const y of [2.62, 3.2]) slab(s * 1.6, y, back - 0.13, 0.34, 0.09, 0.31, trim);
    }
    slab(0, 3.28, back, 2.62, 0.77, 0.14, wood);
    picture(panel(2.54, 0.69, 768, 208, (g, w, h) => {
      g.fillStyle = dark; g.fillRect(0, 0, w, h);
      g.strokeStyle = trim; g.lineWidth = 5; g.strokeRect(9, 9, w - 18, h - 18);
      g.textAlign = "center"; g.fillStyle = trim; g.font = "bold 42px monospace";
      g.fillText(row.owner, w / 2, 78, w - 60);
      g.font = "bold 56px sans-serif"; g.fillStyle = "#fff4cc";
      g.fillText(l.welcome, w / 2, 155, w - 62);
    }), 0, 3.28, back - 0.075, Math.PI);
    // The right wall leaves a straight route to the window, the opposite
    // ladder and the standing spot between the two bunks.
    if (l.furniture !== "none") {
      const desk = l.furniture === "writing-desk", x = -side + 0.38, z = 1.5;
      slab(x, 0.85, z, 0.8, 0.12, 2.48, wood);
      slab(x + 0.4, 0.86, z, 0.018, 0.05, 2.48, trim);
      for (const end of [-1, 1]) {
        slab(x, 0.4, z + end * 1.08, 0.66, 0.8, 0.13, dark);
        if (desk && end < 0) continue;
        for (let j = 0; j < 3; j++) {
          const y = 0.21 + j * 0.23;
          slab(x, y, z + end * 0.73, 0.66, 0.215, 0.54, cloth);
          slab(x + 0.35, y, z + end * 0.73, 0.06, 0.04, 0.17, trim);
        }
      }
      if (desk) {
        slab(x - 0.16, 1.16, z, 0.07, 0.51, 0.09, dark);
        slab(x - 0.16, 1.43, z, 0.09, 0.61, 1.02, dark);
        slab(x - 0.11, 1.43, z, 0.02, 0.52, 0.93, "#10252e");
        for (let i = 0; i < 13; i++) {
          const h = 0.08 + 0.18 * (1 + Math.sin(i * 0.86)) * 0.5 + i * 0.009;
          slab(x - 0.09, 1.21 + h / 2, z + (i - 6) * 0.063, 0.02, h, 0.045, i % 3 ? "#49e3b0" : trim, 0.64);
        }
        slab(x + 0.19, 0.94, z, 0.23, 0.055, 0.69, dark);
        for (let k = 0; k < 3; k++) slab(x + 0.13 + 0.06 * k, 0.974, z, 0.036, 0.015, 0.59, "#b4b9b1");
      }
    }
    const shelf = -1.55;
    slab(-side, 1.74, shelf, 0.1, 1.82, 2.55, dark);
    for (const y of [0.86, 1.2, 2.61]) slab(-side + 0.18, y, shelf, 0.46, 0.085, 2.65, wood);
    slab(-side + 0.08, 2.53, shelf, 0.12, 0.05, 2.39, light, glow);
    for (let i = 0; i < 3; i++) {
      const x = -side + 0.22, z = shelf + (i - 1) * 0.8, piece = l.shelf[i];
      if (piece === "plant") {
        slab(x, 1.4, z, 0.28, 0.32, 0.31, "#c55e36");
        slab(x, 1.56, z, 0.32, 0.08, 0.36, trim);
        for (let j = -2; j <= 2; j++) slab(x, 1.72, z + j * 0.09, 0.21, 0.71 - Math.abs(j) * 0.21, 0.1, j % 2 ? "#3c9267" : "#72b55a");
      } else if (piece === "books") {
        for (let j = 0; j < 5; j++) {
          const h = 0.46 + (j % 3) * 0.085;
          slab(x, 1.24 + h / 2, z + (j - 2) * 0.116, 0.27, h, 0.11, [cloth, wood, "#a03537", trim, cloth][j]);
          slab(x + 0.14, 1.35, z + (j - 2) * 0.116, 0.015, 0.035, 0.09, "#ffda95");
        }
      } else if (piece === "apple") {
        slab(x, 1.28, z, 0.31, 0.08, 0.47, trim);
        slab(x, 1.49, z, 0.29, 0.34, 0.31, "#d83232");
        slab(x, 1.51, z, 0.27, 0.22, 0.4, "#d83232");
        slab(x, 1.71, z, 0.05, 0.12, 0.04, wood);
        slab(x, 1.75, z + 0.1, 0.09, 0.08, 0.18, "#7fc352");
      }
    }
    if (l.art !== "none") {
      slab(-side, 2.59, 1.5, 0.12, 1.44, 2.36, wood);
      picture(panel(2.21, 1.31, 384, 224, (g, w, h) => {
        g.fillStyle = cloth; g.fillRect(0, 0, w, h);
        g.fillStyle = "#ffda85"; g.beginPath(); g.arc(273, 74, 42, 0, 2 * Math.PI); g.fill();
        for (let j = 0; j < 3; j++) {
          g.fillStyle = [trim, wood, dark][j];
          for (let x = 0; x < w; x += 8) g.fillRect(x, 96 + j * 44 + Math.round(5 * Math.sin(x / 54 + j * 3)) * 8, 8, h);
        }
        if (l.art === "orchard") {
          g.fillStyle = dark; g.fillRect(94, 73, 17, 118);
          g.fillRect(26, 56, 154, 54); g.fillRect(52, 32, 100, 99);
          g.fillStyle = "#ff6241";
          for (const [x, y] of [[39, 78], [79, 45], [129, 96], [151, 66], [73, 102]]) g.fillRect(x, y, 16, 16);
        }
      }), -side + 0.064, 2.59, 1.5, Math.PI / 2);
    }
    if (l.rug !== "none") {
      picture(panel(2.96, 3.36, 300, 340, (g, w, h) => {
        g.fillStyle = dark; g.fillRect(0, 0, w, h);
        g.fillStyle = cloth; g.fillRect(15, 15, w - 30, h - 30);
        g.lineWidth = 5; g.strokeStyle = trim; g.strokeRect(9, 9, w - 18, h - 18);
        g.translate(w / 2, h / 2);
        if (l.rug === "diamond") {
          g.rotate(Math.PI / 4);
          for (let d = 24; d < 175; d += 35) g.strokeRect(-d / 2, -d / 2, d, d);
        } else for (let y = -120; y <= 120; y += 30) g.fillRect(-115, y, 230, 7);
      }), 0, 0.016, -1.38, 0, -Math.PI / 2);
    }
    picture(noShadow(merge(...parts)), 0, 0, 0, 0);
    return group;
  };

  // Poll only from an active hub below the island. An unchanged response
  // keeps the same meshes. A failed read never tears down a furnished room.
  const create = (root, hq, viewed) => {
    const eligible = new Map(), sites = new Map(), visible = [];
    for (const door of hq.hangingSigns) eligible.set(door.room.roomKey, door.room);
    let active = true, pending = false, next = 0;
    const refresh = async () => {
      if (pending || !active) return;
      pending = true;
      try {
        const reply = await fetch("/api/characters/published?rooms=1", { cache: "no-store", signal: AbortSignal.timeout(10000) });
        if (!reply.ok) return;
        const { rooms } = await reply.json();
        if (!active || !Array.isArray(rooms) || rooms.length > eligible.size) return;
        const fresh = new Map();
        for (const row of rooms) {
          const room = eligible.get(row.key);
          if (!room || row.layout?.format !== 1) continue;
          const signature = JSON.stringify(row), previous = sites.get(room);
          const site = previous?.signature === signature ? previous : { signature, room, owner: row.owner, group: dress(room, row) };
          fresh.set(room, site);
        }
        for (const [room, old] of sites) if (fresh.get(room) !== old) removeChild(root, old.group);
        sites.clear(); visible.length = 0;
        for (const [room, site] of fresh) {
          if (!site.group.parent) addChild(root, site.group);
          sites.set(room, site); visible.push(site);
        }
      } catch { /* The next poll retries. */ }
      finally { pending = false; }
    };
    const step = (now, feet) => {
      if (feet < -4 && now >= next && !document.hidden && BL.net.state.characterRepos) {
        next = now + 20;
        refresh();
      }
      for (let i = 0; i < visible.length; i++) visible[i].group.visible = viewed(visible[i].room);
    };
    const cut = hide => {
      for (let i = 0; i < visible.length; i++) {
        const group = visible[i].group;
        if (group.visible) for (let j = 0; j < group.children.length; j++) hide(group.children[j]);
      }
    };
    const dispose = () => {
      active = false;
      for (const site of sites.values()) removeChild(root, site.group);
      sites.clear(); visible.length = 0;
    };
    return { step, cut, dispose, refresh, sites };
  };
  BL.mainRoom = { create };
})();
