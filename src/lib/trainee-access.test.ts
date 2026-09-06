import assert from "node:assert/strict";
import test from "node:test";

import { traineePlacementDatesForRole, traineePlacementState } from "./trainee-access.ts";

test("placement dates are cleared whenever an imported account is not a trainee", () => {
  assert.deepEqual(
    traineePlacementDatesForRole("teacher", "2026-05-01", "2026-09-30"),
    { endsOn: null, startsOn: null },
  );
  assert.deepEqual(
    traineePlacementDatesForRole("trainee", "2026-05-01", "2026-09-30"),
    { endsOn: "2026-09-30", startsOn: "2026-05-01" },
  );
});

test("trainee placement is active throughout its inclusive date range", () => {
  assert.equal(
    traineePlacementState({
      startsOn: "2026-05-01",
      endsOn: "2026-09-30",
      today: "2026-05-01",
    }),
    "active",
  );
  assert.equal(
    traineePlacementState({
      startsOn: "2026-05-01",
      endsOn: "2026-09-30",
      today: "2026-09-30",
    }),
    "active",
  );
});

test("trainee placement stops access outside its date range", () => {
  assert.equal(
    traineePlacementState({
      startsOn: "2026-05-01",
      endsOn: "2026-09-30",
      today: "2026-04-30",
    }),
    "not-started",
  );
  assert.equal(
    traineePlacementState({
      startsOn: "2026-05-01",
      endsOn: "2026-09-30",
      today: "2026-10-01",
    }),
    "ended",
  );
});

test("trainee placement rejects missing or reversed dates", () => {
  assert.equal(
    traineePlacementState({ startsOn: null, endsOn: "2026-09-30", today: "2026-06-01" }),
    "dates-required",
  );
  assert.equal(
    traineePlacementState({ startsOn: "2026-10-01", endsOn: "2026-09-30", today: "2026-06-01" }),
    "invalid-range",
  );
});
