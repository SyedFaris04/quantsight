import test from "node:test";
import assert from "node:assert/strict";
import { cumulativeAccuracy, signalShares, probabilityRange } from "../src/lib/dashboard.js";

test("cumulative accuracy weights each forecast date by its resolved rows", () => {
  const cohorts = [
    { date: "2026-10-01", resolved: 40, metrics: { rows: 40, accuracy_pct: 50, always_up_accuracy_pct: 60 } },
    { date: "2026-10-02", resolved: 0, metrics: null },
    { date: "2026-10-03", resolved: 10, metrics: { rows: 10, accuracy_pct: 100, always_up_accuracy_pct: 0 } },
  ];
  assert.deepEqual(cumulativeAccuracy(cohorts), [
    { date: "2026-10-01", rows: 40, model: 50, alwaysUp: 60 },
    { date: "2026-10-03", rows: 50, model: 60, alwaysUp: 48 },
  ]);
  assert.deepEqual(cumulativeAccuracy(undefined), []);
});

test("signal shares come from the counts and never divide by zero", () => {
  assert.deepEqual(signalShares({ buy_signals: 18, sell_signals: 6, hold_signals: 20 }).map((s) => [s.key, s.count]),
    [["BUY", 18], ["SELL", 6], ["HOLD", 20]]);
  assert.equal(signalShares({ buy_signals: 1, sell_signals: 1, hold_signals: 2 })[2].share, 50);
  assert.deepEqual(signalShares({}).map((s) => s.share), [0, 0, 0]);
});

test("probability range ignores missing values", () => {
  assert.deepEqual(probabilityRange([{ overall_confidence: 53.1 }, { overall_confidence: null }, { overall_confidence: 47.9 }]),
    { min: 47.9, max: 53.1, count: 2 });
  assert.equal(probabilityRange([]), null);
});
