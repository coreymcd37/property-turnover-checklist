import { test } from "node:test";
import assert from "node:assert/strict";

import {
  createInspection,
  addRoom,
  renameRoom,
  removeRoom,
  moveRoom,
  addItem,
  removeItem,
  setCondition,
  updateItem,
  updateHeader,
  summarize,
  filterRooms,
  flaggedItems,
  exportBackup,
  validateImport,
  parseBackupText,
  backupFilename,
  validateStoredDocument,
  attachPhoto,
  detachPhoto,
  collectPhotoIds,
  parseCost,
  DEFAULT_TEMPLATE,
} from "../src/state.js";

function fresh() {
  return createInspection({ date: "2026-06-01" });
}

test("new inspection is preloaded with the practical default rooms", () => {
  const insp = fresh();
  assert.deepEqual(
    insp.rooms.map((r) => r.name),
    ["Exterior & Entry", "Living Area", "Kitchen", "Bedroom 1", "Bathroom 1", "Laundry / Utilities"]
  );
  assert.equal(insp.rooms.length, DEFAULT_TEMPLATE.length);
  assert.ok(insp.rooms.every((r) => r.items.length >= 5));
  assert.equal(insp.header.inspectionType, "move-in");
  assert.equal(insp.header.date, "2026-06-01");
});

test("rooms can be added, renamed, reordered, and removed", () => {
  const insp = fresh();
  const room = addRoom(insp, "  Garage  ", ["Garage door", "Floor"]);
  assert.equal(room.name, "Garage");
  assert.equal(room.items.length, 2);
  renameRoom(insp, room.id, "Detached garage");
  assert.equal(insp.rooms.at(-1).name, "Detached garage");
  assert.equal(moveRoom(insp, room.id, "up"), true);
  assert.equal(insp.rooms.at(-2).name, "Detached garage");
  assert.equal(moveRoom(insp, insp.rooms[0].id, "up"), false);
  const removed = removeRoom(insp, room.id);
  assert.equal(removed.name, "Detached garage");
  assert.equal(insp.rooms.length, 6);
  assert.equal(removeRoom(insp, "missing"), null);
});

test("items can be added and removed, and ratings toggle off when reselected", () => {
  const insp = fresh();
  const room = insp.rooms[1];
  const item = addItem(insp, room.id, "Ceiling fan");
  assert.equal(room.items.at(-1).name, "Ceiling fan");
  setCondition(insp, item.id, "fair");
  assert.equal(item.condition, "fair");
  setCondition(insp, item.id, "Needs Repair");
  assert.equal(item.condition, "repair");
  setCondition(insp, item.id, "repair");
  assert.equal(item.condition, "");
  assert.throws(() => setCondition(insp, item.id, "broken"));
  removeItem(insp, item.id);
  assert.ok(!room.items.some((i) => i.id === item.id));
});

test("header updates validate inspection type", () => {
  const insp = fresh();
  updateHeader(insp, "address", "12 Oak St");
  updateHeader(insp, "inspectionType", "move-out");
  assert.equal(insp.header.address, "12 Oak St");
  assert.equal(insp.header.inspectionType, "move-out");
  assert.throws(() => updateHeader(insp, "inspectionType", "lease"));
  assert.throws(() => updateHeader(insp, "nope", "x"));
});

test("repair costs are parsed and invalid costs are dropped", () => {
  assert.equal(parseCost("45"), 45);
  assert.equal(parseCost("$1,200.505"), 1200.51);
  assert.equal(parseCost(""), null);
  assert.equal(parseCost("-3"), null);
  assert.equal(parseCost("abc"), null);
});

test("summary calculates completion, flagged count, and total repair cost", () => {
  const insp = fresh();
  const items = insp.rooms.flatMap((r) => r.items);
  const total = items.length;
  updateItem(insp, items[0].id, { condition: "good" });
  updateItem(insp, items[1].id, { condition: "na" });
  updateItem(insp, items[2].id, { condition: "repair", cost: "120" });
  updateItem(insp, items[3].id, { condition: "repair", cost: 80.5 });
  updateItem(insp, items[4].id, { condition: "fair", cost: "10" });

  const s = summarize(insp);
  assert.equal(s.total, total);
  assert.equal(s.rated, 5);
  assert.equal(s.unrated, total - 5);
  assert.equal(s.percent, Math.round((5 / total) * 100));
  assert.equal(s.flagged, 2);
  assert.equal(s.cost, 210.5);
  assert.deepEqual(s.byCondition, { good: 1, fair: 1, repair: 2, na: 1 });
});

test("summary of an inspection with no items is 0%", () => {
  const insp = createInspection({ template: [] });
  const s = summarize(insp);
  assert.equal(s.total, 0);
  assert.equal(s.percent, 0);
  assert.equal(s.cost, 0);
});

test("flagged filter returns only rooms and items marked Needs Repair", () => {
  const insp = fresh();
  const kitchen = insp.rooms.find((r) => r.name === "Kitchen");
  const living = insp.rooms.find((r) => r.name === "Living Area");
  updateItem(insp, kitchen.items[0].id, { condition: "repair" });
  updateItem(insp, kitchen.items[1].id, { condition: "good" });
  updateItem(insp, living.items[2].id, { condition: "fair" });

  assert.equal(filterRooms(insp).length, insp.rooms.length);
  const filtered = filterRooms(insp, { flaggedOnly: true });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].room.name, "Kitchen");
  assert.equal(filtered[0].items.length, 1);
  assert.equal(filtered[0].items[0].id, kitchen.items[0].id);
  assert.equal(flaggedItems(insp).length, 1);
});

test("photos attach to rooms and items and can be detached", () => {
  const insp = fresh();
  const room = insp.rooms[0];
  const item = room.items[0];
  attachPhoto(insp, { roomId: room.id }, { id: "photo_a" });
  attachPhoto(insp, { itemId: item.id }, { id: "photo_b" });
  assert.deepEqual(collectPhotoIds(insp), ["photo_a", "photo_b"]);
  assert.equal(summarize(insp).photos, 2);
  assert.equal(detachPhoto(insp, "photo_a"), true);
  assert.deepEqual(collectPhotoIds(insp), ["photo_b"]);
  assert.equal(detachPhoto(insp, "missing"), false);
});

test("JSON export/import round-trips metadata, checklist state, and photos", () => {
  const insp = fresh();
  updateHeader(insp, "address", "418 Alder Court");
  updateHeader(insp, "unit", "2B");
  updateHeader(insp, "inspectionType", "move-out");
  updateHeader(insp, "tenants", "Sam Rivera");
  updateHeader(insp, "utilities", "Electric 48213 kWh; 2 keys returned");
  const item = insp.rooms[2].items[5];
  updateItem(insp, item.id, { condition: "repair", notes: "Burner will not ignite", cost: 85 });
  attachPhoto(insp, { itemId: item.id }, { id: "photo_1", name: "burner.jpg", width: 800, height: 600 });
  const custom = addRoom(insp, "Patio");
  addItem(insp, custom.id, "Sliding door");

  const dataUrl = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA==";
  const backup = exportBackup(insp, { photo_1: dataUrl, photo_unused: dataUrl });
  assert.equal(backup.app, "property-turnover-checklist");
  assert.deepEqual(Object.keys(backup.photos), ["photo_1"]);

  const result = parseBackupText(JSON.stringify(backup));
  assert.equal(result.ok, true);
  assert.deepEqual(result.inspection.header, insp.header);
  assert.deepEqual(
    result.inspection.rooms.map((r) => [r.name, r.items.map((i) => [i.name, i.condition, i.notes, i.cost])]),
    insp.rooms.map((r) => [r.name, r.items.map((i) => [i.name, i.condition, i.notes, i.cost])])
  );
  assert.equal(result.photos.photo_1, dataUrl);
  assert.deepEqual(summarize(result.inspection), summarize(insp));
});

test("import validation rejects bad files and normalizes odd values", () => {
  assert.equal(parseBackupText("not json").ok, false);
  assert.equal(validateImport(null).ok, false);
  assert.equal(validateImport({ hello: "world" }).ok, false);
  assert.equal(validateImport({ app: "other-app", inspection: { rooms: [] } }).ok, false);
  assert.equal(validateImport({ schemaVersion: 99, inspection: { rooms: [] } }).ok, false);

  const result = validateImport({
    inspection: {
      header: { inspectionType: "weird", address: 42 },
      rooms: [
        {
          id: "dup",
          name: "Kitchen",
          items: [
            { id: "dup", name: "Sink", condition: "N/A", cost: "-5", photos: [{ id: "gone" }] },
            { name: "Oven", condition: "needs repair", cost: "12.345" },
            "junk",
          ],
        },
      ],
    },
    photos: { gone: "https://example.com/not-embedded.png" },
  });
  assert.equal(result.ok, true);
  const [room] = result.inspection.rooms;
  assert.equal(result.inspection.header.inspectionType, "move-in");
  assert.equal(result.inspection.header.address, "");
  assert.equal(room.items.length, 2);
  assert.equal(room.items[0].condition, "na");
  assert.equal(room.items[0].cost, null);
  assert.deepEqual(room.items[0].photos, []);
  assert.equal(room.items[1].condition, "repair");
  assert.equal(room.items[1].cost, 12.35);
  assert.notEqual(room.id, room.items[0].id);
});

test("backup filename is descriptive and filesystem-safe", () => {
  const insp = fresh();
  updateHeader(insp, "address", "418 Alder Court!");
  updateHeader(insp, "unit", "2B");
  updateHeader(insp, "inspectionType", "move-out");
  assert.equal(
    backupFilename(insp, new Date(2026, 5, 12)),
    "turnover-418-alder-court-unit-2b-move-out-2026-06-12.json"
  );
});

test("stored local document keeps photo references whose images live in IndexedDB", () => {
  const insp = fresh();
  attachPhoto(insp, { itemId: insp.rooms[0].items[0].id }, { id: "photo_local" });
  const stored = JSON.parse(JSON.stringify(insp));
  const local = validateStoredDocument(stored);
  assert.equal(local.ok, true);
  assert.deepEqual(collectPhotoIds(local.inspection), ["photo_local"]);
  const imported = validateImport(stored);
  assert.deepEqual(collectPhotoIds(imported.inspection), []);
});
