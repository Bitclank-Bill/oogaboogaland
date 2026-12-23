// The owner sees only a private copy of their own room. Reuse the game's
// decor and bed builders. Never load the target owner's scene for a move.
(() => {
  "use strict";
  const BL = window.BL;
  const { createNode, createCamera, addChild } = BL.scene;
  const { home, place, same, obstruction } = BL.roomPlacement;
  const HISTORY = 21;
  const shell = (room, row, pieces) => {
    const root = BL.mainRoom.dress({ ...room, x: 0, floor: 0, z: 0, angle: Math.PI }, row, pieces);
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
    plank(0, 1.8, 4.52, 1.86, 1.6, 0.08, "#8ad6eb", 0.45);
    plank(0, 1.8, 4.4, 0.07, 1.6, 0.12, beam);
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
  const open = ({ room, row, label, save, occupied, closed }) => {
    const pieces = {}, root = shell(room, row, pieces), ids = Object.keys(pieces);
    const positions = {}, undo = [], redo = [];
    for (const key of ids) positions[key] = row.placements?.[key] || home[key];
    let id = ids[0], draft = positions[id], drag = null, busy = false, disposed = false, frame = 0;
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
    if (panel.hidden) dialog.classList.add("view-only");
    for (const key of ids) select.add(new Option(key === "rug" ? "Rug" : row.layout.furniture === "console" ? "Console" : "Writing desk", key));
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
    let renderer;
    const dispose = () => {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer?.dispose();
      dialog.close(); dialog.remove(); closed?.();
    };
    const draw = () => {
      frame = 0;
      if (!renderer.render(root, camera, opts)) {
        if (renderer.failure) dispose();
        else redraw();
      }
    };
    const redraw = () => { if (!frame && !disposed) frame = requestAnimationFrame(draw); };
    const observer = new ResizeObserver(() => {
      renderer.resize();
      camera.orthoHeight = Math.max(12.8, 10.8 * canvas.clientHeight / canvas.clientWidth);
      redraw();
    });
    try { renderer = (BL.canvasRenderer && !canvas.getContext("webgl2") ? BL.canvasRenderer : BL.glRenderer).createRenderer(canvas, { quality: "medium" }); }
    catch (error) { dispose(); throw error; }
    observer.observe(canvas);
    dialog.oncancel = e => { e.preventDefault(); dispose(); };
    close.onclick = dispose;
    if (panel.hidden) return dispose;

    let precise = false;
    const refresh = (message = "", typing = false) => {
      const reason = obstruction(id, draft) || (occupied?.(id) ? "This item is occupied" : "");
      const dirty = !same(draft, positions[id]);
      for (const key in fields) {
        fields[key].disabled = busy || !!drag;
        if (!typing) fields[key].value = draft[key];
      }
      back.disabled = busy || dirty || !undo.length;
      forward.disabled = busy || dirty || !redo.length;
      reset.disabled = busy || same(draft, home[id]);
      move.disabled = precision.disabled = select.disabled = busy || dirty;
      snap.disabled = busy;
      move.setAttribute("aria-pressed", !precise);
      precision.setAttribute("aria-pressed", precise);
      snap.parentNode.hidden = !precise;
      confirm.parentNode.hidden = !precise;
      cancel.disabled = busy || !dirty;
      confirm.disabled = busy || !dirty || !!reason;
      hint.textContent = precise ? "Private preview · " + ids.length + " movable items" : "Drag to move. Release to save.";
      note.textContent = busy ? "Saving…" : reason || message || (dirty ? "Preview only" : "Position clear");
      note.classList.toggle("blocked", !!reason);
      if (Number.isFinite(draft.x + draft.z + draft.yaw)) place(pieces[id], draft);
      redraw();
    };
    const commit = async (step, from, to) => {
      if (busy || drag) return;
      const key = step.id, target = from === undo ? step.before : step.after;
      if (obstruction(key, target) || occupied?.(key)) { refresh("Cannot move this item"); return; }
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
        select.value = id = key;
        message = "Saved · " + undo.length + " of " + HISTORY + " undo steps";
      } catch { message = "Couldn’t save. Reopen to refresh."; }
      if (disposed) return;
      busy = false; draft = positions[id]; refresh(message);
    };
    const apply = () => commit({ id, before: positions[id], after: draft }, null, undo);
    back.onclick = () => commit(undo.at(-1), undo, redo);
    forward.onclick = () => commit(redo.at(-1), redo, undo);
    confirm.onclick = apply;
    cancel.onclick = () => { draft = positions[id]; refresh(); };
    reset.onclick = () => { draft = home[id]; if (precise) refresh(); else apply(); };
    select.onchange = () => { id = select.value; draft = positions[id]; refresh(); };
    move.onclick = precision.onclick = e => { precise = e.currentTarget === precision; refresh(); };
    const round = n => precise && snap.checked ? Math.round(n * 4) / 4 : Math.round(n * 100) / 100;
    const edit = () => {
      draft = { x: round(fields.x.valueAsNumber), z: round(fields.z.valueAsNumber), yaw: fields.yaw.valueAsNumber };
      refresh("", true);
    };
    for (const key in fields) {
      fields[key].oninput = edit;
      fields[key].onchange = () => {
        if (!precise) {
          if (obstruction(id, draft) || occupied?.(id)) {
            const message = obstruction(id, draft) || "This item is occupied";
            draft = positions[id]; refresh(message);
          } else apply();
        } else refresh();
      };
    }
    snap.onchange = () => { edit(); refresh(); };
    canvas.onpointerdown = e => {
      if (busy || !e.isPrimary || e.button || drag || occupied?.(id)) return;
      canvas.setPointerCapture(e.pointerId);
      drag = { pointer: e.pointerId, x: e.clientX, y: e.clientY, before: draft };
    };
    canvas.onpointermove = e => {
      if (drag?.pointer !== e.pointerId) return;
      const scale = camera.orthoHeight / canvas.clientHeight;
      const right = (e.clientX - drag.x) * scale, up = (drag.y - e.clientY) * scale / 0.8;
      const candidate = { x: round(drag.before.x - c * right - s * up),
        z: round(drag.before.z - s * right + c * up), yaw: draft.yaw };
      const blocked = obstruction(id, candidate);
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
  BL.roomEditor = { open };
})();
