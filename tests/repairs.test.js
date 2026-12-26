import { test } from "node:test";
import assert from "node:assert/strict";
import { createInspection, repairItemsCsv } from "../src/state.js";

const header = "Room,Item,Condition,Notes,Estimated repair cost,Photo count\r\n";

function fixture() {
  return createInspection({
    template: [
      { name: "Kitchen", items: ["Tap", "Light"] },
      { name: "Hall", items: ["Wall", "Door"] },
    ],
  });
}

test("a checklist with no repairs produces just the CSV header", () => {
  assert.equal(repairItemsCsv(fixture()), header);
});

test("exports only repairs in checklist order, keeping zero and missing costs distinct", () => {
  const inspection = fixture();
  inspection.header.tenants = "Not for export";
  const [kitchen, hall] = inspection.rooms;
  kitchen.photos.push({ id: "room-photo" });
  Object.assign(kitchen.items[0], { condition: "good", cost: 300 });
  Object.assign(kitchen.items[1], { condition: "repair", cost: 0 });
  Object.assign(hall.items[0], { condition: "repair", photos: [{ id: "first" }, { id: "second" }] });
  Object.assign(hall.items[1], { condition: "fair", notes: "Not for export" });
  assert.equal(
    repairItemsCsv(inspection),
    header + "Kitchen,Light,Needs Repair,,0.00,0\r\nHall,Wall,Needs Repair,,,2\r\n"
  );
});

test("preserves Unicode, commas, quotes and multiline notes in a single record", () => {
  const inspection = fixture();
  const room = inspection.rooms[0];
  room.name = "주방, East";
  Object.assign(room.items[0], {
    name: 'Tap 6"',
    condition: "repair",
    notes: 'Leaks, "slowly"\r\nCheck again',
    cost: 1234.5,
  });
  assert.equal(
    repairItemsCsv(inspection),
    header + '"주방, East","Tap 6""",Needs Repair,"Leaks, ""slowly""\r\nCheck again",1234.50,0\r\n'
  );
});

test("formula-like text gets a literal prefix only in the export", () => {
  const inspection = fixture();
  const room = inspection.rooms[0];
  room.name = "@Hall";
  const item = room.items[0];
  Object.assign(item, { condition: "repair", name: "+Door", notes: " =1+1" });
  assert.equal(repairItemsCsv(inspection), header + "'@Hall,'+Door,Needs Repair,' =1+1,,0\r\n");
  assert.equal(item.notes, " =1+1");
});
