// The owner sees only a private copy of their own room. Reuse the game's
// decor and bed builders. Never load the target owner's scene for a move.
(() => {
  "use strict";
  const BL = window.BL;
  const { createNode, createCamera, addChild } = BL.scene;
  const { home, position, same, obstruction } = BL.roomPlacement;
  const HISTORY = 21;
  // Keep selection out of the room's resource count and the shared scene.
  const bounds = { rug: { w: 1.48, d: 1.68, y: 0.016 }, worktop: { w: 0.4, d: 1.24, y: 0.91 } };
  const shell = (room, row, pieces, camera, size, opts) => {
    const local = { ...room, x: 0, floor: 0, z: 0, ceiling: room.height, angle: Math.PI };
    const design = row.layout?.architecture;
    const fittings = design && BL.bedroomArchitecture && BL.bedroomDesign.valid(design);
    const root = row.layout?.palette ? BL.mainRoom.dress(local, { ...row, portable: true, privatePreview: true }, pieces, camera, size) : createNode();
    root.visible = true;
    const parts = [], plank = (x, y, z, w, h, d, color, emissive = 0) =>
      parts.push(BL.models.box({ w, h, d, color, emissive, offset: { x, y, z } }));
    const wood = "#633c2b", beam = "#382726", trim = "#df9954";
    for (let i = 0; i < 18; i++)
      plank(0, -0.1, i * 0.5 - 4.25, 7.5, 0.2, 0.49, ["#936246", "#89593f", "#976647"][i % 3]);
    for (const side of [-1, 1]) {
      plank(side * 2.41, 1.95, 4.5, 2.98, 3.9, 0.25, wood);
      plank(side * 3.76, 0.2, 0, 0.18, 0.4, 9, beam);
      plank(side * 3.76, 0.43, 0, 0.18, 0.06, 9, trim);
      plank(side * 2.55, 0.15, -4.5, 2.5, 0.3, 0.18, beam);
      plank(side * 0.93, 1.8, 4.35, 0.12, 1.7, 0.15, beam);
    }
    plank(0, 0.5, 4.5, 2, 1, 0.25, wood);
    plank(0, 3.25, 4.5, 2, 1.3, 0.25, wood);
    if (fittings) {
      // Only the owner's design enters this detached scene. Its controls
      // cannot send commands, register colliders or join a live room.
      const aperture = { x: 0, y: 1.8, z: 4.45, angle: Math.PI, width: 1.86, height: 1.6, flare: { edge: 4.5 } };
      const site = pieces.architecture = BL.bedroomArchitecture.create(root, local, aperture, design);
      // Cut away the near wall to keep the approach and furniture visible.
      if (site.partition) site.partition.group.visible = false;
      if (site.circuit) {
        opts.lights = new Float32Array(BL.bedroomDesign.MAX_LIGHTS * 8);
        opts.lightCount = 0;
        site.circuit.light(opts);
      }
    } else {
      plank(0, 1.8, 4.52, 1.86, 1.6, 0.08, "#8ad6eb", 0.45);
      plank(0, 1.8, 4.4, 0.07, 1.6, 0.12, beam);
    }
    plank(0, 1, 4.29, 2.2, 0.12, 0.38, trim);
    plank(0, 3.95, 4.5, 7.8, 0.14, 0.32, beam);
    plank(0, -0.1, -4.9, room.corridorWidth, 0.2, 0.8, wood);
    const { MATTRESS: bed, mattress } = BL.headquartersModels;
    addChild(root, createNode({ geometry: BL.models.merge(...parts) }),
      createNode({ geometry: mattress(room), rotation: { x: 0, y: Math.PI, z: 0 },
        position: { x: (room.width - bed.width) / 2 - bed.wallInset, y: 0, z: (room.depth - bed.depth) / 2 - bed.wallInset } }));
    return root;
  };

  // One private scene for the whole session. Slot changes replace its
  // contents. No drag, reset, history step or selection touches the island.
  const open = ({ room, row, label, rendererKind, state, owner, write, occupied, closed }) => {
    const dialog = document.createElement("dialog");
    dialog.className = "room-editor";
    dialog.setAttribute("aria-label", "Bedroom editor");
    dialog.innerHTML = '<header><div><small></small><h2></h2></div><button class="room-manage-button">Manage</button><button aria-label="Close editor">×</button></header>' +
      '<article><figure><div class="room-view"><canvas aria-label="Your bedroom, viewed from the hall"></canvas>' +
      '<div class="room-corners" hidden aria-hidden="true"><i></i><i></i><i></i><i></i></div></div><figcaption></figcaption></figure>' +
      '<section><label>Layout<select aria-label="Layout"></select></label>' +
      '<div class="room-items"><label>Furniture<select aria-label="Furniture"></select></label>' +
      '<p>Tap to select. Drag a corner to turn.</p><div class="room-axes"></div>' +
      '<label class="room-snap"><input type="checkbox"> Snap to 25 cm grid</label>' +
      '<nav><button>Undo</button><button>Redo</button><button>Reset item</button></nav></div>' +
      '<div class="room-manage"><label>Layout name<input type="text" maxlength="32"></label>' +
      '<nav><button>Rename</button><button>Duplicate</button></nav>' +
      '<button>Restore repository layout</button><button>Delete layout</button></div>' +
      '<output role="status"></output><nav><button>Cancel</button><button class="room-apply">Confirm</button></nav></section></article>';
    const [manage, close, undo, redo, reset, rename, duplicate, restore, remove, cancel, confirm] = dialog.querySelectorAll("button");
    const [layouts, furniture] = dialog.querySelectorAll("select"), [snap, name] = dialog.querySelectorAll("input");
    const panel = dialog.querySelector("section"), items = panel.querySelector(".room-items"), details = panel.querySelector(".room-manage");
    const note = panel.querySelector("output"), canvas = dialog.querySelector("canvas"), caption = dialog.querySelector("figcaption");
    const handles = dialog.querySelector(".room-corners");
    dialog.querySelector("small").textContent = label;
    dialog.querySelector("h2").textContent = state ? "Arrange room" : "Your room here";
    manage.hidden = panel.hidden = !state;
    const fields = {};
    for (const [key, title, max] of [["x", "Across (m)", 3.75], ["z", "Depth (m)", 4.5], ["yaw", "Turn (°)", 360]]) {
      const label = document.createElement("label"), input = document.createElement("input");
      input.type = "number"; input.min = -max; input.max = max; input.step = "any";
      input.inputMode = "decimal"; label.append(title, input); items.querySelector(".room-axes").append(label); fields[key] = input;
    }
    for (const type of ["pointerdown", "mousedown", "touchstart", "keydown", "wheel"])
      dialog.addEventListener(type, e => e.stopPropagation());
    document.body.append(dialog);
    dialog.showModal();
    const camera = createCamera({ orthoMix: 1, orthoHeight: 11 });
    const angle = 0.33, c = Math.cos(angle), s = Math.sin(angle);
    camera.target.y = 1.4;
    Object.assign(camera.position, { x: 12 * s, y: 17.4, z: -12 * c });
    const opts = { clear: [0.072, 0.09, 0.103], ambientFloor: 0.52, shadowExtent: 7,
      light: { x: 0.4, y: 0.8, z: -0.447 }, shadowStrength: 0.48, bloomStrength: 0.22 };
    const past = [], future = [];
    let renderer, root, pieces = {}, frame = 0, disposed = false, busy = false, drag;
    let index, id, draft, reviewing, managing = false, action = "", history = null;
    // The fixed orthographic view looks down a 12:16 slope. Project the
    // corners at the actual surface height, then undo the foreshortening
    // when reading the angle. The same centre stays fixed through a turn.
    let cx, cy;
    const corners = Array.from(handles.children, node => ({ node, x: 0, y: 0 }));
    const project = () => {
      handles.hidden = items.hidden || !!history || !Number.isFinite(draft.x + draft.z + draft.yaw);
      if (handles.hidden) return;
      const { w, d, y } = bounds[id], scale = canvas.clientHeight / camera.orthoHeight;
      const a = draft.yaw * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
      cx = canvas.clientWidth / 2 - scale * (c * draft.x + s * draft.z);
      cy = canvas.clientHeight / 2 - scale * (0.8 * (c * draft.z - s * draft.x) + 0.6 * (y - camera.target.y));
      handles.classList.toggle("blocked", note.classList.contains("blocked"));
      for (let i = 0; i < 4; i++) {
        const u = i & 1 ? w : -w, v = i & 2 ? d : -d, corner = corners[i];
        const x = u * cos + v * sin, z = v * cos - u * sin;
        corner.x = cx - scale * (c * x + s * z);
        corner.y = cy - scale * 0.8 * (c * z - s * x);
        corner.node.style.transform = "translate(" + corner.x + "px," + corner.y + "px)";
      }
    };
    const release = () => {
      pieces.interiors?.dispose();
      pieces.architecture?.dispose();
      pieces = {};
      opts.lightCount = 0;
      root = null;
    };
    const dispose = () => {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      release();
      renderer?.dispose();
      dialog.close(); dialog.remove(); closed?.();
    };
    const draw = () => {
      frame = 0;
      if (!renderer || disposed) return;
      if (!root) {
        root = shell(room, row, pieces, camera, renderer.size, opts);
        let count = 0;
        BL.scene.traverseVisible(root, node => { if (node.geometry) count++; });
        const lights = opts.lightCount || 0;
        caption.textContent = "Private preview · " + count + " meshes · " + lights + (lights === 1 ? " light" : " lights");
      }
      if (state) {
        if (id && Number.isFinite(draft.x + draft.z + draft.yaw)) position(pieces, id, draft);
        project();
      }
      if (!renderer.render(root, camera, opts)) {
        if (renderer.failure) dispose();
        else redraw();
      }
    };
    const redraw = () => { if (!frame && !disposed) frame = requestAnimationFrame(draw); };
    const observer = new ResizeObserver(() => {
      if (!canvas.clientWidth) return;
      try { renderer ||= (rendererKind === "canvas2d" ? BL.canvasRenderer : BL.glRenderer).createRenderer(canvas, { quality: "medium" }); }
      catch { dispose(); return; }
      renderer.resize();
      camera.orthoHeight = Math.max(12.8, 10.8 * canvas.clientHeight / canvas.clientWidth);
      redraw();
    });
    observer.observe(canvas);
    dialog.oncancel = e => { e.preventDefault(); if (!busy) dispose(); };
    close.onclick = dispose;
    if (!state) return dispose;

    const saved = key => row.placements[key] || home[key];
    // Use the same mesh picker as the island, scoped to this private scene.
    // A desk above a rug wins the ray at the visible surface, even after a turn.
    const ray = {};
    const pick = (x, y) => {
      if (!pieces.picker) {
        const targets = [];
        for (const key in home) if (pieces[key]) targets.push({ node: pieces[key], owner: { key } });
        for (const node of pieces.interiors?.worktopNodes || []) targets.push({ node, owner: { key: "worktop" } });
        pieces.picker = BL.weaponTargets.create(targets);
        pieces.hit = {};
      }
      renderer.ray(x, y, camera, ray);
      return pieces.picker.ray(pieces.hit, ray.ox, ray.oy, ray.oz, ray.dx, ray.dy, ray.dz, camera.far) ? pieces.hit.owner.key : "";
    };
    const active = () => !state.retained && index === state.active;
    const refresh = (message = "", typing = false) => {
      const locked = busy || !!drag, editing = (active() || reviewing) && !managing && !!id;
      const dirty = editing && !same(draft, saved(id));
      const reason = editing && (obstruction(id, draft, row.layout) || (occupied(id) ? "This item is occupied" : ""));
      items.hidden = !editing;
      details.hidden = !managing || !!state.retained;
      canvas.classList.toggle("editable", editing && !history && !busy);
      close.disabled = busy;
      manage.hidden = !!state.retained || reviewing || !id && active() && !action;
      manage.textContent = managing ? "Done" : "Manage";
      manage.disabled = locked || dirty || !!action;
      layouts.disabled = locked || dirty || !!action;
      furniture.disabled = locked || dirty || reviewing;
      for (const key in fields) {
        fields[key].disabled = locked || !!history;
        if (!typing && id) fields[key].value = draft[key];
      }
      undo.disabled = locked || dirty || reviewing || !past.length;
      redo.disabled = locked || dirty || reviewing || !future.length;
      reset.disabled = locked || !!history || !id || same(draft, home[id]);
      snap.disabled = locked || !!history;
      for (const button of [name, rename, duplicate, remove, restore]) button.disabled = busy || !!action;
      duplicate.disabled ||= state.slots.length >= 3;
      rename.disabled ||= name.value.trim() === state.slots[index].name;
      remove.hidden = active();
      restore.hidden = !active();
      confirm.parentNode.hidden = !action && !editing && active();
      confirm.textContent = action || editing ? "Confirm" : "Use layout";
      cancel.disabled = locked || !dirty && !action && active();
      confirm.disabled = locked || !!reason || editing && !dirty || !action && !editing && active();
      note.textContent = busy ? "Saving…" : reason || message || (reviewing ? "Adjust the item to accept the update." :
        dirty ? "Preview only" : !active() ? "Preview only · Your room is unchanged." : managing ? state.slots.length + " of 3 layouts" : "Position clear");
      note.classList.toggle("blocked", !!reason);
      redraw();
    };
    const show = (next, message = "", keepManaging = false) => {
      release();
      index = next;
      const slot = state.slots[index];
      reviewing = !!state.conflict && index === (state.conflict.index ?? 0) && !state.retained;
      const design = reviewing ? state.conflict : slot;
      row = { owner, layout: design.base, placements: design.placements };
      layouts.replaceChildren();
      for (const [i, entry] of state.slots.entries())
        layouts.add(new Option(entry.name + (!state.retained && i === state.active ? " · Active" : ""), i));
      layouts.selectedIndex = index;
      name.value = slot.name;
      furniture.replaceChildren();
      for (const key in home) if (BL.roomPlacement.present(row.layout, key))
        furniture.add(new Option(key === "rug" ? "Rug" : row.layout.furniture === "console" ? "Console" : "Writing desk", key));
      id = reviewing ? design.item : furniture.value;
      furniture.value = id;
      draft = id && saved(id);
      managing = !reviewing && (keepManaging || active() && !id);
      action = ""; history = null;
      refresh(message);
    };
    const ask = (operation, question) => {
      action = operation;
      refresh(question);
      confirm.focus();
    };
    const submit = async operation => {
      if (busy || drag) return;
      const place = operation === "place" || operation === "resolve";
      if (place && (occupied(id) || obstruction(id, draft, row.layout))) { refresh(); return; }
      busy = true; refresh();
      const step = place && { id, before: saved(id), after: draft };
      try {
        state = await write({ operation, index, ...(place ? { item: id, position: draft } : { name: name.value.trim() }),
          version: state.version, room: state.room, action: "layout" });
      } catch {
        if (!disposed) {
          busy = false;
          if (action === "restore") show(index, "Couldn’t restore. Reopen to refresh.");
          else { action = ""; refresh("Couldn’t save. Check the room and try again."); }
        }
        return;
      }
      if (disposed) return;
      busy = false;
      if (operation === "place") {
        const to = history === past ? future : past;
        if (!history) future.length = 0;
        if (to.length === HISTORY) to.shift();
        to.push(history ? history.pop() : step);
        history = null;
        row.placements = state.slots[index].placements;
        draft = saved(id);
        refresh("Saved · " + past.length + " of " + HISTORY + " undo steps");
      } else {
        if (["restore", "resolve", "select"].includes(operation)) past.length = future.length = 0;
        show(operation === "duplicate" ? state.slots.length - 1 : operation === "rename" ? index : state.active,
          "Saved", managing && operation !== "select");
      }
    };
    const previewStep = from => {
      history = from;
      const historyStep = from.at(-1);
      id = furniture.value = historyStep.id;
      draft = from === past ? historyStep.before : historyStep.after;
      refresh(from === past ? "Undo this change?" : "Redo this change?");
    };
    layouts.onchange = () => show(layouts.selectedIndex, "", managing);
    manage.onclick = () => { action = ""; managing = !managing; name.value = state.slots[index].name; refresh(); };
    name.oninput = () => { action = ""; refresh(); };
    rename.onclick = () => submit("rename");
    duplicate.onclick = () => submit("duplicate");
    remove.onclick = () => ask("delete", "Delete " + state.slots[index].name + "?");
    restore.onclick = () => {
      const slot = state.slots[index];
      row = { owner, layout: slot.repository ? slot.pending?.base || slot.base : state.source, placements: {} };
      release();
      id = "";
      ask("restore", "Replace this layout with the repository design?");
    };
    undo.onclick = () => previewStep(past);
    redo.onclick = () => previewStep(future);
    reset.onclick = () => { draft = home[id]; refresh(); };
    cancel.onclick = () => {
      if (action === "restore") show(index);
      else if (action) { action = ""; refresh(); }
      else if (!active() && !reviewing) show(state.active);
      else { history = null; draft = saved(id); refresh(); }
    };
    confirm.onclick = () => {
      if (action) submit(action);
      else if (reviewing) submit("resolve");
      else if (!active()) ask("select", "Switch to " + state.slots[index].name + "?");
      else submit("place");
    };
    const select = key => { id = furniture.value = key; draft = saved(id); refresh(); };
    furniture.onchange = () => select(furniture.value);
    const round = n => snap.checked ? Math.round(n * 4) / 4 : Math.round(n * 100) / 100;
    const edit = () => {
      draft = { x: round(fields.x.valueAsNumber), z: round(fields.z.valueAsNumber), yaw: fields.yaw.valueAsNumber };
      refresh("", true);
    };
    for (const key in fields) {
      fields[key].oninput = edit;
      fields[key].onchange = () => refresh();
    }
    snap.onchange = () => { edit(); refresh(); };
    canvas.onpointerdown = e => {
      if (drag && drag.pointer !== e.pointerId) {
        draft = drag.before; drag = null; refresh();
        return;
      }
      if (!root || items.hidden || busy || history || !e.isPrimary || e.button || drag ||
          !Number.isFinite(draft.x + draft.z + draft.yaw)) return;
      const rect = canvas.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
      // Keep the middle draggable even when all four touch targets overlap
      // on a narrow desk in a short viewport.
      const radius = Math.min(e.pointerType === "mouse" ? 12 : 21, Math.hypot(x - cx, y - cy));
      const turn = !handles.hidden && corners.some(p => Math.hypot(x - p.x, y - p.y) <= radius);
      const key = turn ? id : pick(x, y);
      if (key && key !== id) {
        if (reviewing) return;
        if (!same(draft, saved(id))) { refresh("Confirm or cancel this change first."); return; }
        select(key);
      }
      if (occupied(id)) return;
      canvas.setPointerCapture(e.pointerId);
      drag = { pointer: e.pointerId, x: e.clientX, y: e.clientY, before: draft, turn,
        threshold: e.pointerType === "mouse" ? 2 : 5,
        ox: rect.left + cx, oy: rect.top + cy, start: Math.atan2((cy - y) / 0.8, x - cx) };
      refresh();
    };
    canvas.onpointermove = e => {
      if (drag?.pointer !== e.pointerId) return;
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < drag.threshold) return;
      drag.threshold = 0;
      if (drag.turn) {
        const x = e.clientX - drag.ox, y = (drag.oy - e.clientY) / 0.8;
        if (x * x + y * y < 16) return;
        const delta = Math.atan2(y, x) - drag.start;
        let yaw = Math.round(drag.before.yaw + Math.atan2(Math.sin(delta), Math.cos(delta)) * 180 / Math.PI);
        if (yaw > 360) yaw -= 360;
        if (yaw < -360) yaw += 360;
        draft = { x: drag.before.x, z: drag.before.z, yaw };
        refresh();
        return;
      }
      const scale = camera.orthoHeight / canvas.clientHeight;
      const right = (e.clientX - drag.x) * scale, up = (drag.y - e.clientY) * scale / 0.8;
      draft = { x: round(drag.before.x - c * right - s * up),
        z: round(drag.before.z - s * right + c * up), yaw: draft.yaw };
      refresh();
    };
    canvas.onpointerup = canvas.onlostpointercapture = canvas.onpointercancel = e => {
      if (drag?.pointer !== e.pointerId) return;
      if (e.type !== "pointerup") draft = drag.before;
      drag = null; refresh();
    };
    show(state.conflict?.index ?? state.active);
    return dispose;
  };
  BL.roomEditor = { open };
})();
