/**
 * frontend/src/pages/Detail.jsx
 * Stock Detail page — price chart with signal overlay + AI copilot + news
 */

import { useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ComposedChart, Line, Scatter, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import { useApi } from "../hooks/useApi";
import { companyName } from "../data/companyNames";
import CandlestickChart from "../components/CandlestickChart";
import FeatureAttribution from "../components/FeatureAttribution";
import { savedProbabilityUp } from "../data/probability";

// ── Constants ──────────────────────────────────────────────────────────────────

const MODEL_META = {
  xgb_finance    : { label: "XGBoost Finance",    color: "#3b82f6"},
  xgb_sentiment  : { label: "XGBoost +Sentiment", color: "#6366f1"},
  lstm_finance   : { label: "LSTM Finance",        color: "#f59e0b"},
  lstm_sentiment : { label: "LSTM +Sentiment",     color: "#a855f7"},
};

// No "1D" option — the dataset is daily-granularity only (one row = one
// trading day), so an intraday period would have nothing to show.
const CHART_PERIODS = [
  { label: "1W",  days: 7    },
  { label: "1M",  days: 30   },
  { label: "3M",  days: 90   },
  { label: "1Y",  days: 365  },
  { label: "5Y",  days: 1825 },
  { label: "All", days: 3650 },
];

const OVERLAY_MODELS = [
  { key: "xgb_finance",    label: "XGB Finance"    },
  { key: "xgb_sentiment",  label: "XGB +Sentiment" },
  { key: "lstm_finance",   label: "LSTM Finance"   },
  { key: "lstm_sentiment", label: "LSTM +Sentiment"},
];

const TABS = [
  { key: "overview",   label: "Overview"   },
  { key: "technical",  label: "Technical"  },
  { key: "sentiment",  label: "Sentiment & Emotion"  },
  { key: "history",    label: "History"    },
  { key: "learn",      label: "Learn"      },
];

// ── Sub-components ─────────────────────────────────────────────────────────────

function SectionTitle({ children, sub }) {
  return (
    <div className="mb-4">
      <h2 className="text-base font-semibold text-white">{children}</h2>
      {sub && <p className="text-xs text-gray-500 mt-0.5">{sub}</p>}
    </div>
  );
}

// Custom dot for BUY signal markers on chart
function BuyDot(props) {
  const { cx, cy } = props;
  if (!cx || !cy) return null;
  return (
    <g>
      <polygon
        points={`${cx},${cy - 8} ${cx - 5},${cy} ${cx + 5},${cy}`}
        fill="#22c55e"
        opacity={0.9}
      />
    </g>
  );
}

// Custom dot for SELL signal markers on chart
function SellDot(props) {
  const { cx, cy } = props;
  if (!cx || !cy) return null;
  return (
    <g>
      <polygon
        points={`${cx},${cy + 8} ${cx - 5},${cy} ${cx + 5},${cy}`}
        fill="#ef4444"
        opacity={0.9}
      />
    </g>
  );
}

// Custom tooltip for the price chart
function ChartTooltip({ active, payload, label, showSignal }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  return (
    <div className="bg-gray-800 border border-gray-700 rounded-lg p-3 text-xs min-w-32">
      <p className="text-gray-400 mb-2 font-medium">{label}</p>
      {d?.Close != null && (
        <p className="text-white font-semibold mb-1">
          Close: <span className="text-indigo-400">${d.Close.toFixed(2)}</span>
        </p>
      )}
      {d?.rsi != null && (
        <p className="text-white font-semibold mb-1">
          RSI: <span className="text-amber-400">{d.rsi.toFixed(1)}</span>
        </p>
      )}
      {d?.macd != null && (
        <p className="text-white font-semibold mb-1">
          MACD: <span className="text-green-400">{d.macd.toFixed(4)}</span>
        </p>
      )}
      {showSignal && d?.signal_label && (
        <p className={`font-bold mt-1 ${
          d.signal_label === "BUY" ? "text-green-400" : "text-red-400"
        }`}>
          {d.signal_label === "BUY" ? "▲ BUY signal" : "▼ SELL signal"}
        </p>
      )}
    </div>
  );
}

function ScoreBar({ label, score, covered = true }) {
  if (!covered) {
    return (
      <div className="flex items-center justify-between text-xs">
        <span className="text-gray-400 font-medium">{label}</span>
        <span className="text-gray-400">Not covered for this ticker</span>
      </div>
    );
  }
  const pct    = Math.min(Math.max(score ?? 50, 0), 100);
  const signal = pct >= 60 ? "Bullish" : pct <= 40 ? "Bearish" : "Neutral";
  const sc     = pct >= 60 ? "text-green-400" : pct <= 40 ? "text-red-400" : "text-gray-400";
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-gray-400 font-medium">{label}</span>
        <div className="flex items-center gap-2">
          <span className={`font-medium ${sc}`}>{signal}</span>
          <span className="text-gray-500">{pct.toFixed(1)}%</span>
        </div>
      </div>
      <div className="w-full bg-gray-800 rounded-full h-1.5">
        <div
          className="h-1.5 rounded-full bg-gray-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

const voteCount = (e) => {
  const votes = (e?.models || []).filter(m => ["BUY", "SELL"].includes(m.signal_label));
  const same = votes.filter(m => m.signal_label === e.overall_signal).length;
  return e?.overall_signal === "HOLD" || !votes.length ? `${votes.length} models, split` : `${same} of ${votes.length} vote ${e.overall_signal}`;
};

function ModelVotes({ models }) {
  return (
    <section className="card" aria-labelledby="model-votes-title">
      <SectionTitle sub="Each model's saved vote and its P(up). Agreement between models is not accuracy.">
        <span id="model-votes-title">Model votes</span>
      </SectionTitle>
      <table className="data-table">
        <thead><tr><th scope="col">Model</th><th scope="col">Vote</th><th scope="col" className="!text-right">P(up)</th></tr></thead>
        <tbody>
          {(models || []).map(m => {
            const meta = MODEL_META[m.model_key] || {};
            const conf = savedProbabilityUp(m);
            return (
              <tr key={m.model_key}>
                <th scope="row" className="text-left font-normal">
                  <span className="inline-block w-2 h-2 rounded-full mr-2 align-middle" style={{ background: meta.color }} aria-hidden="true" />
                  {meta.label || m.model_label}
                </th>
                <td><span className={`font-medium ${m.signal_label === "BUY" ? "text-green-400" : "text-red-400"}`}>{m.signal_label === "BUY" ? "▲ BUY" : "▼ SELL"}</span></td>
                <td className="text-right">{conf == null ? "—" : `${conf.toFixed(1)}%`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function TrustPanel({ reliability: rel }) {
  return (
    <section className="card" aria-labelledby="trust-title">
      <SectionTitle sub="How often this agreement level was right on the saved test period">
        <span id="trust-title">How much to trust this signal</span>
      </SectionTitle>
      {rel ? (
        <>
          <dl className="flex flex-wrap gap-x-10 gap-y-3">
            <div><dt className="text-xs text-gray-400">{rel.level} agreement was right</dt><dd className="mt-0.5 text-2xl font-semibold tabular-nums">{rel.historical_accuracy}%</dd></div>
            {rel.always_up_accuracy != null && <div><dt className="text-xs text-gray-400">Always predicting UP, same rows</dt><dd className="mt-0.5 text-2xl font-semibold tabular-nums">{rel.always_up_accuracy}%</dd></div>}
            <div><dt className="text-xs text-gray-400">Share of test predictions at this level</dt><dd className="mt-0.5 text-2xl font-semibold tabular-nums">{rel.coverage}%</dd></div>
          </dl>
          <p className="mt-3 text-sm text-gray-300 leading-relaxed">{rel.statement}</p>
          <p className="mt-2 text-xs text-gray-400">Historical test-period figure for the four saved models, not a forecast of this signal&apos;s outcome.</p>
        </>
      ) : (
        <p className="text-sm text-gray-400">No historical reliability figure is available for this agreement level.</p>
      )}
    </section>
  );
}

// Bull-case-vs-bear-case + counterfactuals. Presents evidence FOR and AGAINST
// side-by-side (the "evaluative AI" pattern that reduces a novice's tendency
// to over-trust a one-sided justification), plus "what would flip this".
function EvaluativePanel({ explanation }) {
  const bull = explanation?.bull_case || [];
  const bear = explanation?.bear_case || [];
  const cfs  = explanation?.counterfactuals || [];
  if (!bull.length && !bear.length && !explanation?.verdict) return null;

  const Case = ({ title, points, tone }) => (
    <div className={`rounded-md border p-4 flex flex-col gap-3 ${
      tone === "bull" ? "border-gray-800" : "border-gray-800"}`}>
      <div className="flex items-center gap-2">
        <span className={`text-sm font-bold ${tone === "bull" ? "text-green-400" : "text-red-400"}`}>
          {tone === "bull" ? "▲ Bull case" : "▼ Bear case"}
        </span>
        <span className="text-xs text-gray-500">— reasons it could go {tone === "bull" ? "up" : "down"}</span>
      </div>
      {points.length ? (
        <ul className="flex flex-col gap-2.5">
          {points.map((p, i) => (
            <li key={i} className="text-xs">
              <span className={`font-semibold ${tone === "bull" ? "text-green-300" : "text-red-300"}`}>{p.label}</span>
              <span className="text-gray-400"> — {p.detail}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-gray-600 italic">No clear points on this side right now.</p>
      )}
    </div>
  );

  return (
    <div className="card flex flex-col gap-4">
      <SectionTitle sub="Rule-based indicator evidence for and against the saved signal. These summaries are not model feature attributions.">
        Bull Case vs Bear Case
      </SectionTitle>

      {explanation.verdict && (
        <div className="rounded-md border border-gray-800 px-4 py-3">
          <p className="text-xs font-semibold text-indigo-300 mb-1">The honest read</p>
          <p className="text-sm text-gray-200 leading-relaxed">{explanation.verdict}</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Case title="Bull" points={bull} tone="bull" />
        <Case title="Bear" points={bear} tone="bear" />
      </div>

      {cfs.length > 0 && (
        <div className="border-t border-gray-800 pt-4">
          <p className="section-title mb-2">Indicator and vote scenarios</p>
          <p className="text-xs text-gray-400 mb-3">These threshold scenarios do not rerun the model or guarantee a prediction change.</p>
          <ul className="flex flex-col gap-2">
            {cfs.map((cf, i) => (
              <li key={i} className="text-xs flex gap-2">
                <span className="flex-shrink-0 mt-0.5 px-1.5 py-0.5 rounded bg-gray-800 border border-gray-700 text-gray-400 font-mono text-[10px]">
                  {cf.factor}
                </span>
                <span className="text-gray-400">{cf.effect}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function DecisionTimeline({ history, loading }) {
  if (loading) {
    return (
      <div className="flex gap-2 overflow-x-auto pb-2">
        {[1,2,3,4,5,6,7].map(i => (
          <div key={i} className="flex-shrink-0 w-32 h-32 bg-gray-800 rounded-md animate-pulse" />
        ))}
      </div>
    );
  }

  if (!history || history.length === 0) {
    return <p className="text-gray-600 text-sm">No prediction history available for this ticker.</p>;
  }

  return (
    <div>
      {/* Horizontal scrollable day cards */}
      <div className="flex gap-2 overflow-x-auto pb-3 mb-1">
        {history.map((day, i) => {
          const isBuy = day.signal_label === "BUY";
          const isLast = i === history.length - 1;
          const dateObj = day.date ? new Date(day.date + "T00:00:00") : null;
          const weekday = dateObj ? dateObj.toLocaleDateString("en-US", { weekday: "short" }) : "—";
          const monthDay = dateObj ? dateObj.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : day.date;

          return (
            <div key={day.date || i} className="flex items-center flex-shrink-0">
              <div
                className={`w-32 rounded-md border p-3 flex flex-col gap-1.5 ${
                  isLast
                    ? isBuy
                      ? " border-gray-800"
                      : " border-gray-800"
                    : isBuy
                      ? " border-gray-800"
                      : " border-gray-800"
                }`}
              >
                <div className="text-xs text-gray-500">{weekday}</div>
                <div className="text-xs text-gray-400 -mt-1">{monthDay}</div>
                <div className={`text-base font-bold ${isBuy ? "text-green-400" : "text-red-400"}`}>
                  {isBuy ? "▲" : "▼"} {day.signal_label}
                </div>
                {day.confidence != null && (
                  <div className="text-xs text-gray-500">{day.confidence}% P(UP)</div>
                )}
                {isLast && (
                  <span className="text-xs font-medium text-indigo-400 mt-0.5">Latest</span>
                )}
              </div>

              {i < history.length - 1 && (
                <span className="text-gray-700 text-lg px-1 flex-shrink-0">→</span>
              )}
            </div>
          );
        })}
      </div>

      {/* Reasons list, most recent first */}
      <div className="space-y-1.5 mt-3">
        {[...history].reverse().map((day, i) => (
          <div
            key={day.date || i}
            className="flex items-start gap-3 text-xs bg-gray-800/40 rounded-lg px-3 py-2"
          >
            <span className="text-gray-500 font-mono w-16 flex-shrink-0">{day.date?.slice(5) || "—"}</span>
            <span className={`font-semibold w-10 flex-shrink-0 ${day.signal_label === "BUY" ? "text-green-400" : "text-red-400"}`}>
              {day.signal_label}
            </span>
            <span className="text-gray-400 leading-relaxed">{day.reason}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TrackRecordCard({ model }) {
  const meta = MODEL_META[model.model_key] || {};
  const recentAcc  = model.recent?.accuracy;
  const overallAcc = model.overall?.accuracy;
  const recentUp   = model.recent?.always_up_accuracy;
  const overallUp  = model.overall?.always_up_accuracy;
  const good = model.recent?.beats_always_up;
  return (
    <div className="bg-gray-800/60 rounded-md p-3 border border-gray-700 flex flex-col gap-2">
      <div className="flex items-center gap-1.5">
        
        <span className="text-xs font-medium" style={{ color: meta.color }}>
          {meta.label}
        </span>
      </div>
      {recentAcc != null ? (
        <>
          <span className={`text-lg font-bold ${good ? "text-green-400" : "text-gray-200"}`}>
            {recentAcc.toFixed(0)}%
          </span>
          <span className="text-xs text-gray-500">
            {model.recent.correct}/{model.recent.n} correct — last {model.recent.n}
            {recentUp != null && ` · always UP ${recentUp.toFixed(0)}%`}
          </span>
          <div className="w-full bg-gray-700 rounded-full h-1">
            <div
              className={`h-1 rounded-full ${good ? "bg-green-500" : "bg-gray-500"}`}
              style={{ width: `${Math.min(recentAcc, 100)}%` }}
            />
          </div>
          <span className="text-xs text-gray-600">
            {overallAcc != null ? `${overallAcc.toFixed(1)}% over all ${model.overall.n} test-period predictions` : "—"}
            {overallUp != null && ` · always UP ${overallUp.toFixed(1)}%`}
          </span>
        </>
      ) : (
        <span className="text-xs text-gray-600">No test-period predictions for this ticker</span>
      )}
    </div>
  );
}

function TrackRecordPanel({ data, loading }) {
  if (loading) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[1,2,3,4].map(i => <div key={i} className="h-28 bg-gray-800 rounded-md animate-pulse" />)}
      </div>
    );
  }
  if (!data?.models || data.models.length === 0) {
    return <p className="text-gray-600 text-sm">No track record available for this ticker yet.</p>;
  }
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {data.models.map(m => <TrackRecordCard key={m.model_key} model={m} />)}
    </div>
  );
}

function IndicatorCard({ signal }) {
  const c = {
    bullish: { bg: "", border: "border-gray-800", dot: "bg-green-500", text: "text-green-400" },
    bearish: { bg: "",   border: "border-gray-800",   dot: "bg-red-500",   text: "text-red-400"  },
    neutral: { bg: "bg-gray-800/40",  border: "border-gray-700",  dot: "bg-gray-500",  text: "text-gray-400" },
  }[signal.signal] || { bg: "bg-gray-800/40", border: "border-gray-700", dot: "bg-gray-500", text: "text-gray-400" };

  return (
    <div className={`rounded-md p-4 border ${c.bg} ${c.border}`}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium text-white">{signal.name}</span>
        <div className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${c.dot}`} />
          <span className={`text-xs font-medium capitalize ${c.text}`}>{signal.signal}</span>
        </div>
      </div>
      {signal.value != null && (
        <p className="text-xs text-gray-500 mb-1.5">
          Value: <span className="text-gray-300 font-mono">
            {typeof signal.value === "number" ? signal.value.toFixed(3) : signal.value}
          </span>
        </p>
      )}
      <p className="text-xs text-gray-400 leading-relaxed">{signal.reason}</p>
    </div>
  );
}

function RiskMeterGauge({ explanation }) {
  if (!explanation) return null;
  const { risk_level, risk_score, risk_reason, risk_volatility_pct, risk_atr_pct } = explanation;
  if (!risk_level) return null;

  const config = {
    Low    : { color: "#22c55e", bg: "", border: "border-gray-800", text: "text-green-400", pct: 20 },
    Medium : { color: "#f59e0b", bg: "", border: "border-gray-800", text: "text-amber-400", pct: 55 },
    High   : { color: "#ef4444", bg: "",   border: "border-gray-800",   text: "text-red-400",   pct: 88 },
  }[risk_level] || { color: "#6b7280", bg: "bg-gray-800/40", border: "border-gray-700", text: "text-gray-400", pct: 50 };

  const gaugePct = risk_score != null ? Math.min(Math.max(risk_score, 0), 100) : config.pct;

  return (
    <div className={`rounded-md p-4 border ${config.bg} ${config.border}`}>
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm font-medium text-white">Investment Risk Level</span>
        <span className={`text-sm font-bold ${config.text}`}>{risk_level}</span>
      </div>

      {/* Gauge bar */}
      <div className="w-full bg-gray-800 rounded-full h-2.5 mb-1 relative overflow-hidden">
        <div
          className="h-2.5 rounded-full transition-all duration-500"
          style={{ width: `${gaugePct}%`, background: config.color }}
        />
      </div>
      <div className="flex justify-between text-xs text-gray-600 mb-3">
        <span>Low</span>
        <span>Medium</span>
        <span>High</span>
      </div>

      {/* Contributing factors */}
      <div className="grid grid-cols-2 gap-2 mb-3">
        {risk_volatility_pct != null && (
          <div className="bg-gray-800/60 rounded-lg px-3 py-2">
            <div className="text-xs text-gray-500">20-Day Volatility</div>
            <div className="text-sm font-mono text-gray-200">{risk_volatility_pct}% of price</div>
          </div>
        )}
        {risk_atr_pct != null && (
          <div className="bg-gray-800/60 rounded-lg px-3 py-2">
            <div className="text-xs text-gray-500">Avg. True Range</div>
            <div className="text-sm font-mono text-gray-200">{risk_atr_pct}% of price</div>
          </div>
        )}
      </div>

      <p className="text-xs text-gray-400 leading-relaxed">{risk_reason}</p>
    </div>
  );
}

function SentimentCard({ signal }) {
  const c = {
    positive: { bg: "", border: "border-gray-800", text: "text-green-400"},
    negative: { bg: "",   border: "border-gray-800",   text: "text-red-400" },
    neutral:  { bg: "bg-gray-800/40",  border: "border-gray-700",  text: "text-gray-400" },
  }[signal.signal] || { bg: "bg-gray-800/40", border: "border-gray-700", text: "text-gray-400"};

  return (
    <div className={`rounded-md p-4 border ${c.bg} ${c.border}`}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-white">{signal.source}</span>
        </div>
        <span className={`text-xs font-semibold ${c.text} capitalize`}>{signal.signal}</span>
      </div>
      <div className="flex items-center gap-2 mb-2">
        <div className="flex-1 h-1.5 bg-gray-700 rounded-full">
          <div
            className={`h-1.5 rounded-full ${
              signal.signal === "positive" ? "bg-green-500" :
              signal.signal === "negative" ? "bg-red-500" : "bg-gray-500"
            }`}
            style={{ width: `${((signal.weight ?? 0.5) * 100).toFixed(0)}%` }}
          />
        </div>
        <span className="text-xs text-gray-500 font-mono">
          {signal.score >= 0 ? "+" : ""}{signal.score?.toFixed(3)}
        </span>
      </div>
      <p className="text-xs text-gray-400 leading-relaxed">{signal.reason}</p>
    </div>
  );
}

function AttentionChart({ attention }) {
  if (!attention || attention.length === 0) return null;
  const maxW = Math.max(...attention.map(d => d.weight));
  const focusDay = attention.reduce((a, b) => (b.weight > a.weight ? b : a), attention[0]);

  return (
    <div>
      <div className="space-y-2">
        {attention.map(d => {
          const isFocus = d.date === focusDay.date;
          const relPct = maxW > 0 ? (d.weight / maxW) * 100 : 0;
          return (
            <div key={d.date} className="flex items-center gap-3 text-xs">
              <span className={`font-mono w-20 flex-shrink-0 ${isFocus ? "text-purple-300 font-semibold" : "text-gray-500"}`}>
                {d.date}
              </span>
              <div className="flex-1 h-4 bg-gray-800 rounded overflow-hidden">
                <div
                  className={`h-4 rounded transition-all duration-500 ${isFocus ? "bg-purple-500" : "bg-purple-700/50"}`}
                  style={{ width: `${relPct}%` }}
                />
              </div>
              <span className="text-gray-400 font-mono w-16 text-right">{(d.weight * 100).toFixed(2)}%</span>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-gray-500 leading-relaxed mt-3">
        Bars are scaled relative to each other so small differences are visible — in absolute terms every day is
        close to the 10.00% uniform baseline (1 ÷ 10 days). This means the model spreads its attention fairly
        evenly across the window rather than fixating on one day; the most-weighted day here is{" "}
        <span className="text-purple-300 font-medium">{focusDay.date}</span> at {(focusDay.weight * 100).toFixed(2)}%.
      </p>
    </div>
  );
}

// Real per-ticker sentiment impact — computed entirely client-side from the
// 4 models' predictions already returned by /explain/{ticker} (no backend
// change needed). Compares the finance-only vs finance+sentiment prediction
// for each model family, in BUY-direction confidence terms so the delta is
// directly comparable regardless of which side each model landed on.
function buyProbabilityKnown(p) { return savedProbabilityUp(p.fin) != null && savedProbabilityUp(p.sent) != null; }
function SentimentImpactCard({ models, ticker }) {
  const byKey = Object.fromEntries((models || []).map(m => [m.model_key, m]));
  const pairs = [
    { label: "XGBoost",          fin: byKey.xgb_finance,  sent: byKey.xgb_sentiment  },
    { label: "LSTM with attention", fin: byKey.lstm_finance, sent: byKey.lstm_sentiment },
  ].filter(p => buyProbabilityKnown(p));

  if (!pairs.length) return null;

  const buyConf = savedProbabilityUp;

  return (
    <div className="card">
      <SectionTitle sub={`Saved ${ticker} model outputs. Differences do not establish a sentiment benefit or better accuracy.`}>
        Input variant comparison
      </SectionTitle>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {pairs.map(p => {
          const withoutC = buyConf(p.fin);
          const withC    = buyConf(p.sent);
          const delta    = withC - withoutC;
          return (
            <div key={p.label} className="bg-gray-800/40 rounded-md p-4 border border-gray-700">
              <div className="text-sm font-medium text-white mb-3">{p.label}</div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-gray-500">Without sentiment</span>
                <span className="font-mono text-gray-300">{withoutC.toFixed(1)}% P(UP)</span>
              </div>
              <div className="flex items-center justify-between text-xs mb-3">
                <span className="text-gray-500">With sentiment</span>
                <span className="font-mono text-gray-200">{withC.toFixed(1)}% P(UP)</span>
              </div>
              <div className={`text-center rounded-lg py-1.5 text-sm font-semibold ${
                "bg-gray-800 text-gray-300"
              }`}>
                {delta >= 0 ? "+" : ""}{delta.toFixed(1)}pp P(UP) difference
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function NewsCard({ article }) {
  return (
    <a
      href={article.url} target="_blank" rel="noopener noreferrer"
      className="block bg-gray-800/40 hover:bg-gray-800 border border-gray-700
                 hover:border-gray-600 rounded-md p-4 transition-all group"
    >
      <p className="text-sm text-gray-200 group-hover:text-white leading-snug mb-2 line-clamp-2">
        {article.title}
      </p>
      <div className="flex items-center gap-3 text-xs text-gray-600">
        <span>{article.date}</span>
        <span>·</span>
        <span className="text-gray-500">{article.source}</span>
        <span className="ml-auto text-indigo-500 group-hover:text-indigo-400">Read →</span>
      </div>
    </a>
  );
}

// Returns { color, arrow } for a BUY/SELL/HOLD signal label — keeps
// coloring consistent (green/red/amber) everywhere a signal is shown.
function signalStyle(signal) {
  if (signal === "BUY")  return { color: "text-green-400", arrow: "▲" };
  if (signal === "SELL") return { color: "text-red-400",   arrow: "▼" };
  return { color: "text-amber-400", arrow: "◆" }; // HOLD
}

function AgreementBanner({ explanation }) {
  if (!explanation) return null;
  const { risk_level } = explanation;
  const riskColor = { Low: "text-green-400", Medium: "text-amber-300", High: "text-red-300" }[risk_level] || "text-gray-300";
  // Consensus, P(up) and agreement are already in the page header; this states the reading and the risk.
  return (
    <div className="border-y border-gray-800 py-3 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
      <p className="text-sm text-gray-300 leading-relaxed max-w-4xl">{explanation.summary}</p>
      {risk_level && <p className={`text-sm font-medium flex-shrink-0 ${riskColor}`}>{risk_level} risk</p>}
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────

export default function Detail() {
  const { ticker } = useParams();
  const navigate   = useNavigate();

  const [period,       setPeriod]       = useState(90);
  const [chartType,    setChartType]    = useState("candle");
  const [showSignals,  setShowSignals]  = useState(true);
  const [overlayModel, setOverlayModel] = useState("xgb_sentiment");
  const [activeTab,    setActiveTab]    = useState("overview");

  const { data: stockData,   loading: stockLoading, error: stockError } = useApi(`/stock/${ticker}?days=${period}`, [ticker, period]);
  const { data: explanation, loading: explLoading,  error: explError  } = useApi(`/explain/${ticker}`, [ticker]);
  const { data: newsData,    loading: newsLoading   } = useApi(`/news/${ticker}?limit=8`, [ticker]);
  const { data: timelineData, loading: timelineLoading } = useApi(`/history/${ticker}?days=7`, [ticker]);
  const { data: trackRecordData, loading: trackRecordLoading } = useApi(`/accuracy-history/${ticker}`, [ticker]);

  const priceData = stockData?.data  || [];
  const articles  = newsData?.articles || [];

  const chartConfig = {
    candle: { key: "Close", label: "Price (Candlestick)", color: "#6366f1", format: v => `$${v?.toFixed(2)}` },
    rsi   : { key: "rsi",   label: "RSI (14)",        color: "#f59e0b", format: v => v?.toFixed(1)       },
    macd  : { key: "macd",  label: "MACD",            color: "#10b981", format: v => v?.toFixed(4)       },
  };
  const activeChart = chartConfig[chartType];

  // ── Merge signal overlay into price data ───────────────────────────────
  // Gets prediction data from the explanation object (already fetched)
  // and attaches signal_label to each price row by date
  const chartData = useMemo(() => {
    if (!priceData.length) return [];

    // Build a date → signal map from the models array in explanation
    const signalMap = {};
    if (explanation?.models) {
      // We use the overlayModel's signal on the latest date
      // For historical signals we'd need a separate endpoint — 
      // here we mark the most recent date with the current signal
      const modelPred = explanation.models.find(m => m.model_key === overlayModel);
      if (modelPred && priceData.length > 0) {
        const latestDate = priceData[priceData.length - 1]?.date;
        if (latestDate) signalMap[latestDate] = modelPred.signal_label;
      }
    }

    return priceData.map(row => ({
      ...row,
      signal_label : signalMap[row.date] || null,
      // For scatter overlay — only set value when there's a signal
      buy_marker   : signalMap[row.date] === "BUY"  ? row[activeChart.key] : null,
      sell_marker  : signalMap[row.date] === "SELL" ? row[activeChart.key] : null,
    }));
  }, [priceData, explanation, overlayModel, activeChart.key]);

  const yDomain = useMemo(() => {
    if (!priceData.length) return ["auto", "auto"];
    // Candlestick mode needs the y-axis to cover the real High/Low range,
    // not just Close, otherwise wicks would clip at the chart edges.
    const keys = chartType === "candle" ? ["High", "Low"] : [activeChart.key];
    const vals = priceData.flatMap(d => keys.map(k => d[k])).filter(v => v != null);
    if (!vals.length) return ["auto", "auto"];
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const pad = (max - min) * 0.05;
    return [min - pad, max + pad];
  }, [priceData, activeChart.key, chartType]);

  return (
    <div className="space-y-6">

      {/* ── Header ── */}
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <button
            onClick={() => navigate("/market")}
            className="text-xs text-gray-500 hover:text-gray-300 mb-2 flex items-center gap-1 transition-colors"
          >
            ← Back to Market
          </button>
          <h1 className="text-2xl font-bold text-white font-mono">{ticker}</h1>
          {companyName(ticker) && (
            <p className="text-sm text-gray-400">{companyName(ticker)}</p>
          )}
          <p className="text-sm text-gray-400 mt-0.5">Saved votes and explanations from all four models</p>
        </div>
        {explanation && !explLoading && (
          <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
            <div>
              <dt className="text-xs text-gray-400">Consensus</dt>
              <dd className={`mt-0.5 text-xl font-semibold ${signalStyle(explanation.overall_signal).color}`}>
                {signalStyle(explanation.overall_signal).arrow} {explanation.overall_signal}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">Mean P(up)</dt>
              <dd className="mt-0.5 text-xl font-semibold tabular-nums">{Number(explanation.overall_confidence).toFixed(1)}%</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">Agreement</dt>
              <dd className="mt-0.5 text-xl font-semibold">{explanation.agreement_level}</dd>
              <dd className="text-xs text-gray-400">{voteCount(explanation)}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">Signal date</dt>
              <dd className="mt-0.5 text-xl font-semibold font-mono">{String(explanation.date || "—").slice(0, 10)}</dd>
              <dd className="text-xs text-amber-300">Historical · agreement is not accuracy</dd>
            </div>
          </dl>
        )}
      </div>

      {/* ── Tab bar ── */}
      <div className="flex gap-1 border-b border-gray-800 overflow-x-auto">
        {TABS.map(t => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === t.key
                ? "border-indigo-500 text-white"
                : "border-transparent text-gray-500 hover:text-gray-300"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ══════════════════════════ OVERVIEW TAB ══════════════════════════ */}
      {activeTab === "overview" && <>

      {/* ── AI summary banner ── */}
      {explLoading
        ? <div className="h-20 bg-gray-900 rounded-md border border-gray-800 animate-pulse" />
        : <AgreementBanner explanation={explanation} />
      }

      {!explLoading && explanation && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <ModelVotes models={explanation.models} />
          <TrustPanel reliability={explanation.reliability} />
        </div>
      )}

      {/* ══ Row 1 — Chart + Signal contribution ═══════════════════════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* ── Price Chart with Signal Overlay ── */}
        <div className="lg:col-span-2 card">
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <SectionTitle>{ticker} Price Chart</SectionTitle>
            <div className="flex gap-2 flex-wrap">
              {/* Chart type */}
              <div className="flex rounded-lg overflow-hidden border border-gray-700 text-xs">
                {Object.entries(chartConfig).map(([k]) => (
                  <button key={k} onClick={() => setChartType(k)}
                    className={`px-2.5 py-1.5 font-medium transition-colors ${
                      chartType === k ? "bg-indigo-500 text-gray-950" : "bg-gray-800 text-gray-400 hover:bg-gray-700"
                    }`}
                  >{k.toUpperCase()}</button>
                ))}
              </div>
              {/* Period */}
              <div className="flex rounded-lg overflow-hidden border border-gray-700 text-xs">
                {CHART_PERIODS.map(p => (
                  <button key={p.label} onClick={() => setPeriod(p.days)}
                    className={`px-2.5 py-1.5 font-medium transition-colors ${
                      period === p.days ? "bg-indigo-500 text-gray-950" : "bg-gray-800 text-gray-400 hover:bg-gray-700"
                    }`}
                  >{p.label}</button>
                ))}
              </div>
            </div>
          </div>

          {/* ── Signal overlay controls (RSI/MACD views only — the candlestick
               already shows real up/down days directly via candle color) ── */}
          {chartType !== "candle" && (
          <div className="flex items-center gap-3 mb-4 flex-wrap">
            <label className="flex items-center gap-2 cursor-pointer">
              <div
                onClick={() => setShowSignals(s => !s)}
                className={`w-8 h-4 rounded-full transition-colors relative cursor-pointer ${
                  showSignals ? "bg-indigo-600" : "bg-gray-700"
                }`}
              >
                <div className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${
                  showSignals ? "left-4" : "left-0.5"
                }`} />
              </div>
              <span className="text-xs text-gray-400">Show signals</span>
            </label>

            {showSignals && (
              <select
                className="input text-xs py-1"
                value={overlayModel}
                onChange={e => setOverlayModel(e.target.value)}
              >
                {OVERLAY_MODELS.map(m => (
                  <option key={m.key} value={m.key}>{m.label}</option>
                ))}
              </select>
            )}

            {showSignals && (
              <div className="flex items-center gap-3 text-xs text-gray-500">
                <span className="flex items-center gap-1">
                  <span className="text-green-400 font-bold">▲</span> BUY signal
                </span>
                <span className="flex items-center gap-1">
                  <span className="text-red-400 font-bold">▼</span> SELL signal
                </span>
              </div>
            )}
          </div>
          )}

          {stockLoading ? (
            <div className="h-52 bg-gray-800 rounded-lg animate-pulse" />
          ) : stockError ? (
            <div className="h-52 flex items-center justify-center text-red-600 text-sm">
              Could not load price data — {stockError}
            </div>
          ) : priceData.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-gray-600 text-sm">
              No price data available for {ticker}
            </div>
          ) : chartType === "candle" ? (
            <CandlestickChart data={priceData} yDomain={yDomain} />
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "#6b7280", fontSize: 10 }}
                  tickLine={false}
                  axisLine={{ stroke: "#374151" }}
                  interval={Math.floor(chartData.length / 6)}
                  tickFormatter={d => d?.slice(5)}
                />
                <YAxis
                  domain={yDomain}
                  tick={{ fill: "#6b7280", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={activeChart.format}
                  width={65}
                />
                <Tooltip content={<ChartTooltip showSignal={showSignals} />} />

                {/* RSI reference lines */}
                {chartType === "rsi" && <>
                  <ReferenceLine y={70} stroke="#ef4444" strokeDasharray="4 2" strokeWidth={1}
                    label={{ value: "70", fill: "#ef4444", fontSize: 9, position: "insideTopRight" }} />
                  <ReferenceLine y={30} stroke="#22c55e" strokeDasharray="4 2" strokeWidth={1}
                    label={{ value: "30", fill: "#22c55e", fontSize: 9, position: "insideBottomRight" }} />
                </>}
                {chartType === "macd" && (
                  <ReferenceLine y={0} stroke="#6b7280" strokeDasharray="4 2" strokeWidth={1} />
                )}

                {/* Main price/indicator line */}
                <Line
                  type="monotone"
                  dataKey={activeChart.key}
                  stroke={activeChart.color}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, fill: activeChart.color }}
                />

                {/* BUY signal markers */}
                {showSignals && (
                  <Scatter dataKey="buy_marker" shape={<BuyDot />} legendType="none" />
                )}

                {/* SELL signal markers */}
                {showSignals && (
                  <Scatter dataKey="sell_marker" shape={<SellDot />} legendType="none" />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* ── Signal contribution ── */}
        <div className="card flex flex-col gap-5">
          <SectionTitle sub="Rule-based summaries and average model P(UP); these are not feature attributions">
            Indicator summary
          </SectionTitle>

          {explLoading ? (
            <div className="space-y-4">
              {[1,2,3].map(i => <div key={i} className="h-8 bg-gray-800 rounded animate-pulse" />)}
            </div>
          ) : explError ? (
            <p className="text-red-600 text-sm text-center py-8">Could not load explanation — {explError}</p>
          ) : explanation ? (
            <>
              <ScoreBar label="Technical Indicators" score={explanation.technical_score} />
              <ScoreBar label="Sentiment (GDELT+WSB)" score={explanation.sentiment_score} covered={explanation.sentiment_observed !== false} />
              <ScoreBar label="Emotion (WSB/GoEmotions)" score={explanation.emotion_score} covered={explanation.emotion_observed !== false} />
              <ScoreBar label="Average Model P(UP)"    score={explanation.model_score} />
              <p className="text-xs text-gray-400">Positions on a 0–100 scale from rule-based summaries; they are not calibrated probabilities.</p>
            </>
          ) : (
            <p className="text-gray-600 text-sm text-center py-8">No explanation data</p>
          )}
        </div>
      </div>

      {/* ── Bull Case vs Bear Case (evaluative XAI) ── */}
      <FeatureAttribution key={ticker} ticker={ticker} />
      {!explLoading && explanation && <EvaluativePanel explanation={explanation} />}

      {/* ── Risk Assessment ── */}
      <div className="card">
        <SectionTitle sub="How volatile and uncertain this prediction is">
          Risk Assessment
        </SectionTitle>
        {explLoading ? (
          <div className="h-40 bg-gray-800 rounded-md animate-pulse" />
        ) : explanation?.risk_level ? (
          <RiskMeterGauge explanation={explanation} />
        ) : (
          <p className="text-gray-600 text-sm">No risk data available.</p>
        )}
      </div>

      </>}

      {/* ══════════════════════════ TECHNICAL TAB ══════════════════════════ */}
      {activeTab === "technical" && <>
      <div className="card">
        <SectionTitle sub="Rule-based analysis of each indicator">
          Technical Indicator Analysis
        </SectionTitle>
        {explLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[1,2,3,4].map(i => <div key={i} className="h-24 bg-gray-800 rounded-md animate-pulse" />)}
          </div>
        ) : explanation?.indicator_signals?.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {explanation.indicator_signals.map(s => <IndicatorCard key={s.name} signal={s} />)}
          </div>
        ) : (
          <p className="text-gray-600 text-sm">No indicator data available.</p>
        )}
      </div>

      {explLoading ? (
        <div className="card"><div className="h-40 bg-gray-800 rounded-md animate-pulse" /></div>
      ) : explanation?.lstm_attention?.length > 0 ? (
        <div className="card">
          <SectionTitle sub="The LSTM attention layer weights the last 10 input sessions. These weights show internal weighting, not exact reasoning, causal importance or SHAP attribution.">
            AI Model Attention — Last 10 Trading Days
          </SectionTitle>
          <AttentionChart attention={explanation.lstm_attention} />
        </div>
      ) : explanation && !explLoading ? (
        <div className="card">
          <SectionTitle sub="Saved LSTM attention weights over the last 10 input sessions. Attention is a limited explanation of internal weighting.">
            AI Model Attention — Last 10 Trading Days
          </SectionTitle>
          <p className="text-gray-600 text-sm">
            No attention data available for {ticker}'s latest prediction date.
          </p>
        </div>
      ) : null}
      </>}

      {/* ══════════════════════════ SENTIMENT TAB ══════════════════════════ */}
      {activeTab === "sentiment" && <>

      {explanation?.models?.length > 0 && (
        <SentimentImpactCard models={explanation.models} ticker={ticker} />
      )}

      {explanation && (
        <div className="card">
          <SectionTitle sub="News and social media sentiment from GDELT and Reddit WSB">
            Sentiment Analysis
          </SectionTitle>
          {explanation.sentiment_signals?.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {explanation.sentiment_signals.map(s => <SentimentCard key={s.source} signal={s} />)}
            </div>
          ) : (
            <p className="text-sm text-gray-400">Not covered for this ticker: no news articles or Reddit posts on the latest saved date. This is missing data, not neutral sentiment.</p>
          )}
        </div>
      )}

      {explanation?.emotion_signals?.length > 0 ? (
        <div className="card">
          <SectionTitle sub="Multi-label emotion detected in Reddit/WSB posts (GoEmotions) — distinct from sentiment polarity above">
            Emotion Impact
          </SectionTitle>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {explanation.emotion_signals.map(s => <SentimentCard key={s.source} signal={s} />)}
          </div>
        </div>
      ) : explanation && !explLoading ? (
        <div className="card">
          <SectionTitle sub="Multi-label emotion detected in Reddit/WSB posts (GoEmotions) — distinct from sentiment polarity above">
            Emotion Impact
          </SectionTitle>
          <p className="text-gray-600 text-sm">
            No WSB posts mentioning {ticker} on the latest prediction date — emotion is only available on days with Reddit coverage.
          </p>
        </div>
      ) : null}

      <div className="card">
        <SectionTitle sub="Latest headlines from GDELT news database">
          Recent News — {ticker}
        </SectionTitle>
        {newsLoading ? (
          <div className="space-y-3">
            {[1,2,3,4].map(i => <div key={i} className="h-16 bg-gray-800 rounded-md animate-pulse" />)}
          </div>
        ) : articles.length === 0 ? (
          <p className="text-gray-600 text-sm">
            No news articles found for {ticker}.
            Run <code className="text-indigo-400">fetch_news.py</code> to populate the news database.
          </p>
        ) : (
          <div className="space-y-2">
            {articles.map((a, i) => <NewsCard key={i} article={a} />)}
          </div>
        )}
      </div>

      </>}

      {/* ══════════════════════════ HISTORY TAB ════════════════════════════ */}
      {activeTab === "history" && (
      <div className="space-y-6">
        <div className="card">
          <SectionTitle sub={`Was each model actually right about ${ticker}? Accuracy on this stock in the test period, beside always predicting UP on the same days. Green means the model did better in its last 20 predictions.`}>
            Track Record
          </SectionTitle>
          <TrackRecordPanel data={trackRecordData} loading={trackRecordLoading} />
        </div>

        <div className="card">
          <SectionTitle sub="How the signal for this stock has changed over the last 7 trading days">
            Decision Timeline
          </SectionTitle>
          <DecisionTimeline history={timelineData?.history} loading={timelineLoading} />
        </div>
      </div>
      )}

      {/* ══════════════════════════ LEARN TAB ══════════════════════════════ */}
      {activeTab === "learn" && <GlossarySection />}

    </div>
  );
}

// ── Glossary Component ────────────────────────────────────────────────────────

const GLOSSARY_TERMS = [
  {
    term : "Decision Timeline",
    short: "Shows how a stock's BUY/SELL signal has changed over the last 7 trading days.",
    detail: "Each day's signal is shown with the reason behind it — for example, an RSI oversold reading or a MACD crossover. Watching the timeline helps you see whether a signal is brand new or has been consistent for several days. A changed vote is descriptive history; this project has not established that persistent votes are more accurate.",
  },
  {
    term : "Investment Risk Level",
    short: "How volatile and uncertain a stock's prediction is — Low, Medium, or High.",
    detail: "A heuristic flag using historical volatility, ATR, distance of mean P(UP) from 50%, and model disagreement. It is not a validated estimate of loss or prediction reliability. Low does not mean safe.",
  },
  {
    term : "RSI (Relative Strength Index)",
    short: "Momentum indicator — measures how fast a stock is moving up or down.",
    detail: "RSI ranges from 0 to 100. Above 70 = overbought (price may drop soon). Below 30 = oversold (price may rebound). Between 30–70 = neutral. Our model uses RSI(14) — calculated over the last 14 trading days.",
  },
  {
    term : "MACD (Moving Average Convergence Divergence)",
    short: "Trend indicator — shows when a stock momentum is shifting.",
    detail: "MACD = EMA(12) minus EMA(26). When MACD crosses above the signal line → bullish momentum. When it crosses below → bearish. The histogram shows the gap between MACD and its signal line.",
  },
  {
    term : "Bollinger Bands",
    short: "Volatility indicator — shows whether a price is high or low relative to recent history.",
    detail: "Three lines: upper band, middle (20-day SMA), lower band. Price near the lower band = potentially oversold. Price near the upper band = potentially overbought. Wide bands = high volatility. Narrow bands = consolidation.",
  },
  {
    term : "SMA / EMA (Moving Averages)",
    short: "Trend-following indicators — smooth out price noise to show direction.",
    detail: "SMA (Simple Moving Average) weights all days equally. EMA (Exponential Moving Average) weights recent days more. When short-term average crosses above long-term → uptrend. Below → downtrend.",
  },
  {
    term : "BUY / SELL Signal",
    short: "The model predicts price direction five NYSE trading sessions ahead.",
    detail: "UP means the future close is strictly higher; ties count as DOWN. Saved BUY/SELL labels use the raw model threshold. The displayed calibrated P(UP) can cross 50% without changing that saved label. This is not a price target or a trading instruction.",
  },
  {
    term : "Probability of an upward move — P(UP)",
    short: "The calibrated upward probability, including for SELL labels.",
    detail: "P(UP) is shown as a percentage. It is not measured accuracy or the probability of profit. No 65% reliability cutoff has been validated. The mean across models is a descriptive average, not a separately calibrated ensemble.",
  },
  {
    term : "Sentiment Score (VADER / GDELT)",
    short: "How positive or negative news coverage is for a stock on a given day.",
    detail: "GDELT collects global news headlines. VADER scores each headline from -1 (very negative) to +1 (very positive). We average all headlines per ticker per day. Positive sentiment does not always mean the price goes up — it is one signal among many.",
  },
  {
    term : "WSB Sentiment (Reddit WallStreetBets)",
    short: "Social media mood from the WallStreetBets Reddit community.",
    detail: "WSB is a Reddit community known for retail trading. High positive WSB sentiment = retail investors are bullish. This is an old research archive, not current social sentiment. Predictive benefit must be measured separately.",
  },
  {
    term : "AUC-ROC",
    short: "A model quality metric — how well the model separates BUY from SELL days.",
    detail: "AUC ranges from 0 to 1; 0.5 is chance ranking and 1 is perfect ranking. It measures ordering across labelled outcomes, not accuracy at a threshold. Use the dated evaluation results in Model comparison.",
  },
  {
    term : "Strong / Moderate / Mixed Agreement",
    short: "How much the 4 model variants agree on the signal for a stock.",
    detail: "Strong means all available variants vote the same way; Moderate usually means three of four; Mixed means a tied vote. Models share inputs and can share errors. Agreement does not establish reliability.",
  },
  {
    term : "LSTM Attention Weights",
    short: "Which of the last 10 trading days the LSTM model focused on most when making its prediction.",
    detail: "The LSTM model uses an attention layer to combine its 10 input sessions. The saved weights are close to uniform, around 10% per day. Attention weights describe internal weighting but do not establish which feature caused a prediction. SHAP is a separate attribution method. The current indicator summaries and threshold scenarios are rule-based explanations, not live SHAP values or verified counterfactual predictions.",
  },
];

function GlossarySection() {
  const [open,     setOpen]     = useState(false);
  const [expanded, setExpanded] = useState(null);

  return (
    <div className="card">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between text-left"
      >
        <div>
          <h2 className="text-base font-semibold text-white">
            📖 Learn — Indicator Glossary
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            New to trading? Click to learn what RSI, MACD, sentiment and other terms mean
          </p>
        </div>
        <span className={`text-gray-500 transition-transform duration-200 ${open ? "rotate-180" : ""}`}>
          ▼
        </span>
      </button>

      {open && (
        <div className="mt-5 space-y-2">
          {GLOSSARY_TERMS.map((item, i) => (
            <div key={i} className="border border-gray-800 rounded-md overflow-hidden">
              <button
                onClick={() => setExpanded(expanded === i ? null : i)}
                className="w-full flex items-center justify-between px-4 py-3
                           hover:bg-gray-800/40 transition-colors text-left"
              >
                <div>
                  <span className="text-sm font-medium text-white">{item.term}</span>
                  <p className="text-xs text-gray-500 mt-0.5">{item.short}</p>
                </div>
                <span className={`text-gray-600 ml-4 flex-shrink-0 transition-transform duration-150 ${
                  expanded === i ? "rotate-180" : ""
                }`}>▼</span>
              </button>
              {expanded === i && (
                <div className="px-4 pb-4 bg-gray-800/20">
                  <p className="text-sm text-gray-300 leading-relaxed">{item.detail}</p>
                </div>
              )}
            </div>
          ))}
          <p className="text-xs text-gray-600 pt-2 text-center">
            NuroQuant is a learning tool. All signals are model predictions — not financial advice.
          </p>
        </div>
      )}
    </div>
  );
}
