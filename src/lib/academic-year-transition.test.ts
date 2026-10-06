import assert from "node:assert/strict";
import test from "node:test";

import { assertPreparedNextYear } from "./academic-year-transition.ts";

test("only an inactive next year can receive promoted students", () => {
  assert.doesNotThrow(() => assertPreparedNextYear(
    { buddhistYear: 2569, isActive: true },
    { buddhistYear: 2570, isActive: false },
  ));
  assert.throws(() => assertPreparedNextYear(
    { buddhistYear: 2569, isActive: true },
    { buddhistYear: 2571, isActive: false },
  ), /TARGET_YEAR_NOT_PREPARED_NEXT_YEAR/);
  assert.throws(() => assertPreparedNextYear(
    { buddhistYear: 2569, isActive: true },
    { buddhistYear: 2570, isActive: true },
  ), /TARGET_YEAR_NOT_PREPARED_NEXT_YEAR/);
});

test("a historical source year cannot start a transition", () => {
  assert.throws(() => assertPreparedNextYear(
    { buddhistYear: 2568, isActive: false },
    { buddhistYear: 2569, isActive: false },
  ), /TARGET_YEAR_NOT_PREPARED_NEXT_YEAR/);
});
