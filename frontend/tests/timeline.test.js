import test from "node:test";
import assert from "node:assert/strict";
import { parseTimeline, TIMELINES } from "../src/lib/timeline.js";

test("a shared link keeps a valid timeline", () => {
  assert.equal(parseTimeline("?timeline=2005"), "2005");
  assert.equal(parseTimeline("?timeline=2015"), "2015");
});
test("unknown, empty or malformed values fall back to 2015", () => {
  for (const search of ["", "?timeline=1999", "?timeline=", "?other=1", "?timeline=2005x"])
    assert.equal(parseTimeline(search), "2015");
});
test("the switch offers both timelines, 2015 first", () => {
  assert.deepEqual(TIMELINES, ["2015", "2005"]);
});

import { accuracyFinding } from "../src/lib/timeline.js";

test("accuracy finding counts intervals that include zero, clearly better and clearly worse", () => {
  const differences = {
    a: { accuracy: { difference: 0.001, interval_95: [-0.002, 0.004] } },
    b: { accuracy: { difference: -0.014, interval_95: [-0.029, -0.001] } },
    c: { accuracy: { difference: 0.02, interval_95: [0.01, 0.03] } },
    d: { accuracy: { difference: 0, interval_95: [0, 0] } },
  };
  assert.deepEqual(accuracyFinding(differences), { models: 4, couldBeZero: 2, better: 1, worse: 1 });
  assert.deepEqual(accuracyFinding({}), { models: 0, couldBeZero: 0, better: 0, worse: 0 });
});
