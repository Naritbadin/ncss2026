import assert from "node:assert/strict";
import test from "node:test";

import { compareClassroomOrder, sortClassrooms } from "./classroom-order.ts";

test("classrooms use education level then numeric room order", () => {
  const input = [
    { classLevel: "ม.4", id: 42, name: "ม.4/2", room: 2 },
    { classLevel: "ม.1", id: 13, name: "ม.1/3", room: 3 },
    { classLevel: "ม.6", id: 61, name: "ม.6/1", room: 1 },
    { classLevel: "ม.1", id: 11, name: "ม.1/1", room: 1 },
    { classLevel: "ม.2", id: 21, name: "ม.2/1", room: 1 },
    { classLevel: "ม.1", id: 12, name: "ม.1/2", room: 2 },
  ];

  assert.deepEqual(sortClassrooms(input).map((item) => item.id), [11, 12, 13, 21, 42, 61]);
  assert.deepEqual(input.map((item) => item.id), [42, 13, 61, 11, 21, 12]);
});

test("unknown levels remain deterministic after known education levels", () => {
  const input = [
    { classLevel: "หลักสูตรพิเศษ", name: "พิเศษ/10", room: 10 },
    { classLevel: "ม.6", name: "ม.6/1", room: 1 },
    { classLevel: "หลักสูตรพิเศษ", name: "พิเศษ/2", room: 2 },
  ];

  assert.deepEqual([...input].sort(compareClassroomOrder).map((item) => item.name), ["ม.6/1", "พิเศษ/2", "พิเศษ/10"]);
});
