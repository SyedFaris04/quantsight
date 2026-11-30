// Training-history versions of the served models; the dashboard switch shows one.
export const TIMELINES = ["2015", "2005"];

export function parseTimeline(search) {
  const value = new URLSearchParams(search).get("timeline");
  return TIMELINES.includes(value) ? value : TIMELINES[0];
}

// How many served models' 2005-minus-2015 accuracy differences are clear (95% range excludes zero).
export function accuracyFinding(differences) {
  const ranges = Object.values(differences || {}).map((d) => d.accuracy?.interval_95).filter(Boolean);
  const better = ranges.filter(([lo]) => lo > 0).length;
  const worse = ranges.filter(([, hi]) => hi < 0).length;
  return { models: ranges.length, couldBeZero: ranges.length - better - worse, better, worse };
}
