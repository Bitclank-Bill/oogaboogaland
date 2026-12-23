// The island's private section below the profile preview. Never store a
// roster on the public profile, in a character file or across sign-ins.
(() => {
  "use strict";
  const BL = window.BL, net = BL.net;
  const make = (tag, cls, text = "") => {
    const node = document.createElement(tag);
    node.className = cls; node.textContent = text;
    return node;
  };
  const button = (text, run) => {
    const node = make("button", "profile-voice-mute", text);
    node.type = "button"; node.onclick = run;
    return node;
  };
  const legacy = new Map([
    ["10.915214,-7,20.528532", "HQ 2"], ["5.624684,-7,22.559376", "HQ 3"], ["0,-7,23.25", "HQ 4"],
    ["-10.915214,-7,20.528532", "HQ 6"], ["-16.371673,-7,-14.043533", "HQ 9"], ["16.371673,-7,-14.043533", "HQ 10"],
    ...["-13.7888,-12.5,-11.570177", "-9,-12.5,-15.588457", "-3.125667,-12.5,-17.72654",
      "3.125667,-12.5,-17.72654", "9,-12.5,-15.588457", "13.7888,-12.5,-11.570177",
      "10.065472,-12.5,14.922676", "3.434562,-12.5,17.669289", "-3.434562,-12.5,17.669289",
      "-10.065472,-12.5,14.922676"].map((key, i) => [key, "B1 " + i])
  ]);
  const label = key => legacy.get(key) || key.replace("-", " ");
  const request = async (account, action, fields) => {
    const res = await fetch("/api/bedroom", { method: "POST", credentials: "same-origin", cache: "no-store",
      headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ account, action, ...fields }) });
    if (!res.ok) throw res.status;
    return res.json();
  };
  const panel = make("section", "bedroom-panel profile-collection slab");
  panel.hidden = true;
  let active = 0, generation = 0, timer = 0;
  const clear = () => {
    ++generation; active = 0;
    clearTimeout(timer);
    panel.hidden = true;
    panel.replaceChildren();
  };
  net.subscribe(() => { if (active && active !== net.state.me?.id) clear(); });
  const show = async (name, self, player, expanded) => {
    clear();
    if (!net.state.me || !net.state.bedroomAccess) return;
    const account = active = net.state.me.id, epoch = generation;
    const current = () => generation === epoch;
    const lookup = self ? {} : { login: BL.characters.ownerOf(name) };
    const status = make("span", "profile-saved");
    status.setAttribute("role", "status");
    const search = make("input", "profile-input");
    search.type = "search"; search.placeholder = "Search by name or GitHub login"; search.maxLength = 50;
    search.setAttribute("aria-label", "Search Oogas");
    const go = button("", async () => {
      const dialog = BL.profileIsland.dialog;
      if (busy || !current()) return;
      busy = go.disabled = true;
      try {
        const data = await request(account, "home");
        if (!current()) return;
        if (dialog.dirty()) status.textContent = "Save or discard your profile changes before travelling.";
        else if (!hub()) status.textContent = "Return to the main island to travel.";
        else if (data.room !== room) status.textContent = "Your room changed. Reopen your profile.";
        else {
          const result = hub().travelHome(room);
          if (result === true) dialog.close();
          else status.textContent = result;
        }
      } catch { status.textContent = "Couldn't confirm your destination."; }
      busy = go.disabled = false;
    });
    go.className = "panel-primary";
    const knocks = button("", async () => {
      if (busy || !current()) return;
      const enabled = knocks.getAttribute("aria-pressed") !== "true";
      busy = knocks.disabled = true;
      try {
        await request(account, "knocks", { enabled });
        setKnocks(enabled);
        status.textContent = enabled ? "Visitors can knock." : "Knocks are off.";
      } catch { status.textContent = "Couldn't update knocking."; }
      busy = knocks.disabled = false;
    });
    const setKnocks = enabled => {
      knocks.setAttribute("aria-pressed", String(enabled));
      knocks.textContent = "Allow knocks · " + (enabled ? "On" : "Off");
    };
    const list = make("div", "bedroom-list");
    const details = make("details", "bedroom-guests"), summary = make("summary", "");
    const head = make("h3", "profile-section-head", "My Room");
    const place = make("strong", "");
    head.append(place);
    details.append(summary, search, list);
    details.open = !!expanded;
    let serial = 0, busy = false, room = null;
    const change = async row => {
      if (!current() || busy) return;
      busy = search.disabled = true;
      clearTimeout(timer); ++serial;
      status.textContent = "Saving…";
      try {
        await request(account, row.granted ? "remove" : "grant", { guest: row.id });
        if (!current()) return;
        status.textContent = "@" + row.login + (row.granted ? " removed." : " added to your guests.");
        search.value = "";
      } catch (code) {
        status.textContent = code === 409 ? "Check your list. It may be full or have changed." :
          code === 429 ? "Wait a minute and try again." : "Couldn't confirm the change.";
      }
      if (!current()) return;
      await load();
      busy = search.disabled = false;
      if (current()) (self ? search : list.firstElementChild)?.focus({ preventScroll: true });
    };
    const load = async () => {
      const ask = ++serial, term = search.value.trim();
      try {
        const data = await request(account, "profile", term ? { search: term } : lookup);
        if (!current() || ask !== serial) return;
        if (!self && (!data.target || player && data.target.id !== player)) return clear();
        room = data.room;
        go.textContent = room ? "Go to My Room" : "Go to Banana Pile";
        if (!room) {
          panel.replaceChildren(go, status);
          panel.hidden = false;
          return;
        }
        place.textContent = label(data.room);
        list.replaceChildren();
        if (self) {
          if (!term) {
            setKnocks(data.knocks);
            summary.textContent = "Guests (" + data.guests.length + ")";
          }
          for (const row of data.guests) {
            const item = make("div", "bedroom-row"), who = make("span", "", row.display || row.login);
            who.append(make("small", "", "@" + row.login));
            const action = button(row.granted ? "Remove" : "Add Guest", () => change(row));
            action.setAttribute("aria-label", action.textContent + " @" + row.login);
            item.append(who, action);
            list.append(item);
          }
          if (!data.guests.length) list.append(make("span", "profile-voice-away",
            term ? "No matching Oogas." : "Search for an Ooga to add your first guest."));
        } else {
          const row = data.target;
          list.append(button(row.granted ? "Remove Room Access" : "Give Room Access", () => change(row)));
        }
        if (panel.hidden) {
          panel.replaceChildren(head, ...(self ? [go, knocks, details] : [list]), status);
          panel.hidden = false;
        }
      } catch {
        if (!current() || ask !== serial) return;
        list.replaceChildren();
        status.textContent = "Couldn't refresh room access. Reopen this profile to retry.";
      }
    };
    search.oninput = () => {
      clearTimeout(timer); ++serial;
      status.textContent = "";
      list.replaceChildren();
      timer = setTimeout(load, 300);
    };
    await load();
  };
  let hub, map;
  const bind = (current, minimap) => { hub = current; map = minimap; };
  const locate = key => map.openBedroom(hub()?.bedroom(key));
  let listener = null;
  const receive = msg => {
    if (!net.state.me || !Number.isSafeInteger(msg.visitor) || msg.visitor <= 0 ||
        typeof msg.key !== "string" || msg.key.length > 40 || !Number.isSafeInteger(msg.at)) return;
    if (msg.t === "bedroom-knock") hub()?.knock(msg);
    else if (typeof msg.token === "string" && /^[a-f0-9]{32}$/.test(msg.token) &&
      typeof msg.login === "string" && /^[a-z0-9-]{1,39}$/i.test(msg.login)) listener?.(msg);
  };
  const listen = fn => { listener = fn; return () => { listener = null; }; };
  BL.bedroomAccess = { panel, show, clear, request, label, bind, locate, receive, listen };
})();
