import { useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useApi } from "../hooks/useApi";
import { companyName } from "../data/companyNames";
import { parseTimeline, TIMELINES } from "../lib/timeline";
import { Failure, Risk, Signal, Waiting, pct } from "../components/finance";
import {
  AverageProbability, ForwardEvidence, HistoricalPerformance, NewsArchive, SignalDistribution, TopVotes,
} from "../components/DashboardPanels";

function TimelineSwitch({ value, onChange }) {
  const buttons = useRef([]);
  const move = (index) => {
    const next = (index + TIMELINES.length) % TIMELINES.length;
    onChange(TIMELINES[next]);
    buttons.current[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-label="Training history of the models shown" className="inline-flex rounded border border-gray-700 p-0.5">
      {TIMELINES.map((t, i) => (
        <button key={t} ref={(el) => (buttons.current[i] = el)} role="radio" aria-checked={value === t}
          tabIndex={value === t ? 0 : -1} onClick={() => onChange(t)}
          onKeyDown={(e) => {
            if (["ArrowRight", "ArrowDown"].includes(e.key)) { e.preventDefault(); move(i + 1); }
            if (["ArrowLeft", "ArrowUp"].includes(e.key)) { e.preventDefault(); move(i - 1); }
          }}
          className={`px-3 py-1 text-sm rounded-sm ${value === t ? "bg-gray-700 text-white" : "text-gray-400 hover:text-gray-200"}`}>
          Trained from {t}
        </button>
      ))}
    </div>
  );
}

function SnapshotNotice({ api, timeline }) {
  const { data, loading, error } = api;
  const s = data?.snapshot;
  const dates = s?.latest_signal_date
    ? s.earliest_signal_date === s.latest_signal_date ? s.latest_signal_date : `${s.earliest_signal_date} to ${s.latest_signal_date}`
    : "Date unavailable";
  return (
    <section aria-labelledby="snapshot-title" className="border-y border-gray-800 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
        <div>
          <h2 id="snapshot-title" className="font-medium">Historical model snapshot</h2>
          <p className="mt-0.5 text-xs text-gray-400">
            Saved outputs{s?.model_count ? ` from ${s.model_count} models` : ""} · five NYSE trading sessions ahead · models trained from {timeline}
          </p>
        </div>
        <div>
          <p className="text-xs text-gray-400">Signal dates</p>
          <p className="mt-0.5 font-mono">{loading ? "Loading…" : error ? "Unavailable" : dates}</p>
        </div>
        <div>
          <p className="text-xs text-gray-400">Coverage</p>
          <p className="mt-0.5">{loading ? "Loading…" : error || !data?.kpis ? "Unavailable" : `${data.kpis.total_tickers} stocks and ETFs`}</p>
        </div>
        <p className="text-xs font-medium text-amber-300 sm:ml-auto">Historical outputs are not current trading signals.</p>
      </div>
      {(s?.mixed_signal_dates || s?.undated_signals > 0) && (
        <p className="mt-2 text-xs text-amber-300">Some signals have different or missing dates. This is not one synchronized observation.</p>
      )}
    </section>
  );
}

function InstrumentFinder({ api, timeline }) {
  const { data, loading, error, refetch, isSlow } = api;
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const rows = useMemo(() => (data?.instruments || [])
    .filter((r) => `${r.ticker} ${companyName(r.ticker)}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => a.ticker.localeCompare(b.ticker)), [data, query]);
  const shown = all ? rows : rows.slice(0, 8);
  return (
    <section className="card" aria-labelledby="instrument-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="instrument-title" className="text-lg font-semibold">Find an instrument</h2>
          <p className="mt-1 text-xs text-gray-400">Open an analysis for model votes, price history and explanations.</p>
        </div>
        <div className="relative w-full sm:w-72">
          <label htmlFor="instrument-search" className="sr-only">Search ticker or company</label>
          <input id="instrument-search" type="search" className="input w-full" placeholder="Search ticker or company"
            value={query} onChange={(e) => { setQuery(e.target.value); setAll(false); }} />
        </div>
      </div>
      {loading ? <Waiting isSlow={isSlow} label="Loading instruments…" /> : error ? <Failure message={error} retry={refetch} /> : !data?.instruments ? (
        <p className="py-6 text-sm">Instrument list unavailable in this backend version. <Link to="/market">Open market explorer</Link>.</p>
      ) : !rows.length ? (
        <p className="py-6 text-sm text-gray-400">No instruments match your search.</p>
      ) : (
        <>
          <div className="overflow-x-auto mt-4">
            <table className="data-table">
              <caption className="sr-only">Saved consensus vote per instrument</caption>
              <thead>
                <tr>
                  <th scope="col">Instrument</th>
                  <th scope="col">Saved vote</th>
                  <th scope="col" className="!text-right">Mean P(up)</th>
                  <th scope="col">Model agreement</th>
                  <th scope="col" className="hidden sm:table-cell">Risk</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.ticker}>
                    <th scope="row" className="text-left">
                      <Link to={`/detail/${r.ticker}`} className="font-mono font-medium text-white hover:text-indigo-300">
                        {r.ticker}
                        <span className="block font-sans text-xs font-normal text-gray-400 mt-0.5">{companyName(r.ticker)}</span>
                      </Link>
                    </th>
                    <td><Signal value={r.overall_signal} /></td>
                    <td className="text-right">{pct(r.overall_confidence)}</td>
                    <td className="text-gray-300">{r.agreement_level || "—"}</td>
                    <td className="hidden sm:table-cell"><Risk value={r.risk_level} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap justify-between gap-3 text-xs text-gray-400">
            <p>
              Showing {shown.length} of {rows.length} instruments · agreement is not measured accuracy
              <span className="block mt-1">
                Votes here come from the models trained from {timeline}; the analysis page shows the live models, so a few can differ.
              </span>
            </p>
            {rows.length > 8 && (
              <button className="text-indigo-300 hover:text-indigo-200" onClick={() => setAll((v) => !v)}>
                {all ? "Show fewer" : "Show all instruments"}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export default function Dashboard() {
  const [params, setParams] = useSearchParams();
  const timeline = parseTimeline(`?${params}`);
  const setTimeline = (t) => setParams({ timeline: t }, { replace: true });
  const api = useApi(`/dashboard?timeline=${timeline}`);
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="page-heading">
        <div>
          <h1>Dashboard</h1>
          <p>Find an instrument, inspect its prediction, and check the evidence.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-gray-400">Training history</span>
          <TimelineSwitch value={timeline} onChange={setTimeline} />
          <Link to="/timeline" className="text-sm text-indigo-300 hover:text-indigo-200">Compare timelines →</Link>
        </div>
      </header>

      <SnapshotNotice api={api} timeline={timeline} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <SignalDistribution api={api} />
        <AverageProbability api={api} />
        <ForwardEvidence />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <InstrumentFinder api={api} timeline={timeline} />
        <div className="space-y-6">
          <TopVotes api={api} />
          <section className="card" aria-labelledby="research-title">
            <h2 id="research-title" className="text-sm font-semibold">Check the evidence</h2>
            <p className="mt-2 text-xs leading-relaxed text-gray-400">
              Forecasts are recorded before their outcomes and resolve after five trading sessions.
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              <Link to="/track-record" className="btn-secondary">Check forecast outcomes →</Link>
              <Link to="/compare" className="btn-secondary">Open comparison →</Link>
            </div>
          </section>
        </div>
      </div>

      <HistoricalPerformance api={api} timeline={timeline} />
      <NewsArchive />
    </div>
  );
}
