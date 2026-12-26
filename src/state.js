// Pure inspection-state logic. No DOM or storage access, so it runs in the
// browser and under node --test alike.

export const SCHEMA_VERSION = 1;
export const APP_ID = "property-turnover-checklist";

export const CONDITIONS = [
  { value: "good", label: "Good", short: "G" },
  { value: "fair", label: "Fair", short: "F" },
  { value: "repair", label: "Needs Repair", short: "R" },
  { value: "na", label: "N/A", short: "–" },
];

export const CONDITION_VALUES = CONDITIONS.map((c) => c.value);

export const INSPECTION_TYPES = [
  { value: "move-in", label: "Move-In" },
  { value: "move-out", label: "Move-Out" },
  { value: "periodic", label: "Periodic" },
];

export const HEADER_FIELDS = [
  "address",
  "unit",
  "inspectionType",
  "date",
  "inspector",
  "tenants",
  "utilities",
];

export const DEFAULT_TEMPLATE = [
  {
    name: "Exterior & Entry",
    items: [
      "Front door, lock & hardware",
      "Entry light & doorbell",
      "Walkway, steps & railings",
      "Exterior walls & siding",
      "Windows & screens",
      "Mailbox & house numbers",
    ],
  },
  {
    name: "Living Area",
    items: [
      "Walls & ceiling",
      "Flooring / carpet",
      "Windows, blinds & screens",
      "Doors & hardware",
      "Light fixtures & switches",
      "Outlets & smoke detector",
    ],
  },
  {
    name: "Kitchen",
    items: [
      "Walls, ceiling & flooring",
      "Cabinets & drawers",
      "Countertops",
      "Sink, faucet & disposal",
      "Refrigerator",
      "Range / oven & hood",
      "Dishwasher",
      "Outlets & lighting",
    ],
  },
  {
    name: "Bedroom 1",
    items: [
      "Walls & ceiling",
      "Flooring / carpet",
      "Windows, blinds & screens",
      "Closet doors & shelving",
      "Doors & hardware",
      "Outlets, switches & smoke detector",
    ],
  },
  {
    name: "Bathroom 1",
    items: [
      "Walls, ceiling & flooring",
      "Toilet",
      "Sink, vanity & mirror",
      "Tub / shower & fixtures",
      "Exhaust fan",
      "Towel bars & accessories",
    ],
  },
  {
    name: "Laundry / Utilities",
    items: [
      "Washer & dryer hookups",
      "Water heater",
      "Furnace / HVAC & filter",
      "Electrical panel",
      "Utility sinks & drains",
      "Ventilation & lighting",
    ],
  },
];

let counter = 0;

export function uid(prefix = "id") {
  counter = (counter + 1) % 1e6;
  const rand =
    typeof crypto !== "undefined" && crypto.getRandomValues
      ? crypto.getRandomValues(new Uint32Array(1))[0].toString(36)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${rand}`;
}

export function todayISO(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function createItem(name = "") {
  return { id: uid("item"), name, condition: "", notes: "", cost: null, photos: [] };
}

export function createRoom(name = "New room", itemNames = []) {
  return { id: uid("room"), name, notes: "", photos: [], items: itemNames.map(createItem) };
}

export function createInspection(options = {}) {
  const template = options.template || DEFAULT_TEMPLATE;
  return {
    schemaVersion: SCHEMA_VERSION,
    id: uid("insp"),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    header: {
      address: "",
      unit: "",
      inspectionType: "move-in",
      date: options.date ?? todayISO(),
      inspector: "",
      tenants: "",
      utilities: "",
    },
    rooms: template.map((room) => createRoom(room.name, room.items)),
  };
}

export function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function touch(inspection) {
  inspection.updatedAt = new Date().toISOString();
  return inspection;
}

export function findRoom(inspection, roomId) {
  return inspection.rooms.find((r) => r.id === roomId) || null;
}

export function findItem(inspection, itemId) {
  for (const room of inspection.rooms) {
    const item = room.items.find((i) => i.id === itemId);
    if (item) return { room, item };
  }
  return null;
}

export function updateHeader(inspection, field, value) {
  if (!HEADER_FIELDS.includes(field)) throw new Error(`Unknown header field: ${field}`);
  if (field === "inspectionType" && !INSPECTION_TYPES.some((t) => t.value === value)) {
    throw new Error(`Unknown inspection type: ${value}`);
  }
  inspection.header[field] = String(value ?? "");
  return touch(inspection);
}

export function addRoom(inspection, name = "New room", itemNames = []) {
  const room = createRoom(String(name).trim() || "New room", itemNames);
  inspection.rooms.push(room);
  touch(inspection);
  return room;
}

export function renameRoom(inspection, roomId, name) {
  const room = findRoom(inspection, roomId);
  if (!room) return null;
  room.name = String(name ?? "");
  touch(inspection);
  return room;
}

export function removeRoom(inspection, roomId) {
  const index = inspection.rooms.findIndex((r) => r.id === roomId);
  if (index === -1) return null;
  const [removed] = inspection.rooms.splice(index, 1);
  touch(inspection);
  return removed;
}

export function moveRoom(inspection, roomId, direction) {
  const index = inspection.rooms.findIndex((r) => r.id === roomId);
  const target = index + (direction === "up" ? -1 : 1);
  if (index === -1 || target < 0 || target >= inspection.rooms.length) return false;
  const [room] = inspection.rooms.splice(index, 1);
  inspection.rooms.splice(target, 0, room);
  touch(inspection);
  return true;
}

export function addItem(inspection, roomId, name = "") {
  const room = findRoom(inspection, roomId);
  if (!room) return null;
  const item = createItem(String(name).trim());
  room.items.push(item);
  touch(inspection);
  return item;
}

export function renameItem(inspection, itemId, name) {
  const found = findItem(inspection, itemId);
  if (!found) return null;
  found.item.name = String(name ?? "");
  touch(inspection);
  return found.item;
}

export function removeItem(inspection, itemId) {
  const found = findItem(inspection, itemId);
  if (!found) return null;
  found.room.items = found.room.items.filter((i) => i.id !== itemId);
  touch(inspection);
  return found.item;
}

export function normalizeCondition(value) {
  if (value === "" || value == null) return "";
  const v = String(value).trim().toLowerCase();
  if (CONDITION_VALUES.includes(v)) return v;
  if (v === "needs repair" || v === "needs-repair" || v === "needs_repair") return "repair";
  if (v === "n/a" || v === "n.a." || v === "not applicable") return "na";
  return null;
}

export function setCondition(inspection, itemId, condition) {
  const found = findItem(inspection, itemId);
  if (!found) return null;
  const normalized = normalizeCondition(condition);
  if (normalized === null) throw new Error(`Unknown condition: ${condition}`);
  // Selecting the current rating again clears it.
  found.item.condition = found.item.condition === normalized ? "" : normalized;
  touch(inspection);
  return found.item;
}

export function parseCost(value) {
  if (value === "" || value == null) return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(/[$,\s]/g, ""));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

export function updateItem(inspection, itemId, patch = {}) {
  const found = findItem(inspection, itemId);
  if (!found) return null;
  if ("notes" in patch) found.item.notes = String(patch.notes ?? "");
  if ("cost" in patch) found.item.cost = parseCost(patch.cost);
  if ("name" in patch) found.item.name = String(patch.name ?? "");
  if ("condition" in patch) {
    const normalized = normalizeCondition(patch.condition);
    if (normalized === null) throw new Error(`Unknown condition: ${patch.condition}`);
    found.item.condition = normalized;
  }
  touch(inspection);
  return found.item;
}

export function updateRoomNotes(inspection, roomId, notes) {
  const room = findRoom(inspection, roomId);
  if (!room) return null;
  room.notes = String(notes ?? "");
  touch(inspection);
  return room;
}

export function attachPhoto(inspection, target, photo) {
  const record = {
    id: photo.id || uid("photo"),
    name: String(photo.name || "Photo"),
    width: photo.width || null,
    height: photo.height || null,
    addedAt: photo.addedAt || new Date().toISOString(),
  };
  if (target.itemId) {
    const found = findItem(inspection, target.itemId);
    if (!found) return null;
    found.item.photos.push(record);
  } else {
    const room = findRoom(inspection, target.roomId);
    if (!room) return null;
    room.photos.push(record);
  }
  touch(inspection);
  return record;
}

export function detachPhoto(inspection, photoId) {
  for (const room of inspection.rooms) {
    const before = room.photos.length;
    room.photos = room.photos.filter((p) => p.id !== photoId);
    if (room.photos.length !== before) {
      touch(inspection);
      return true;
    }
    for (const item of room.items) {
      const n = item.photos.length;
      item.photos = item.photos.filter((p) => p.id !== photoId);
      if (item.photos.length !== n) {
        touch(inspection);
        return true;
      }
    }
  }
  return false;
}

export function collectPhotoIds(inspection) {
  const ids = [];
  for (const room of inspection.rooms) {
    for (const p of room.photos) ids.push(p.id);
    for (const item of room.items) for (const p of item.photos) ids.push(p.id);
  }
  return ids;
}

export function isRated(item) {
  return CONDITION_VALUES.includes(item.condition);
}

export function isFlagged(item) {
  return item.condition === "repair";
}

export function summarize(inspection) {
  let total = 0;
  let rated = 0;
  let flagged = 0;
  let cost = 0;
  let photos = 0;
  const byCondition = { good: 0, fair: 0, repair: 0, na: 0 };
  for (const room of inspection.rooms) {
    photos += room.photos.length;
    for (const item of room.items) {
      total += 1;
      photos += item.photos.length;
      if (isRated(item)) {
        rated += 1;
        byCondition[item.condition] += 1;
      }
      if (isFlagged(item)) flagged += 1;
      if (typeof item.cost === "number") cost += item.cost;
    }
  }
  return {
    rooms: inspection.rooms.length,
    total,
    rated,
    unrated: total - rated,
    percent: total === 0 ? 0 : Math.round((rated / total) * 100),
    flagged,
    cost: Math.round(cost * 100) / 100,
    photos,
    byCondition,
  };
}

export function roomSummary(room) {
  const rated = room.items.filter(isRated).length;
  return {
    total: room.items.length,
    rated,
    flagged: room.items.filter(isFlagged).length,
    complete: room.items.length > 0 && rated === room.items.length,
  };
}

// Returns rooms (with only matching items) when flaggedOnly is true.
// Rooms are kept when they contain flagged items, or when the room itself has photos
// and no items match — room photos alone do not keep a room visible.
export function filterRooms(inspection, { flaggedOnly = false } = {}) {
  if (!flaggedOnly) return inspection.rooms.map((room) => ({ room, items: room.items }));
  return inspection.rooms
    .map((room) => ({ room, items: room.items.filter(isFlagged) }))
    .filter((entry) => entry.items.length > 0);
}

export function flaggedItems(inspection) {
  const out = [];
  for (const room of inspection.rooms) {
    for (const item of room.items) {
      if (isFlagged(item)) out.push({ room, item });
    }
  }
  return out;
}

export function formatMoney(amount, currency = "USD", locale = "en-US") {
  const n = typeof amount === "number" && Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(n);
  } catch {
    return `$${n.toFixed(2)}`;
  }
}

export function conditionLabel(value) {
  const found = CONDITIONS.find((c) => c.value === value);
  return found ? found.label : "Not rated";
}

export function inspectionTypeLabel(value) {
  const found = INSPECTION_TYPES.find((t) => t.value === value);
  return found ? found.label : value || "";
}

// ---------- Repair list export ----------

function csvCell(value) {
  let text = String(value);
  // Quoting alone doesn't stop spreadsheets from evaluating a formula.
  if (/^\s*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(text)) text = "'" + text;
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function repairItemsCsv(inspection) {
  const rows = [["Room", "Item", "Condition", "Notes", "Estimated repair cost", "Photo count"]];
  for (const { room, item } of flaggedItems(inspection)) {
    rows.push([
      room.name,
      item.name,
      conditionLabel(item.condition),
      item.notes,
      item.cost == null ? "" : item.cost.toFixed(2),
      item.photos.length,
    ]);
  }
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

// ---------- Read-only comparison of two exported inspections ----------

// Preserve the order of the first backup, then include names only in the second.
// Blank or repeated names never pair by position, even with equal counts.
function matchNames(before, after, onPair, onReview) {
  const groups = new Map();
  for (const [side, records] of [before, after].entries()) {
    for (const record of records) {
      const key = record.name.trim().toLowerCase();
      if (!groups.has(key)) groups.set(key, [[], []]);
      groups.get(key)[side].push(record);
    }
  }
  for (const [key, [left, right]] of groups) {
    if (key && left.length === 1 && right.length === 1) {
      onPair(left[0], right[0]);
    } else {
      onReview((left[0] ?? right[0]).name.trim(), left.length, right.length);
    }
  }
}

function conditionChange(before, after) {
  const scale = ["good", "fair", "repair"];
  const from = scale.indexOf(before);
  const to = scale.indexOf(after);
  if (from < 0 || to < 0) return "No score";
  if (from === to) return "Same";
  return to > from ? "Worse" : "Better";
}

export function compareInspections(before, after) {
  const rooms = [];
  const review = [];
  matchNames(before.rooms, after.rooms, (leftRoom, rightRoom) => {
    const room = leftRoom.name.trim();
    const items = [];
    matchNames(leftRoom.items, rightRoom.items, (left, right) => {
      items.push({ left, right, change: conditionChange(left.condition, right.condition) });
    }, (name, left, right) => {
      review.push({ room, item: name || "Unnamed item", left, right });
    });
    if (items.length) rooms.push({ room, items });
  }, (name, left, right) => {
    review.push({ room: name || "Unnamed room", left, right });
  });
  return { rooms, review };
}

// ---------- Backup export / import ----------

export function exportBackup(inspection, photos = {}) {
  const ids = new Set(collectPhotoIds(inspection));
  const included = {};
  for (const [id, data] of Object.entries(photos)) {
    if (ids.has(id)) included[id] = data;
  }
  return {
    app: APP_ID,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    inspection: clone(inspection),
    photos: included,
  };
}

function cleanPhotoMeta(list, errors, where) {
  if (list == null) return [];
  if (!Array.isArray(list)) {
    errors.push(`${where}: photos must be a list.`);
    return [];
  }
  return list
    .filter((p) => p && typeof p === "object" && typeof p.id === "string" && p.id)
    .map((p) => ({
      id: p.id,
      name: typeof p.name === "string" ? p.name : "Photo",
      width: Number.isFinite(p.width) ? p.width : null,
      height: Number.isFinite(p.height) ? p.height : null,
      addedAt: typeof p.addedAt === "string" ? p.addedAt : null,
    }));
}

// Validates and normalizes imported data. Accepts either a full backup
// ({ inspection, photos }) or a bare inspection object.
export function validateImport(data, { pruneMissingPhotos = true, fallbackRoomNames = true } = {}) {
  const errors = [];
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, errors: ["The file is not a checklist backup."] };
  }
  if (data.app && data.app !== APP_ID) {
    return { ok: false, errors: [`This backup belongs to a different app (${data.app}).`] };
  }
  const source = data.inspection && typeof data.inspection === "object" ? data.inspection : data;
  if (data.schemaVersion && Number(data.schemaVersion) > SCHEMA_VERSION) {
    errors.push("This backup was made by a newer version of the checklist.");
  }
  if (!Array.isArray(source.rooms)) {
    return { ok: false, errors: [...errors, "The backup has no rooms list."] };
  }

  const seen = new Set();
  const freshId = (candidate, prefix) => {
    if (typeof candidate === "string" && candidate && !seen.has(candidate)) {
      seen.add(candidate);
      return candidate;
    }
    const id = uid(prefix);
    seen.add(id);
    return id;
  };

  const headerSource = source.header && typeof source.header === "object" ? source.header : {};
  const header = {};
  for (const field of HEADER_FIELDS) {
    header[field] = typeof headerSource[field] === "string" ? headerSource[field] : "";
  }
  if (!INSPECTION_TYPES.some((t) => t.value === header.inspectionType)) header.inspectionType = "move-in";

  const rooms = source.rooms.map((roomSource, rIndex) => {
    if (!roomSource || typeof roomSource !== "object") {
      errors.push(`Room ${rIndex + 1} is not valid.`);
      return createRoom(`Room ${rIndex + 1}`);
    }
    const itemsSource = Array.isArray(roomSource.items) ? roomSource.items : [];
    const items = itemsSource
      .filter((i) => i && typeof i === "object")
      .map((itemSource) => {
        const condition = normalizeCondition(itemSource.condition);
        return {
          id: freshId(itemSource.id, "item"),
          name: typeof itemSource.name === "string" ? itemSource.name : "",
          condition: condition === null ? "" : condition,
          notes: typeof itemSource.notes === "string" ? itemSource.notes : "",
          cost: parseCost(itemSource.cost),
          photos: cleanPhotoMeta(itemSource.photos, errors, "Item"),
        };
      });
    return {
      id: freshId(roomSource.id, "room"),
      name: typeof roomSource.name === "string" ? roomSource.name : fallbackRoomNames ? `Room ${rIndex + 1}` : "",
      notes: typeof roomSource.notes === "string" ? roomSource.notes : "",
      photos: cleanPhotoMeta(roomSource.photos, errors, "Room"),
      items,
    };
  });

  const inspection = {
    schemaVersion: SCHEMA_VERSION,
    id: typeof source.id === "string" && source.id ? source.id : uid("insp"),
    createdAt: typeof source.createdAt === "string" ? source.createdAt : new Date().toISOString(),
    updatedAt: typeof source.updatedAt === "string" ? source.updatedAt : new Date().toISOString(),
    header,
    rooms,
  };

  const referenced = new Set(collectPhotoIds(inspection));
  const photos = {};
  const photoSource = data.photos && typeof data.photos === "object" ? data.photos : {};
  for (const [id, value] of Object.entries(photoSource)) {
    const dataUrl = typeof value === "string" ? value : value && typeof value.dataUrl === "string" ? value.dataUrl : "";
    if (referenced.has(id) && /^data:image\/(jpeg|png|webp|gif);base64,/.test(dataUrl)) {
      photos[id] = dataUrl;
    }
  }
  // Drop photo references whose image data is missing.
  // Backups embed photo data, so references without data are dropped. The copy
  // saved on this device keeps photo references only; the images live in IndexedDB.
  if (pruneMissingPhotos) {
    const prune = (list) => list.filter((p) => photos[p.id]);
    for (const room of inspection.rooms) {
      room.photos = prune(room.photos);
      for (const item of room.items) item.photos = prune(item.photos);
    }
  }

  if (errors.length) return { ok: false, errors };
  return { ok: true, inspection, photos, errors: [] };
}

export function parseBackupText(text, options) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: ["The file is not valid JSON."] };
  }
  return validateImport(data, options);
}

export function backupFilename(inspection, now = new Date()) {
  const slug = (inspection.header.address || "inspection")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "inspection";
  const unit = inspection.header.unit ? `-unit-${inspection.header.unit.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : "";
  return `turnover-${slug}${unit}-${inspection.header.inspectionType || "inspection"}-${todayISO(now)}.json`;
}

// Validates the inspection saved in localStorage, keeping photo references.
export function validateStoredDocument(doc) {
  return validateImport(doc, { pruneMissingPhotos: false });
}
