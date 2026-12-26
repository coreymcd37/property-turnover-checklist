import * as S from "./state.js";
import * as Store from "./storage.js";
import { SAMPLE_INSPECTION } from "./sample.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

let inspection = null;
const photoUrls = new Map(); // photoId -> object URL
let flaggedOnly = false;
let saveTimer = null;
let pendingPhotoTarget = null;
let deferredInstallPrompt = null;

// ---------- helpers ----------

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2), value);
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (value === true) node.setAttribute(key, "");
    else node.setAttribute(key, String(value));
  }
  for (const child of [].concat(children)) {
    if (child == null) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

let toastTimer = null;
function toast(message, tone = "info") {
  const region = $("#toast");
  region.textContent = message;
  region.dataset.tone = tone;
  region.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => region.classList.remove("is-visible"), 3600);
}

function announce(message) {
  $("#live").textContent = "";
  setTimeout(() => {
    $("#live").textContent = message;
  }, 30);
}

function setSaveStatus(text, state = "saved") {
  const node = $("#save-status");
  node.textContent = text;
  node.dataset.state = state;
}

function scheduleSave() {
  setSaveStatus("Saving…", "saving");
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 250);
}

function saveNow() {
  clearTimeout(saveTimer);
  const result = Store.saveDocument(inspection);
  if (result.ok) {
    const time = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    setSaveStatus(`Saved on this device · ${time}`, "saved");
  } else {
    setSaveStatus("Could not save — export a backup", "error");
    toast("Local saving failed. Export a JSON backup to keep your work.", "error");
  }
}

async function photoUrl(id) {
  if (photoUrls.has(id)) return photoUrls.get(id);
  const blob = await Store.getPhoto(id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  photoUrls.set(id, url);
  return url;
}

function releasePhotoUrl(id) {
  const url = photoUrls.get(id);
  if (url) URL.revokeObjectURL(url);
  photoUrls.delete(id);
}

function releaseAllPhotoUrls() {
  for (const url of photoUrls.values()) URL.revokeObjectURL(url);
  photoUrls.clear();
}

// ---------- header form ----------

function renderHeader() {
  for (const field of S.HEADER_FIELDS) {
    const input = $(`[data-header="${field}"]`);
    if (input) input.value = inspection.header[field] ?? "";
  }
}

function bindHeader() {
  for (const input of $$("[data-header]")) {
    const eventName = input.tagName === "SELECT" || input.type === "date" ? "change" : "input";
    input.addEventListener(eventName, () => {
      S.updateHeader(inspection, input.dataset.header, input.value);
      scheduleSave();
      if (input.dataset.header === "address" || input.dataset.header === "unit") updateDocTitle();
    });
  }
}

function updateDocTitle() {
  const addr = inspection.header.address.trim();
  document.title = addr ? `${addr} · Property Turnover Checklist` : "Property Turnover Checklist";
}

// ---------- dashboard ----------

function renderDashboard() {
  const s = S.summarize(inspection);
  $("#stat-percent").textContent = `${s.percent}%`;
  $("#stat-progress-detail").textContent = `${s.rated} of ${s.total} items rated`;
  const bar = $("#progress-bar");
  bar.value = s.percent;
  bar.textContent = `${s.percent}%`;
  $("#stat-flagged").textContent = String(s.flagged);
  $("#stat-cost").textContent = S.formatMoney(s.cost);
  $("#stat-photos").textContent = String(s.photos);
  const toggle = $("#filter-flagged");
  toggle.setAttribute("aria-pressed", String(flaggedOnly));
  toggle.classList.toggle("is-active", flaggedOnly);
  $("#room-count").textContent = `${s.rooms} ${s.rooms === 1 ? "room" : "rooms"}`;
}

// ---------- photos ----------

function photoStrip(photos, labelPrefix) {
  const list = el("ul", { class: "photo-strip", "aria-label": `${labelPrefix} photos` });
  photos.forEach((photo, index) => {
    const img = el("img", { alt: `${labelPrefix} photo ${index + 1}`, loading: "lazy", decoding: "async" });
    photoUrl(photo.id).then((url) => {
      if (url) img.src = url;
      else img.replaceWith(el("span", { class: "photo-missing", text: "Photo unavailable" }));
    });
    const remove = el("button", {
      type: "button",
      class: "photo-remove",
      "aria-label": `Remove ${labelPrefix} photo ${index + 1}`,
      title: "Remove photo",
      dataset: { action: "remove-photo", photoId: photo.id },
      text: "×",
    });
    list.append(el("li", { class: "photo-thumb" }, [img, remove]));
  });
  return list;
}

function addPhotoButton(target, label) {
  return el(
    "button",
    {
      type: "button",
      class: "btn btn-ghost btn-small",
      dataset: { action: "add-photo", ...target },
      "aria-label": label,
    },
    [el("span", { "aria-hidden": "true", text: "📷" }), " Add photo"]
  );
}

async function handlePhotoFiles(files, target) {
  const list = Array.from(files || []);
  if (!list.length) return;
  let added = 0;
  for (const file of list) {
    try {
      const { blob, width, height } = await Store.downscaleImage(file);
      const id = S.uid("photo");
      await Store.putPhoto(id, blob);
      S.attachPhoto(inspection, target, { id, name: file.name, width, height });
      added += 1;
    } catch (err) {
      toast(err && err.message ? err.message : "A photo could not be added.", "error");
    }
  }
  if (added) {
    scheduleSave();
    renderRooms();
    renderDashboard();
    toast(added === 1 ? "Photo added." : `${added} photos added.`);
  }
}

async function removePhoto(photoId) {
  S.detachPhoto(inspection, photoId);
  releasePhotoUrl(photoId);
  try {
    await Store.deletePhoto(photoId);
  } catch {
    /* orphan cleanup runs on next load */
  }
  scheduleSave();
  renderRooms();
  renderDashboard();
  announce("Photo removed.");
}

// ---------- rooms & items ----------

function conditionGroup(item, roomName) {
  const group = el("div", {
    class: "conditions",
    role: "radiogroup",
    "aria-label": `Condition of ${item.name || "item"} in ${roomName}`,
  });
  for (const c of S.CONDITIONS) {
    const checked = item.condition === c.value;
    group.append(
      el(
        "button",
        {
          type: "button",
          role: "radio",
          class: `cond cond-${c.value}`,
          "aria-checked": String(checked),
          tabindex: checked || (!item.condition && c.value === "good") ? "0" : "-1",
          dataset: { action: "condition", itemId: item.id, value: c.value },
        },
        [el("span", { class: "cond-dot", "aria-hidden": "true" }), c.label]
      )
    );
  }
  return group;
}

function renderItem(item, room) {
  const li = el("li", {
    class: `item${item.condition ? ` is-${item.condition}` : ""}`,
    dataset: { itemId: item.id },
  });

  const nameId = `name-${item.id}`;
  const head = el("div", { class: "item-head" }, [
    el("label", { class: "sr-only", for: nameId, text: "Item name" }),
    el("input", {
      id: nameId,
      class: "item-name",
      type: "text",
      value: item.name,
      placeholder: "Item name",
      dataset: { field: "name", itemId: item.id },
      autocomplete: "off",
    }),
    el("button", {
      type: "button",
      class: "icon-btn danger",
      "aria-label": `Remove item ${item.name || ""}`.trim(),
      title: "Remove item",
      dataset: { action: "remove-item", itemId: item.id },
      text: "🗑",
    }),
  ]);
  head.querySelector(".item-name").value = item.name;

  const notesId = `notes-${item.id}`;
  const costId = `cost-${item.id}`;
  const details = el("div", { class: "item-details" }, [
    el("div", { class: "field field-notes" }, [
      el("label", { for: notesId, text: "Notes" }),
      el("textarea", {
        id: notesId,
        rows: "2",
        placeholder: "Describe condition, damage, or follow-up",
        dataset: { field: "notes", itemId: item.id },
      }),
    ]),
    el("div", { class: "field field-cost" }, [
      el("label", { for: costId, text: "Est. repair cost" }),
      el("div", { class: "cost-wrap" }, [
        el("span", { class: "cost-prefix", "aria-hidden": "true", text: "$" }),
        el("input", {
          id: costId,
          type: "number",
          inputmode: "decimal",
          min: "0",
          step: "0.01",
          placeholder: "0.00",
          dataset: { field: "cost", itemId: item.id },
        }),
      ]),
    ]),
  ]);
  details.querySelector("textarea").value = item.notes;
  details.querySelector("input").value = item.cost == null ? "" : String(item.cost);

  const photos = el("div", { class: "item-photos" }, [
    photoStrip(item.photos, item.name || "Item"),
    addPhotoButton({ itemId: item.id }, `Add photo for ${item.name || "item"}`),
  ]);

  li.append(head, conditionGroup(item, room.name), details, photos);
  return li;
}

function renderRoom(room, items, index, totalRooms) {
  const rs = S.roomSummary(room);
  const section = el("section", {
    class: `room${rs.flagged ? " has-flagged" : ""}`,
    dataset: { roomId: room.id },
    "aria-labelledby": `room-title-${room.id}`,
  });

  const nameId = `room-title-${room.id}`;
  const header = el("header", { class: "room-head" }, [
    el("div", { class: "room-title-wrap" }, [
      el("label", { class: "sr-only", for: nameId, text: "Room name" }),
      el("input", {
        id: nameId,
        class: "room-name",
        type: "text",
        dataset: { field: "room-name", roomId: room.id },
        autocomplete: "off",
      }),
      el("span", {
        class: "room-meta",
        text: flaggedOnly
          ? `${items.length} flagged`
          : `${rs.rated}/${rs.total} rated${rs.flagged ? ` · ${rs.flagged} needs repair` : ""}`,
      }),
    ]),
    el("div", { class: "room-actions" }, [
      el("button", {
        type: "button",
        class: "icon-btn",
        "aria-label": `Move ${room.name} up`,
        title: "Move up",
        disabled: index === 0 || flaggedOnly,
        dataset: { action: "move-room", roomId: room.id, dir: "up" },
        text: "↑",
      }),
      el("button", {
        type: "button",
        class: "icon-btn",
        "aria-label": `Move ${room.name} down`,
        title: "Move down",
        disabled: index === totalRooms - 1 || flaggedOnly,
        dataset: { action: "move-room", roomId: room.id, dir: "down" },
        text: "↓",
      }),
      el("button", {
        type: "button",
        class: "icon-btn danger",
        "aria-label": `Remove room ${room.name}`,
        title: "Remove room",
        dataset: { action: "remove-room", roomId: room.id },
        text: "🗑",
      }),
    ]),
  ]);
  header.querySelector(".room-name").value = room.name;

  const list = el("ul", { class: "items" });
  for (const item of items) list.append(renderItem(item, room));
  if (!items.length) {
    list.append(
      el("li", {
        class: "empty",
        text: flaggedOnly ? "No flagged items in this room." : "No items yet. Add one below.",
      })
    );
  }

  const notesId = `room-notes-${room.id}`;
  const footer = el("div", { class: "room-foot" }, [
    el("div", { class: "room-foot-actions" }, [
      flaggedOnly
        ? null
        : el("button", {
            type: "button",
            class: "btn btn-secondary btn-small",
            dataset: { action: "add-item", roomId: room.id },
            text: "+ Add item",
          }),
      addPhotoButton({ roomId: room.id }, `Add photo for ${room.name}`),
    ]),
    photoStrip(room.photos, room.name),
    el("div", { class: "field" }, [
      el("label", { for: notesId, text: "Room notes" }),
      el("textarea", {
        id: notesId,
        rows: "2",
        placeholder: "General notes for this room",
        dataset: { field: "room-notes", roomId: room.id },
      }),
    ]),
  ]);
  footer.querySelector("textarea").value = room.notes;

  section.append(header, list, footer);
  return section;
}

function renderRooms() {
  const container = $("#rooms");
  container.replaceChildren();
  const entries = S.filterRooms(inspection, { flaggedOnly });
  const empty = $("#rooms-empty");
  if (!inspection.rooms.length) {
    empty.hidden = false;
    empty.textContent = "No rooms yet. Add a room to start the checklist.";
  } else if (!entries.length) {
    empty.hidden = false;
    empty.textContent = "No items are marked Needs Repair.";
  } else {
    empty.hidden = true;
  }
  entries.forEach(({ room, items }) => {
    const index = inspection.rooms.indexOf(room);
    container.append(renderRoom(room, items, index, inspection.rooms.length));
  });
}

function renderAll() {
  renderHeader();
  renderDashboard();
  renderRooms();
  updateDocTitle();
}

function focusBySelector(selector) {
  requestAnimationFrame(() => {
    const node = $(selector);
    if (node) node.focus();
  });
}

// ---------- events ----------

function bindRooms() {
  const container = $("#rooms");

  container.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-action]");
    if (!button || !container.contains(button)) return;
    const { action } = button.dataset;

    if (action === "condition") {
      const item = S.setCondition(inspection, button.dataset.itemId, button.dataset.value);
      if (!item) return;
      scheduleSave();
      const li = button.closest(".item");
      li.className = `item${item.condition ? ` is-${item.condition}` : ""}`;
      for (const radio of $$("[role=radio]", button.parentElement)) {
        const on = radio.dataset.value === item.condition;
        radio.setAttribute("aria-checked", String(on));
        radio.tabIndex = on || (!item.condition && radio.dataset.value === "good") ? 0 : -1;
      }
      renderDashboard();
      updateRoomMeta(li.closest(".room"));
      if (flaggedOnly && item.condition !== "repair") {
        renderRooms();
      }
      announce(`${item.name || "Item"}: ${S.conditionLabel(item.condition)}`);
    } else if (action === "remove-item") {
      const found = S.findItem(inspection, button.dataset.itemId);
      if (!found) return;
      if (!confirm(`Remove "${found.item.name || "this item"}"?`)) return;
      for (const p of found.item.photos) {
        releasePhotoUrl(p.id);
        Store.deletePhoto(p.id).catch(() => {});
      }
      S.removeItem(inspection, button.dataset.itemId);
      scheduleSave();
      renderRooms();
      renderDashboard();
      announce("Item removed.");
    } else if (action === "add-item") {
      const item = S.addItem(inspection, button.dataset.roomId, "");
      scheduleSave();
      renderRooms();
      renderDashboard();
      if (item) focusBySelector(`#name-${CSS.escape(item.id)}`);
    } else if (action === "remove-room") {
      const room = S.findRoom(inspection, button.dataset.roomId);
      if (!room) return;
      if (!confirm(`Remove the room "${room.name}" and all of its items and photos?`)) return;
      const removed = S.removeRoom(inspection, room.id);
      const ids = removed ? collectRoomPhotoIds(removed) : [];
      for (const id of ids) {
        releasePhotoUrl(id);
        Store.deletePhoto(id).catch(() => {});
      }
      scheduleSave();
      renderRooms();
      renderDashboard();
      announce(`Room ${room.name} removed.`);
    } else if (action === "move-room") {
      if (S.moveRoom(inspection, button.dataset.roomId, button.dataset.dir)) {
        scheduleSave();
        renderRooms();
        focusBySelector(
          `[data-action="move-room"][data-room-id="${CSS.escape(button.dataset.roomId)}"][data-dir="${button.dataset.dir}"]`
        );
      }
    } else if (action === "add-photo") {
      pendingPhotoTarget = button.dataset.itemId
        ? { itemId: button.dataset.itemId }
        : { roomId: button.dataset.roomId };
      $("#photo-input").click();
    } else if (action === "remove-photo") {
      await removePhoto(button.dataset.photoId);
    }
  });

  container.addEventListener("keydown", (event) => {
    const radio = event.target.closest('[role="radio"]');
    if (!radio) return;
    const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const radios = $$('[role="radio"]', radio.parentElement);
    const i = radios.indexOf(radio);
    let next = i;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (i + 1) % radios.length;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (i - 1 + radios.length) % radios.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = radios.length - 1;
    radios[next].focus();
    radios[next].click();
  });

  const onField = (event) => {
    const input = event.target;
    const field = input.dataset && input.dataset.field;
    if (!field) return;
    if (field === "room-name") S.renameRoom(inspection, input.dataset.roomId, input.value);
    else if (field === "room-notes") S.updateRoomNotes(inspection, input.dataset.roomId, input.value);
    else if (field === "name") S.renameItem(inspection, input.dataset.itemId, input.value);
    else if (field === "notes") S.updateItem(inspection, input.dataset.itemId, { notes: input.value });
    else if (field === "cost") {
      S.updateItem(inspection, input.dataset.itemId, { cost: input.value });
      renderDashboard();
    }
    scheduleSave();
  };
  container.addEventListener("input", onField);
  container.addEventListener("change", (event) => {
    if (event.target.dataset && event.target.dataset.field === "cost") {
      const found = S.findItem(inspection, event.target.dataset.itemId);
      if (found) event.target.value = found.item.cost == null ? "" : String(found.item.cost);
    }
  });
}

function collectRoomPhotoIds(room) {
  const ids = room.photos.map((p) => p.id);
  for (const item of room.items) for (const p of item.photos) ids.push(p.id);
  return ids;
}

function updateRoomMeta(section) {
  if (!section) return;
  const room = S.findRoom(inspection, section.dataset.roomId);
  if (!room) return;
  const rs = S.roomSummary(room);
  section.classList.toggle("has-flagged", rs.flagged > 0);
  const meta = $(".room-meta", section);
  if (meta && !flaggedOnly) {
    meta.textContent = `${rs.rated}/${rs.total} rated${rs.flagged ? ` · ${rs.flagged} needs repair` : ""}`;
  }
}

// ---------- backup, sample, reset ----------

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = el("a", { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function exportRepairs() {
  // Include a UTF-8 marker for spreadsheets that otherwise guess the encoding.
  const blob = new Blob(["\uFEFF", S.repairItemsCsv(inspection)], { type: "text/csv;charset=utf-8" });
  downloadBlob(blob, "repair-items-" + S.todayISO() + ".csv");
  toast("Repair list exported. Only photo counts are included.");
}

async function exportBackup() {
  saveNow();
  const photos = await Store.exportPhotoData(S.collectPhotoIds(inspection));
  const backup = S.exportBackup(inspection, photos);
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  downloadBlob(blob, S.backupFilename(inspection));
  toast("Backup exported, including photos.");
}

async function replaceInspection(next, photos = {}, message) {
  inspection = next;
  releaseAllPhotoUrls();
  try {
    await Store.clearPhotos();
    await Store.importPhotoData(photos);
  } catch {
    toast("Photos could not be stored locally.", "error");
  }
  flaggedOnly = false;
  saveNow();
  renderAll();
  if (message) toast(message);
}

// Read the two backups separately from the editable inspection and its photo store.
async function readComparisonFile(file) {
  const parsed = S.parseBackupText(await file.text(), { fallbackRoomNames: false });
  if (!parsed.ok) throw new Error(parsed.errors[0]);
  return parsed.inspection;
}

function comparisonCell(item) {
  const cell = el("td", { text: S.conditionLabel(item.condition) });
  if (item.notes) cell.append(el("p", { text: item.notes }));
  return cell;
}

function showComparison(before, after) {
  const { rooms, review } = S.compareInspections(before, after);
  const output = $("#comparison-results");
  let total = 0;
  let worse = 0;
  for (const { room, items } of rooms) {
    const body = el("tbody");
    for (const { left, right, change } of items) {
      total++;
      if (change === "Worse") worse++;
      body.append(el("tr", { class: change === "Worse" ? "decline" : "" }, [
        el("th", { scope: "row" }, [left.name.trim(), el("span", { text: change })]),
        comparisonCell(left),
        comparisonCell(right),
      ]));
    }
    output.append(el("table", {}, [
      el("caption", { text: room }),
      el("thead", {}, el("tr", {}, ["Item", "Move-In", "Move-Out"].map(
        (text) => el("th", { scope: "col", text })
      ))),
      body,
    ]));
  }
  if (review.length) {
    const list = el("ul");
    for (const { room, item, left, right } of review) {
      const label = item ? `${room} / ${item}` : room;
      list.append(el("li", { text: `${label} — Move-In × ${left}, Move-Out × ${right}` }));
    }
    output.append(el("h3", { text: "Needs matching" }), list);
  }
  $("#comparison-status").textContent = total
    ? `Matched items: ${total}. Worse: ${worse}.`
    : "No items could be matched.";
}

function bindComparison() {
  const form = $("#compare-backups");
  const status = $("#comparison-status");
  let revision = 0;
  function clearResults() {
    revision++;
    $("#comparison-results").replaceChildren();
    status.textContent = "";
  }
  form.addEventListener("change", clearResults);
  form.addEventListener("reset", clearResults);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearResults();
    const current = revision;
    const left = $("#compare-in").files[0];
    const right = $("#compare-out").files[0];
    status.textContent = "Reading backups…";
    let side = "Move-In";
    try {
      const before = await readComparisonFile(left);
      if (revision !== current) return;
      side = "Move-Out";
      const after = await readComparisonFile(right);
      if (revision === current) showComparison(before, after);
    } catch {
      if (revision === current) status.textContent = `Could not read the ${side} backup. Choose a checklist JSON file.`;
    }
  });
}

async function importBackupFile(file) {
  if (!file) return;
  const text = await file.text();
  const result = S.parseBackupText(text);
  if (!result.ok) {
    toast(`Import failed: ${result.errors[0]}`, "error");
    return;
  }
  if (!confirm("Importing replaces the inspection currently on this device. Continue?")) return;
  await replaceInspection(result.inspection, result.photos, "Backup imported.");
}

function buildSample() {
  const sample = S.createInspection({ template: [] });
  sample.header = { ...SAMPLE_INSPECTION.header };
  sample.rooms = SAMPLE_INSPECTION.rooms.map((r) => {
    const room = S.createRoom(r.name, []);
    room.notes = r.notes;
    room.items = r.items.map(([name, condition, notes, cost]) => {
      const item = S.createItem(name);
      item.condition = condition;
      item.notes = notes;
      item.cost = cost;
      return item;
    });
    return room;
  });
  return sample;
}

function makeSamplePhoto(title, subtitle, colors) {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 720;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, 960, 720);
  gradient.addColorStop(0, colors[0]);
  gradient.addColorStop(1, colors[1]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 960, 720);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(80, 120, 800, 420);
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.lineWidth = 6;
  ctx.strokeRect(80, 120, 800, 420);
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 56px system-ui, sans-serif";
  ctx.fillText(title, 120, 320);
  ctx.font = "400 36px system-ui, sans-serif";
  ctx.fillText(subtitle, 120, 380);
  ctx.font = "500 28px system-ui, sans-serif";
  ctx.fillText("Sample photo · 418 Alder Court, Unit 2B", 120, 600);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
}

async function loadSample() {
  if (hasContent() && !confirm("Loading the sample replaces the inspection currently on this device. Continue?")) {
    return;
  }
  const sample = buildSample();
  const photos = {};
  const specs = [
    ["Living Area", "Flooring / carpet", "Living area carpet", "Stain near sofa", ["#6b5b4b", "#3d332a"]],
    ["Kitchen", "Range / oven & hood", "Kitchen range", "Left front burner", ["#4b5563", "#1f2937"]],
    ["Bedroom 1", "Windows, blinds & screens", "Bedroom window", "Torn screen corner", ["#5b7c8d", "#2c4350"]],
  ];
  for (const [roomName, itemName, title, subtitle, colors] of specs) {
    const room = sample.rooms.find((r) => r.name === roomName);
    const item = room && room.items.find((i) => i.name === itemName);
    if (!item) continue;
    const blob = await makeSamplePhoto(title, subtitle, colors);
    if (!blob) continue;
    const id = S.uid("photo");
    photos[id] = blob;
    item.photos.push({ id, name: `${title}.jpg`, width: 960, height: 720, addedAt: new Date().toISOString() });
  }
  inspection = sample;
  releaseAllPhotoUrls();
  try {
    await Store.clearPhotos();
    for (const [id, blob] of Object.entries(photos)) await Store.putPhoto(id, blob);
  } catch {
    toast("Sample photos could not be stored.", "error");
  }
  flaggedOnly = false;
  saveNow();
  renderAll();
  toast("Sample inspection loaded.");
}

function hasContent() {
  const h = inspection.header;
  if (["address", "unit", "inspector", "tenants", "utilities"].some((k) => h[k] && h[k].trim())) return true;
  return inspection.rooms.some(
    (room) =>
      room.notes ||
      room.photos.length ||
      room.items.some((i) => i.condition || i.notes || i.cost != null || i.photos.length)
  );
}

async function newInspection() {
  if (hasContent() && !confirm("Start a new inspection? This clears the current one from this device. Export a backup first if you need it.")) {
    return;
  }
  await replaceInspection(S.createInspection(), {}, "New inspection started.");
  focusBySelector("#address");
}

// ---------- print report ----------

function formatDate(iso) {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

async function buildPrintReport() {
  const root = $("#print-report");
  root.replaceChildren();
  const h = inspection.header;
  const s = S.summarize(inspection);

  root.append(
    el("div", { class: "pr-head" }, [
      el("p", { class: "pr-kicker", text: "Property Condition Report" }),
      el("h1", { text: `${S.inspectionTypeLabel(h.inspectionType)} Inspection` }),
      el("p", {
        class: "pr-address",
        text: [h.address || "Address not entered", h.unit ? `Unit ${h.unit}` : ""].filter(Boolean).join(" · "),
      }),
    ])
  );

  const meta = el("dl", { class: "pr-meta" });
  const metaRows = [
    ["Inspection type", S.inspectionTypeLabel(h.inspectionType)],
    ["Inspection date", formatDate(h.date)],
    ["Inspector", h.inspector || "—"],
    ["Tenant(s)", h.tenants || "—"],
  ];
  for (const [k, v] of metaRows) meta.append(el("div", {}, [el("dt", { text: k }), el("dd", { text: v })]));
  root.append(meta);

  if (h.utilities && h.utilities.trim()) {
    root.append(
      el("div", { class: "pr-utilities" }, [
        el("h2", { text: "Utility meters & key handoff" }),
        el("p", { text: h.utilities }),
      ])
    );
  }

  const stats = el("div", { class: "pr-stats" });
  for (const [k, v] of [
    ["Completion", `${s.percent}% (${s.rated}/${s.total})`],
    ["Needs repair", String(s.flagged)],
    ["Estimated repair cost", S.formatMoney(s.cost)],
    ["Photos", String(s.photos)],
  ]) {
    stats.append(el("div", {}, [el("span", { class: "pr-stat-label", text: k }), el("strong", { text: v })]));
  }
  root.append(stats);

  const flagged = S.flaggedItems(inspection);
  const flaggedSection = el("section", { class: "pr-section pr-flagged" }, [el("h2", { text: "Flagged issues summary" })]);
  if (!flagged.length) {
    flaggedSection.append(el("p", { text: "No items were marked Needs Repair." }));
  } else {
    const table = el("table", { class: "pr-table" }, [
      el("thead", {}, [
        el("tr", {}, [
          el("th", { scope: "col", text: "Room" }),
          el("th", { scope: "col", text: "Item" }),
          el("th", { scope: "col", text: "Notes" }),
          el("th", { scope: "col", class: "num", text: "Est. cost" }),
        ]),
      ]),
    ]);
    const tbody = el("tbody");
    for (const { room, item } of flagged) {
      tbody.append(
        el("tr", {}, [
          el("td", { text: room.name }),
          el("td", { text: item.name }),
          el("td", { text: item.notes || "—" }),
          el("td", { class: "num", text: item.cost == null ? "—" : S.formatMoney(item.cost) }),
        ])
      );
    }
    tbody.append(
      el("tr", { class: "pr-total" }, [
        el("td", { colspan: "3", text: "Total estimated repair cost" }),
        el("td", { class: "num", text: S.formatMoney(s.cost) }),
      ])
    );
    table.append(tbody);
    flaggedSection.append(table);
  }
  root.append(flaggedSection);

  const addImages = async (container, photos, label) => {
    if (!photos.length) return;
    const wrap = el("div", { class: "pr-photos" });
    for (let i = 0; i < photos.length; i += 1) {
      const url = await photoUrl(photos[i].id);
      if (!url) continue;
      wrap.append(
        el("figure", {}, [
          el("img", { src: url, alt: `${label} photo ${i + 1}` }),
        ])
      );
    }
    container.append(wrap);
  };

  for (const room of inspection.rooms) {
    const section = el("section", { class: "pr-section pr-room" }, [el("h2", { text: room.name || "Untitled room" })]);
    const table = el("table", { class: "pr-table" }, [
      el("thead", {}, [
        el("tr", {}, [
          el("th", { scope: "col", text: "Item" }),
          el("th", { scope: "col", text: "Condition" }),
          el("th", { scope: "col", text: "Notes" }),
          el("th", { scope: "col", class: "num", text: "Est. cost" }),
          el("th", { scope: "col", class: "num", text: "Photos" }),
        ]),
      ]),
    ]);
    const tbody = el("tbody");
    for (const item of room.items) {
      tbody.append(
        el("tr", { class: item.condition === "repair" ? "is-flagged" : "" }, [
          el("td", { text: item.name || "—" }),
          el("td", { text: S.conditionLabel(item.condition) }),
          el("td", { text: item.notes || "" }),
          el("td", { class: "num", text: item.cost == null ? "" : S.formatMoney(item.cost) }),
          el("td", { class: "num", text: item.photos.length ? String(item.photos.length) : "" }),
        ])
      );
      if (item.photos.length) {
        const cell = el("td", { colspan: "5" });
        await addImages(cell, item.photos, item.name || "Item");
        tbody.append(el("tr", { class: "pr-photo-row" }, [cell]));
      }
    }
    table.append(tbody);
    section.append(table);
    if (room.notes && room.notes.trim()) {
      section.append(el("p", { class: "pr-room-notes" }, [el("strong", { text: "Room notes: " }), room.notes]));
    }
    await addImages(section, room.photos, room.name);
    root.append(section);
  }

  root.append(
    el("section", { class: "pr-signatures" }, [
      el("p", {
        class: "pr-ack",
        text: "By signing, the parties acknowledge that this report reflects the condition of the property as observed on the inspection date.",
      }),
      el("div", { class: "pr-sign-grid" }, [
        el("div", { class: "pr-sign" }, [
          el("div", { class: "pr-line" }),
          el("div", { class: "pr-line pr-line-date" }),
          el("span", { text: "Tenant signature" }),
          el("span", { text: "Date" }),
        ]),
        el("div", { class: "pr-sign" }, [
          el("div", { class: "pr-line" }),
          el("div", { class: "pr-line pr-line-date" }),
          el("span", { text: "Inspector / owner signature" }),
          el("span", { text: "Date" }),
        ]),
      ]),
    ])
  );
}

async function printReport() {
  saveNow();
  await buildPrintReport();
  // Give images a moment to decode before opening the print dialog.
  const images = $$("#print-report img");
  await Promise.all(
    images.map((img) => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()))
  );
  window.print();
}

// ---------- PWA ----------

function setupPwa() {
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    const register = () => navigator.serviceWorker.register("./sw.js").catch(() => {});
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register);
  }
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    $("#install-btn").hidden = false;
  });
  $("#install-btn").addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice.catch(() => {});
    deferredInstallPrompt = null;
    $("#install-btn").hidden = true;
  });
  window.addEventListener("appinstalled", () => {
    $("#install-btn").hidden = true;
    toast("Checklist installed.");
  });
}

// ---------- init ----------

async function init() {
  const stored = Store.loadDocument();
  if (stored) {
    const result = S.validateStoredDocument(stored);
    inspection = result.ok ? result.inspection : S.createInspection();
  } else {
    inspection = S.createInspection();
  }

  bindHeader();
  bindRooms();

  $("#filter-flagged").addEventListener("click", () => {
    flaggedOnly = !flaggedOnly;
    renderRooms();
    renderDashboard();
    announce(flaggedOnly ? "Showing only items that need repair." : "Showing all items.");
  });
  $("#add-room").addEventListener("click", () => {
    const room = S.addRoom(inspection, "New room", []);
    flaggedOnly = false;
    scheduleSave();
    renderRooms();
    renderDashboard();
    const input = $(`#room-title-${CSS.escape(room.id)}`);
    if (input) {
      input.focus();
      input.select();
    }
  });
  $("#photo-input").addEventListener("change", async (event) => {
    const target = pendingPhotoTarget;
    pendingPhotoTarget = null;
    if (target) await handlePhotoFiles(event.target.files, target);
    event.target.value = "";
  });
  for (const btn of $$("#export-btn, [data-export]")) btn.addEventListener("click", () => exportBackup().catch(() => toast("Export failed.", "error")));
  $("#import-btn").addEventListener("click", () => $("#import-input").click());
  $("#import-input").addEventListener("change", async (event) => {
    await importBackupFile(event.target.files[0]);
    event.target.value = "";
  });
  bindComparison();
  $("#export-repairs").addEventListener("click", exportRepairs);
  $("#sample-btn").addEventListener("click", () => loadSample());
  $("#new-btn").addEventListener("click", () => newInspection());
  for (const btn of $$("[data-print]")) btn.addEventListener("click", () => printReport());

  window.addEventListener("beforeprint", () => {
    if (!$("#print-report").children.length) buildPrintReport();
  });
  window.addEventListener("pagehide", saveNow);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveNow();
  });

  renderAll();
  setSaveStatus(stored ? "Loaded from this device" : "Saved on this device", "saved");

  try {
    await Store.deleteOrphanPhotos(S.collectPhotoIds(inspection));
  } catch {
    /* IndexedDB may be unavailable; the checklist still works without photos */
  }
  setupPwa();
  document.documentElement.dataset.ready = "true";
}

init();
