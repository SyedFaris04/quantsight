// Pure helpers for the Dashboard: every value is derived from API fields, never invented.

// Running accuracy of the recorded model vs always-UP, weighting each forecast
// date by how many of its forecasts have resolved.
export function cumulativeAccuracy(cohorts) {
  let rows = 0, model = 0, up = 0;
  const points = [];
  for (const cohort of cohorts || []) {
    const m = cohort.metrics;
    if (!m || !m.rows) continue;
    rows += m.rows;
    model += (m.rows * m.accuracy_pct) / 100;
    up += (m.rows * m.always_up_accuracy_pct) / 100;
    points.push({ date: cohort.date, rows, model: (100 * model) / rows, alwaysUp: (100 * up) / rows });
  }
  return points;
}

export function signalShares(kpis) {
  const counts = [["BUY", kpis?.buy_signals], ["SELL", kpis?.sell_signals], ["HOLD", kpis?.hold_signals]];
  const total = counts.reduce((sum, [, n]) => sum + (n || 0), 0);
  return counts.map(([key, n]) => ({ key, count: n || 0, share: total ? (100 * (n || 0)) / total : 0 }));
}

export function probabilityRange(rows) {
  const values = (rows || []).map((r) => r.overall_confidence).filter((v) => Number.isFinite(v));
  return values.length ? { min: Math.min(...values), max: Math.max(...values), count: values.length } : null;
}
