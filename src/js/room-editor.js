// The owner sees only a private copy of their own room. Reuse the game's
// decor and bed builders. Never load the target owner's scene for a move.
(() => {
  "use strict";
  const BL = window.BL;
  const { createNode, createCamera, addChild } = BL.scene;
  const { home, place, same, obstruction } = BL.roomPlacement;
  const HISTORY = 21;
  const position = (pieces, id, p) => {
    const node = pieces?.[id];
    if (!node) return;
    if (id === "worktop" && pieces.interiors?.placeWorktop?.(p) === false) return;
    place(node, p);
  };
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
      const solids = { add() {}, remove() {} };
      const aperture = { x: 0, y: 1.8, z: 4.45, angle: Math.PI, width: 1.86, height: 1.6, flare: { edge: 4.5 } };
      const bits = BL.bedroomDesign.mask(design.lights?.length || 0);
      const site = pieces.architecture = BL.bedroomArchitecture.create(root, local, aperture, design, { solids, bits, can: () => false });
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

  // save resolves only after the authority accepts the change. An interrupted
  // drag, failed write or cancelled preview never enters session history.
  const open = ({ room, row, label, save, occupied, closed, manage, resolve, rendererKind, world }) => {
    const pieces = {}, ids = Object.keys(home).filter(key => BL.roomPlacement.present(row.layout, key));
    let root, usage;
    const unavailable = key => occupied?.(key) || world?.()?.interiors?.occupied?.(key);
    const positions = {}, undo = [], redo = [];
    for (const key of ids) positions[key] = row.placements?.[key] || home[key];
    let id = resolve || ids[0], draft = positions[id], drag = null, busy = false, disposed = false, frame = 0;
    const dialog = document.createElement("dialog");
    dialog.className = "room-editor";
    dialog.setAttribute("aria-label", "Bedroom editor");
    dialog.innerHTML = '<header><div><small></small><h2></h2></div><button aria-label="Close editor">×</button></header>' +
      '<article><canvas aria-label="Your bedroom, viewed from the hall"></canvas><section>' +
      '<nav><button>Move</button><button>Precision</button></nav>' +
      '<select aria-label="Furniture"></select><p></p>' +
      '<nav><button>Undo</button><button>Redo</button><button>Reset item</button></nav>' +
      '<div class="room-axes"></div><label><input type="checkbox"> Snap to 25 cm grid</label>' +
      '<output role="status"></output><nav><button>Cancel</button><button>Confirm</button></nav>' +
      '</section></article>';
    const [close, move, precision, back, forward, reset, cancel, confirm] = dialog.querySelectorAll("button");
    const canvas = dialog.querySelector("canvas"), panel = dialog.querySelector("section");
    const select = panel.querySelector("select"), snap = panel.querySelector("input"), note = panel.querySelector("output");
    const hint = panel.querySelector("p"), axes = panel.querySelector(".room-axes");
    dialog.querySelector("small").textContent = label;
    dialog.querySelector("h2").textContent = save ? "Arrange room" : "Your room here";
    panel.hidden = !save || !id;
    if (manage) {
      const button = document.createElement("button");
      button.className = "room-designs";
      button.textContent = "Layouts";
      button.onclick = manage;
      close.before(button);
    }
    if (panel.hidden) dialog.classList.add("view-only");
    for (const key of ids) select.add(new Option(key === "rug" ? "Rug" : row.layout.furniture === "console" ? "Console" : "Writing desk", key));
    select.value = id;
    const fields = {};
    for (const [key, title, max] of [["x", "Across (m)", 3.75], ["z", "Depth (m)", 4.5], ["yaw", "Turn (°)", 360]]) {
      const label = document.createElement("label"), input = document.createElement("input");
      input.type = "number"; input.min = -max; input.max = max; input.step = "any";
      input.inputMode = "decimal"; label.append(title, input); axes.append(label); fields[key] = input;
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
    const direct = !!(world && save && id && !resolve);
    let renderer, precise = !!resolve;
    const controls = document.createElement("nav");
    controls.className = "room-grab";
    controls.hidden = true;
    hint.after(controls);
    let held = null;
    const restore = () => {
      if (held) position(held, id, positions[id]);
      held = null;
    };
    const dispose = () => {
      if (disposed) return;
      restore();
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      pieces.interiors?.dispose();
      pieces.architecture?.dispose();
      renderer?.dispose();
      dialog.close(); dialog.remove(); closed?.();
    };
    const draw = () => {
      frame = 0;
      if (!canvas.hidden && renderer && !renderer.render(root, camera, opts)) {
        if (renderer.failure) dispose();
        else redraw();
      }
    };
    const redraw = () => { if (!frame && !disposed) frame = requestAnimationFrame(draw); };
    const observer = new ResizeObserver(() => {
      if (canvas.hidden || !canvas.clientWidth) return;
      try { renderer ||= (rendererKind === "canvas2d" ? BL.canvasRenderer : BL.glRenderer).createRenderer(canvas, { quality: "medium" }); }
      catch { dispose(); return; }
      renderer.resize();
      if (!root) {
        root = shell(room, { ...row, placements: positions }, pieces, camera, renderer.size, opts);
        let meshes = 0;
        BL.scene.traverseVisible(root, node => { if (node.geometry) meshes++; });
        usage = "Private preview · " + meshes + " meshes · " + (opts.lightCount || 0) + " lights";
        if (precise && !resolve) hint.textContent = usage;
      }
      if (id && Number.isFinite(draft.x + draft.z + draft.yaw)) position(pieces, id, draft);
      camera.orthoHeight = Math.max(12.8, 10.8 * canvas.clientHeight / canvas.clientWidth);
      redraw();
    });
    observer.observe(canvas);
    dialog.oncancel = e => { e.preventDefault(); dispose(); };
    close.onclick = dispose;
    if (panel.hidden) return dispose;

    const release = document.createElement("button");
    release.textContent = "Release";
    cancel.before(release);
    for (const [name, x, z, turn] of [["Left", 1, 0, 0], ["Push", 0, 1, 0], ["Right", -1, 0, 0],
      ["↶ 15°", 0, 0, 15], ["Pull", 0, -1, 0], ["↷ 15°", 0, 0, -15]]) {
      const button = document.createElement("button");
      button.textContent = name;
      button.onclick = () => {
        const p = { x: Math.round(draft.x * 100 + x * 25) / 100, z: Math.round(draft.z * 100 + z * 25) / 100,
          yaw: (draft.yaw + turn) % 360 };
        const blocked = obstruction(id, p, row.layout);
        if (!blocked) draft = p;
        refresh(blocked);
      };
      controls.append(button);
    }
    const available = () => !drag && !busy;
    const refresh = (message = "", typing = false) => {
      const reason = obstruction(id, draft, row.layout) || (unavailable(id) ? "This item is occupied" : "");
      const dirty = !same(draft, positions[id]), inRoom = direct && !precise;
      dialog.classList.toggle("on-floor", inRoom);
      axes.hidden = canvas.hidden = inRoom;
      controls.hidden = release.hidden = !inRoom;
      confirm.hidden = inRoom;
      for (const button of controls.children) button.disabled = busy || !!unavailable(id);
      release.disabled = !dirty || busy || !!reason;
      if (inRoom) {
        held = world();
        if (!unavailable(id)) position(held, id, draft);
      }
      for (const key in fields) {
        fields[key].disabled = busy || !!drag;
        if (!typing) fields[key].value = draft[key];
      }
      back.disabled = !available() || dirty || !undo.length;
      forward.disabled = !available() || dirty || !redo.length;
      reset.disabled = !available() || !!unavailable(id) || same(draft, home[id]);
      move.disabled = precision.disabled = select.disabled = !available() || dirty || !!resolve;
      if (manage) dialog.querySelector(".room-designs").disabled = !available() || dirty;
      snap.disabled = !available();
      move.setAttribute("aria-pressed", !precise);
      precision.setAttribute("aria-pressed", precise);
      snap.parentNode.hidden = !precise;
      confirm.parentNode.hidden = !precise && !inRoom;
      cancel.disabled = !available() || !dirty;
      confirm.disabled = !available() || !dirty || !!reason;
      hint.textContent = inRoom ? "Push toward the window. Release to save." : resolve ? "Adjust this item to accept the update." : precise ? usage || "Private preview" : "Drag to move. Release to save.";
      note.textContent = busy ? "Saving…" : reason || message || (dirty ? "Preview only" : "Position clear");
      note.classList.toggle("blocked", !!reason || !!message && !message.startsWith("Saved"));
      if (root && Number.isFinite(draft.x + draft.z + draft.yaw)) position(pieces, id, draft);
      if (!inRoom) redraw();
    };
    const commit = async (step, from, to) => {
      if (busy || drag) return;
      const key = step.id, target = from === undo ? step.before : step.after;
      if (obstruction(key, target, row.layout) || unavailable(key)) {
        draft = positions[id]; refresh("Cannot move this item"); return;
      }
      if (same(positions[key], target)) { refresh(); return; }
      busy = true; refresh();
      let message;
      try {
        await save(key, target);
        if (disposed) return;
        if (from) from.pop(); else redo.length = 0;
        if (to.length === HISTORY) to.shift();
        to.push(step);
        positions[key] = target;
        held = null;
        select.value = id = key;
        message = "Saved · " + undo.length + " of " + HISTORY + " undo steps";
      } catch { message = "Couldn’t save. Reopen to refresh."; }
      if (disposed) return;
      busy = false; draft = positions[id]; refresh(message);
    };
    const apply = () => commit({ id, before: positions[id], after: draft }, null, undo);
    back.onclick = () => commit(undo.at(-1), undo, redo);
    forward.onclick = () => commit(redo.at(-1), redo, undo);
    release.onclick = confirm.onclick = apply;
    cancel.onclick = () => { draft = positions[id]; refresh(); };
    reset.onclick = () => { draft = home[id]; if (precise) refresh(); else apply(); };
    select.onchange = () => { restore(); id = select.value; draft = positions[id]; refresh(); };
    move.onclick = precision.onclick = e => { restore(); precise = e.currentTarget === precision; refresh(); };
    const round = n => precise && snap.checked ? Math.round(n * 4) / 4 : Math.round(n * 100) / 100;
    const edit = () => {
      draft = { x: round(fields.x.valueAsNumber), z: round(fields.z.valueAsNumber), yaw: fields.yaw.valueAsNumber };
      refresh("", true);
    };
    for (const key in fields) {
      fields[key].oninput = edit;
      fields[key].onchange = () => {
        if (!precise) {
          if (obstruction(id, draft, row.layout) || unavailable(id)) {
            const message = obstruction(id, draft, row.layout) || "This item is occupied";
            draft = positions[id]; refresh(message);
          } else apply();
        } else refresh();
      };
    }
    snap.onchange = () => { edit(); refresh(); };
    canvas.onpointerdown = e => {
      if (drag && drag.pointer !== e.pointerId) {
        draft = drag.before; drag = null; refresh();
        return;
      }
      if (busy || !e.isPrimary || e.button || drag || unavailable(id)) return;
      canvas.setPointerCapture(e.pointerId);
      drag = { pointer: e.pointerId, x: e.clientX, y: e.clientY, before: draft };
    };
    canvas.onpointermove = e => {
      if (drag?.pointer !== e.pointerId) return;
      const scale = camera.orthoHeight / canvas.clientHeight;
      const right = (e.clientX - drag.x) * scale, up = (drag.y - e.clientY) * scale / 0.8;
      const candidate = { x: round(drag.before.x - c * right - s * up),
        z: round(drag.before.z - s * right + c * up), yaw: draft.yaw };
      const blocked = obstruction(id, candidate, row.layout);
      if (precise || !blocked) draft = candidate;
      refresh(blocked);
    };
    canvas.onpointerup = canvas.onlostpointercapture = canvas.onpointercancel = e => {
      if (drag?.pointer !== e.pointerId) return;
      if (e.type !== "pointerup") draft = drag.before;
      drag = null;
      if (e.type === "pointerup" && !precise) apply(); else refresh();
    };
    refresh();
    return dispose;
  };
  // Use a new preview root when switching slots. The public room stays
  // untouched until a confirmed selection succeeds on the Worker.
  const library = ({ room, owner, label, state, write, closed, rendererKind, world }) => {
    let dismiss, ended = false, switching = false, busy = false;
    const end = () => { if (!switching && !ended) { ended = true; closed(); } };
    const clear = () => { switching = true; dismiss?.(); switching = false; };
    const change = async (operation, index, extra) => {
      if (busy || ended) throw new Error("Editor unavailable");
      busy = true;
      try {
        state = await write({ operation, index, ...extra, version: state.version, room: state.room, action: "layout" });
      } finally { busy = false; }
    };
    const show = (index, resolving = false) => {
      clear();
      const slot = resolving ? state.conflict : state.slots[index];
      const save = async (item, position) => {
        await change(resolving ? "resolve" : "place", index, { item, position });
        if (resolving && !ended) menu();
      };
      dismiss = open({ room, rendererKind, world, label: label + " · " + (resolving ? "Repository update" : slot.name),
        row: { owner, layout: slot.base, placements: slot.placements },
        save: resolving || !state.retained && index === state.active && (index || !state.conflict) ? save : null, resolve: resolving && slot.item, manage: menu, closed: end });
    };
    const menu = () => {
      clear();
      const dialog = document.createElement("dialog");
      dialog.className = "room-editor room-library";
      dialog.setAttribute("aria-label", "Saved bedroom layouts");
      dialog.innerHTML = '<header><div><small></small><h2>Saved layouts</h2></div><button aria-label="Close layouts">×</button></header>' +
        '<section><select aria-label="Choose layout"></select><nav><button>Preview</button><button>Use layout</button></nav>' +
        '<input type="text" aria-label="Layout name" maxlength="32"><nav><button>Rename</button><button>Duplicate</button></nav>' +
        '<button>Restore repository layout</button><button>Delete layout</button>' +
        '<button>Review repository conflict</button><output role="status"></output><nav><button>Cancel</button><button>Confirm</button></nav></section>';
      const [close, preview, use, rename, copy, restore, remove, resolve, cancel, confirm] = dialog.querySelectorAll("button");
      const select = dialog.querySelector("select"), input = dialog.querySelector("input"), note = dialog.querySelector("output");
      dialog.querySelector("small").textContent = label + " · " + state.slots.length + " of 3";
      for (const [i, slot] of state.slots.entries()) select.add(new Option(slot.name + (!state.retained && i === state.active ? " · Active" : ""), i));
      let index = state.active, action;
      select.selectedIndex = index;
      const render = () => {
        index = select.selectedIndex;
        const active = !state.retained && index === state.active;
        input.value = state.slots[index].name;
        use.hidden = active;
        remove.hidden = active || !!state.retained;
        rename.parentNode.hidden = input.hidden = !!state.retained;
        restore.hidden = !active;
        preview.textContent = active ? "Arrange room" : "Preview";
        resolve.hidden = !state.conflict || !!state.retained;
        copy.disabled = state.slots.length >= 3;
        confirm.parentNode.hidden = true;
        note.textContent = state.retained ? "Select a saved design to restore it in this room." : state.conflict ? "Your previous design is still in place." : "Only the active layout is visible to visitors.";
      };
      const ask = (operation, text) => {
        action = operation;
        note.textContent = text;
        confirm.parentNode.hidden = false;
        confirm.focus();
      };
      const submit = async operation => {
        if (busy) return;
        for (const el of dialog.querySelectorAll("button,input,select")) el.disabled = true;
        try {
          await change(operation, index, { name: input.value.trim() });
          if (!ended) menu();
        } catch {
          for (const el of dialog.querySelectorAll("button,input,select")) el.disabled = false;
          render();
          note.textContent = "Couldn’t save. Use a unique name or reopen to refresh.";
        }
      };
      dismiss = () => { dialog.close(); dialog.remove(); end(); };
      dialog.oncancel = e => { e.preventDefault(); dismiss(); };
      close.onclick = dismiss;
      select.onchange = cancel.onclick = render;
      input.oninput = () => { confirm.parentNode.hidden = true; };
      preview.onclick = () => show(index);
      resolve.onclick = () => show(0, true);
      rename.onclick = () => submit("rename");
      copy.onclick = () => submit("duplicate");
      use.onclick = () => ask("select", "Switch to " + state.slots[index].name + "?");
      restore.onclick = () => ask("restore", "Replace this layout with the latest repository design?");
      remove.onclick = () => ask("delete", "Delete " + state.slots[index].name + "?");
      confirm.onclick = () => submit(action);
      for (const type of ["pointerdown", "mousedown", "touchstart", "keydown", "wheel"])
        dialog.addEventListener(type, e => e.stopPropagation());
      document.body.append(dialog);
      render();
      dialog.showModal();
    };
    if (state.retained || state.conflict) menu(); else show(state.active);
    return () => dismiss();
  };
  BL.roomEditor = { open, library };
})();
