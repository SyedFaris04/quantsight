import { useState } from "react";
import { Link } from "react-router-dom";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useApi } from "../hooks/useApi";
import { companyName } from "../data/companyNames";
import { cumulativeAccuracy, probabilityRange, signalShares } from "../lib/dashboard";
import { Failure, Signal, Waiting, pct } from "./finance";

// Line colours readable on both the dark and light surfaces (>= 3:1); the
// baseline is a dashed neutral so it never competes with the model line.
const MODEL_LINE = "#4F86E4";
const BASELINE_LINE = "#8E9198";
const tooltipStyle = { background: "rgb(var(--gray-900))", border: "1px solid rgb(var(--gray-700))", borderRadius: 6, fontSize: 12, color: "rgb(var(--gray-100))" };
const SEGMENT = { BUY: "bg-green-500", SELL: "bg-red-500", HOLD: "bg-amber-500" };

function Panel({ id, title, children, action }) {
  return (
    <section className="card flex flex-col" aria-labelledby={id}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={id} className="text-sm font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function SignalDistribution({ api }) {
  const { data, loading, error, refetch, isSlow } = api;
  const kpis = data?.kpis;
  const shares = signalShares(kpis);
  return (
    <Panel id="signal-distribution" title="Signal distribution">
      {loading ? <Waiting isSlow={isSlow} label="Loading saved votes…" /> : error ? <Failure message={error} retry={refetch} /> : !kpis ? (
        <p className="py-4 text-sm text-gray-400">Vote counts are unavailable in this backend version.</p>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-3 gap-3">
            {shares.map((s) => (
              <div key={s.key}>
                <dt><Signal value={s.key} className="text-xs" /></dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums">{s.count}</dd>
                <dd className="text-xs text-gray-400 tabular-nums">{s.share.toFixed(0)}%</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex h-2 gap-0.5" aria-hidden="true">
            {shares.filter((s) => s.count).map((s) => <span key={s.key} className={`${SEGMENT[s.key]} rounded-sm`} style={{ width: `${s.share}%` }} />)}
          </div>
          <p className="mt-4 text-sm">
            All four models agree on <span className="font-semibold tabular-nums">{kpis.strong_agreement}</span> of {kpis.total_tickers} instruments.
          </p>
          <p className="mt-1 text-xs text-gray-400">Agreement is not accuracy.</p>
        </>
      )}
    </Panel>
  );
}

export function AverageProbability({ api }) {
  const { data, loading, error, refetch, isSlow } = api;
  const rows = data?.instruments || [];
  const range = probabilityRange(rows);
  const low = 35, high = 65;
  const at = (v) => `${((Math.min(Math.max(v, low), high) - low) / (high - low)) * 100}%`;
  return (
    <Panel id="average-probability" title="Average P(up)">
      {loading ? <Waiting isSlow={isSlow} label="Loading saved probabilities…" /> : error ? <Failure message={error} retry={refetch} /> : !range ? (
        <p className="py-4 text-sm text-gray-400">No saved probabilities in this snapshot.</p>
      ) : (
        <>
          <p className="mt-4 text-3xl font-semibold tabular-nums">{pct(data.kpis?.avg_confidence)}</p>
          <p className="mt-1 text-xs text-gray-400">
            Mean of the four models&apos; P(up) across {range.count} instruments
          </p>
          <div className="mt-5" role="img"
            aria-label={`Each instrument's mean P(up), from ${pct(range.min)} to ${pct(range.max)}, on a 35% to 65% scale with 50% marked`}>
            <div className="relative h-6">
              <span className="absolute inset-x-0 top-3 h-px bg-gray-700" />
              <span className="absolute top-0 h-6 w-px bg-gray-500" style={{ left: at(50) }} />
              {rows.filter((r) => Number.isFinite(r.overall_confidence)).map((r) => (
                <span key={r.ticker} title={`${r.ticker} ${pct(r.overall_confidence)}`}
                  className="absolute top-[9px] h-2 w-2 -ml-1 rounded-full bg-indigo-500/70" style={{ left: at(r.overall_confidence) }} />
              ))}
            </div>
            <div className="flex justify-between text-[11px] text-gray-400 tabular-nums">
              <span>35%</span><span>50%</span><span>65%</span>
            </div>
          </div>
          <p className="mt-3 text-xs text-gray-400">
            Range {pct(range.min)} to {pct(range.max)}. Values near 50% mean the models lean only slightly; P(up) is not accuracy.
          </p>
        </>
      )}
    </Panel>
  );
}

// Running accuracy of the recorded model vs always-UP, from per-date cohorts.
export function AccuracyTrend({ cohorts, height = "h-40" }) {
  const points = cumulativeAccuracy(cohorts);
  if (points.length < 2) return null;
  return (
    <div className={`mt-3 ${height}`} role="img" aria-label="Running accuracy of the live model and of always predicting UP, by forecast date">
      <ResponsiveContainer>
        <LineChart data={points} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="date" hide />
          <YAxis domain={["auto", "auto"]} tickFormatter={(v) => `${Math.round(v)}%`} tickLine={false} axisLine={false} width={36} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v) => pct(v)} />
          <Line isAnimationActive={false} dataKey="model" name="Model" stroke={MODEL_LINE} strokeWidth={2} dot={false} />
          <Line isAnimationActive={false} dataKey="alwaysUp" name="Always UP" stroke={BASELINE_LINE} strokeDasharray="4 3" dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ForwardEvidence() {
  const { data, loading, error, refetch, isSlow } = useApi("/live-track-record?days=90");
  const evidence = data?.evidence;
  const m = evidence?.metrics;
  return (
    <Panel id="forward-evidence" title="Live accuracy vs always-UP"
      action={<Link to="/track-record" className="text-xs text-indigo-300 hover:text-indigo-200">Forward results →</Link>}>
      <p className="mt-1 text-xs text-gray-400">Recorded before outcomes · last 90 days · live models</p>
      {loading ? <Waiting isSlow={isSlow} label="Loading the forward record…" /> : error ? <Failure message={error} retry={refetch} /> : !m?.rows ? (
        <p className="py-4 text-sm text-gray-400">No forecasts have resolved in this window yet.</p>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-3 gap-3">
            <div><dt className="text-xs text-gray-400">Model</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{pct(m.accuracy_pct)}</dd></div>
            <div><dt className="text-xs text-gray-400">Always UP</dt><dd className="mt-1 text-2xl font-semibold tabular-nums text-gray-300">{pct(m.always_up_accuracy_pct)}</dd></div>
            <div><dt className="text-xs text-gray-400">Difference</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums">{m.accuracy_difference_pp >= 0 ? "+" : "−"}{Math.abs(m.accuracy_difference_pp).toFixed(1)}<span className="text-sm font-normal text-gray-400"> pts</span></dd></div>
          </dl>
          <AccuracyTrend cohorts={evidence?.cohorts} height="h-28" />
          <p className="mt-2 text-xs text-gray-400">
            {m.rows.toLocaleString()} resolved forecasts on {evidence.resolved_forecast_dates} dates · {data.total_pending} pending.{" "}
            {evidence.intervals?.available
              ? "See Forward results for uncertainty intervals."
              : `Too few dates for an uncertainty interval yet (needs ${evidence.intervals?.minimum_resolved_forecast_dates ?? 60}).`}
            {evidence.mixed_versions ? " Includes more than one model version." : ""}
          </p>
        </>
      )}
    </Panel>
  );
}

export function TopVotes({ api }) {
  const { data, loading, error, refetch, isSlow } = api;
  const top = data?.top_opportunities || [];
  return (
    <section className="card" aria-labelledby="top-votes-title">
      <h2 id="top-votes-title" className="text-sm font-semibold">Strongest BUY votes</h2>
      <p className="mt-1 text-xs text-gray-400">Historical snapshot, ranked by agreement then P(up). Not recommendations.</p>
      {loading ? <Waiting isSlow={isSlow} label="Loading…" /> : error ? <Failure message={error} retry={refetch} /> : !top.length ? (
        <p className="py-4 text-sm text-gray-400">No BUY votes in this snapshot.</p>
      ) : (
        <div className="overflow-x-auto mt-3">
        <table className="data-table">
          <thead><tr><th scope="col">Instrument</th><th scope="col" className="!text-right">P(up)</th><th scope="col">Agreement</th></tr></thead>
          <tbody>
            {top.map((r) => (
              <tr key={r.ticker}>
                <th scope="row" className="text-left">
                  <Link to={`/detail/${r.ticker}`} className="font-mono font-medium text-white hover:text-indigo-300">{r.ticker}</Link>
                  <span className="block text-xs font-normal text-gray-400 truncate max-w-[9rem]">{companyName(r.ticker)}</span>
                </th>
                <td className="text-right">{pct(r.confidence)}</td>
                <td>{r.agreement_level}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </section>
  );
}

const money = (v) => `$${(v / 1000).toFixed(0)}k`;
const ratio = (v) => (Number.isFinite(v) ? `${(v * 100).toFixed(2)}%` : "—");
const fixed2 = (v) => (Number.isFinite(v) ? v.toFixed(2) : "—");

export function HistoricalPerformance({ api, timeline }) {
  const { data: dashboard, loading, error, refetch, isSlow } = api;
  const data = dashboard?.backtest;
  return (
    <section className="card" aria-labelledby="performance-title">
      <div className="flex flex-wrap justify-between items-baseline gap-3">
        <h2 id="performance-title" className="text-lg font-semibold">Historical performance</h2>
        <Link to="/backtesting" className="text-sm text-indigo-300 hover:text-indigo-200">Full backtest →</Link>
      </div>
      {loading ? <Waiting isSlow={isSlow} label="Loading saved backtest…" /> : error ? <Failure message={error} retry={refetch} /> : !data ? (
        <p className="mt-4 text-sm text-gray-400">Backtest for this training history is unavailable.</p>
      ) : (
        <>
          <p className="mt-1 text-xs text-gray-400">
            {data.evaluation.start} to {data.evaluation.end} · {data.evaluation.sessions} sessions · net of costs · four served models averaged, trained from {timeline}
          </p>
          <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            {data.curve?.length > 1 ? (
              <div>
                <h3 className="text-xs text-gray-400">Growth of $100,000</h3>
                <div className="mt-2 h-56" role="img" aria-label={`Simulated value of $100,000 for the model ensemble and SPY from ${data.evaluation.start} to ${data.evaluation.end}`}>
                  <ResponsiveContainer>
                    <LineChart data={data.curve} margin={{ top: 4, right: 8, bottom: 0, left: -8 }}>
                      <CartesianGrid vertical={false} />
                      <XAxis dataKey="date" tickFormatter={(d) => d.slice(0, 7)} minTickGap={40} tickLine={false} />
                      <YAxis tickFormatter={money} domain={["auto", "auto"]} tickLine={false} axisLine={false} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v) => `$${Math.round(v).toLocaleString()}`} />
                      <Legend />
                      <Line isAnimationActive={false} dataKey="ensemble" name="Model ensemble" stroke={MODEL_LINE} strokeWidth={2} dot={false} />
                      <Line isAnimationActive={false} dataKey="spy" name="SPY benchmark" stroke={BASELINE_LINE} strokeDasharray="5 3" strokeWidth={1.5} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : <div />}
            <div>
              <table className="data-table">
                <caption className="sr-only">Historical ensemble and SPY results on the same dates</caption>
                <thead><tr><th scope="col">Metric</th><th scope="col" className="!text-right">Model ensemble</th><th scope="col" className="!text-right">SPY benchmark</th></tr></thead>
                <tbody>
                  {[["Net return", "total_return", ratio], ["Sharpe", "sharpe", fixed2], ["Max. drawdown", "max_drawdown", ratio]].map(([label, key, fmt]) => (
                    <tr key={key}>
                      <th scope="row" className="text-left font-medium">{label}</th>
                      <td className="text-right">{fmt(data.ensemble[key])}</td>
                      <td className="text-right text-gray-300">{fmt(data.spy[key])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs leading-relaxed text-gray-400">
                Sharpe measures return relative to volatility; drawdown is the largest peak-to-trough loss. A higher return alone does not mean a better strategy.
              </p>
              <p className="mt-2 text-xs text-gray-400">
                Costs: {data.config.commission_bps} bps commission + {data.config.slippage_bps} bps slippage per side. Risk-free rate: {ratio(data.config.annual_risk_free_rate)}.
              </p>
              <p className="mt-2 text-xs text-amber-300">Exploratory simulation on reused historical data; not an independent test or a live result.</p>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export function NewsArchive() {
  const [open, setOpen] = useState(false);
  return (
    <section className="card" aria-labelledby="archive-title">
      <h2 id="archive-title">
        <button className="w-full flex justify-between gap-4 text-left text-sm font-medium" aria-expanded={open}
          aria-controls="archive-content" onClick={() => setOpen((v) => !v)}>
          Saved news archive
          <span aria-hidden="true">{open ? "−" : "+"}</span>
        </button>
      </h2>
      <p className="mt-2 text-xs text-gray-400">
        VADER language scores on the saved GDELT headlines. Not a model output; the same for both training histories.
      </p>
      <div id="archive-content">{open && <ArchiveBody />}</div>
    </section>
  );
}

function ArchiveBody() {
  const { data, loading, error, refetch } = useApi("/market-sentiment");
  if (loading) return <p role="status" className="mt-4 text-sm text-gray-400">Loading saved news…</p>;
  if (error) return <Failure message={error} retry={refetch} />;
  if (!data?.article_count) return <p className="mt-4 text-sm text-gray-400">No dated headlines are available to score.</p>;
  return (
    <div className="mt-4 border-t border-gray-800 pt-4 text-sm">
      <p>Archive: {data.window_start || "Unknown"} to {data.window_end || "Unknown"}</p>
      <p className="mt-1 text-xs text-gray-400">
        Latest article: {data.age_days == null ? "age unavailable" : `${data.age_days} days old`}. This is not a live news feed.
      </p>
      <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2">
        {[["Headlines", data.article_count.toLocaleString()], ["Positive", pct(data.positive_pct)],
          ["Neutral", pct(data.neutral_pct)], ["Negative", pct(data.negative_pct)]].map(([k, v]) => (
          <div key={k}><dt className="text-xs text-gray-400">{k}</dt><dd className="font-medium tabular-nums">{v}</dd></div>
        ))}
      </dl>
      <details className="mt-3 text-xs">
        <summary>Daily sentiment values</summary>
        <div className="max-h-48 overflow-auto mt-3">
          <table className="data-table">
            <thead><tr><th scope="col">Article date</th><th scope="col" className="!text-right">Mean VADER score</th></tr></thead>
            <tbody>{data.trend?.map((r) => <tr key={r.date}><td>{r.date}</td><td className="text-right">{r.avg_compound.toFixed(3)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
