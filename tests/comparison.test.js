import { test } from "node:test";
import assert from "node:assert/strict";
import { compareInspections, parseBackupText } from "../src/state.js";

function backup(...rooms) {
  const result = parseBackupText(JSON.stringify({ inspection: { rooms } }), { fallbackRoomNames: false });
  assert.equal(result.ok, true);
  return result.inspection;
}

function room(name, ...rows) {
  return { name, items: rows.map(([name, condition, notes]) => ({ name, condition, notes })) };
}

test("compare by trimmed room and item names, independent of order and generated IDs", () => {
  const before = backup(room("Hall", ["Door", "fair", "Nicks"], ["Floor", "good"]), room("Bath", ["Tap", "good"]));
  const after = backup(room("Bath", ["Tap", "good"]), room(" HALL ", [" floor ", "fair"], ["DOOR", "good", "Painted"]));
  const inputs = JSON.stringify([before, after]);
  const { rooms, review } = compareInspections(before, after);
  assert.deepEqual(review, []);
  assert.deepEqual(rooms.map((r) => r.room), ["Hall", "Bath"]);
  assert.deepEqual(rooms.flatMap((r) => r.items.map((row) => row.change)), ["Better", "Worse", "Same"]);
  const door = rooms[0].items[0];
  assert.equal(door.left.notes, "Nicks");
  assert.equal(door.right.notes, "Painted");
  assert.notEqual(door.left.id, door.right.id);
  assert.equal(JSON.stringify([before, after]), inputs);
});

test("duplicate rooms and one-sided rooms never create declines", () => {
  const first = room("Bedroom", ["Door", "good"]);
  const second = room(" bedroom ", ["Door", "repair"]);
  const before = backup(first, second, room("Entry"));
  const after = backup(second, first, room("Patio"));
  assert.deepEqual(compareInspections(before, after), {
    rooms: [],
    review: [
      { room: "Bedroom", left: 2, right: 2 },
      { room: "Entry", left: 1, right: 0 },
      { room: "Patio", left: 0, right: 1 },
    ],
  });
});

test("review blank, missing and duplicated items on either side without hiding unique siblings", () => {
  const before = backup(room("Hall", ["Door"], ["Door"], [""], ["Sink"], ["Light", "fair"]));
  const after = backup(room("Hall", ["door"], [" "], ["Wall"], ["WALL"], ["Light", "repair"]));
  const { rooms, review } = compareInspections(before, after);
  assert.deepEqual(review.map(({ item, left, right }) => [item, left, right]), [
    ["Door", 2, 1], ["Unnamed item", 1, 1], ["Sink", 1, 0], ["Wall", 0, 2],
  ]);
  assert.deepEqual(rooms[0].items.map((row) => row.change), ["Worse"]);
});

test("a missing room name cannot match a generated fallback or another blank", () => {
  const before = backup(room(undefined, ["Tap", "good"]));
  const after = backup(room("Room 1", ["Tap", "repair"]), room(" ", ["Tap", "repair"]));
  const { rooms, review } = compareInspections(before, after);
  assert.deepEqual(rooms, []);
  assert.deepEqual(review[0], { room: "Unnamed room", left: 1, right: 1 });
  assert.equal(parseBackupText('{"rooms":[{}]}').inspection.rooms[0].name, "Room 1");
});

test("only ordered ratings can improve or decline, including names that resemble object keys", () => {
  const before = backup(room("__proto__", ["constructor", "na"], ["B", ""], ["C", "good"], ["D", "repair"]));
  const after = backup(room("__proto__", ["constructor", "repair"], ["B", "fair"], ["C", "na"], ["D", "fair"]));
  const { rooms } = compareInspections(before, after);
  assert.deepEqual(rooms[0].items.map((row) => row.change), ["No score", "No score", "No score", "Better"]);
  assert.deepEqual(compareInspections(backup(), backup()), { rooms: [], review: [] });
});
