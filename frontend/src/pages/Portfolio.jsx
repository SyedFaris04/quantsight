/**
 * frontend/src/pages/Portfolio.jsx
 * ─────────────────────────────────────────────────────────────────
 * Portfolio tracker with quotes and dated historical model votes.
 *
 * Guest mode: data stays in the browser (localStorage), no account needed.
 * Signed in: holdings sync to Supabase (portfolio_holdings table, RLS-scoped
 * to the signed-in user) instead, so they follow you across devices. Prices
 * come from your existing /stock/{ticker} endpoint. Signals come from
 * /explain/{ticker}.
 * ─────────────────────────────────────────────────────────────────
 */

import { useState, useEffect, useMemo, useCallback } from "react";
import { Link } from "react-router-dom";
import { useApi } from "../hooks/useApi";
import { dailyQuoteProfit } from "../data/portfolioMath";
import { companyName } from "../data/companyNames";
import { useAuth } from "../context/AuthContext";
import { Signal } from "../components/finance";
import { supabase } from "../lib/supabaseClient";

// ── Storage helpers ────────────────────────────────────────────────────────────
const STORAGE_KEY = "nuroquant_portfolio";

function loadPortfolio() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function savePortfolio(holdings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(holdings));
}

// ── Recommendation logic ───────────────────────────────────────────────────────


// ── Sub-components ─────────────────────────────────────────────────────────────

// Single holding row — fetches its own real-time price + signal
function HoldingRow({ holding, onRemove, onStats }) {
  const { ticker, shares, buyPrice } = holding;

  const { data: priceData,  error: priceError } = useApi(`/realtime/${ticker}`, [ticker]);
  const { data: explanation, error: explError } = useApi(`/explain/${ticker}`,  [ticker]);

  const currentPrice = priceData?.price ?? null;
  const isLive       = priceData?.source === "live";
  const signal       = explanation?.overall_signal    ?? null;
  const confidence   = explanation?.overall_confidence ?? null;

  const plAmt  = currentPrice != null ? (currentPrice - buyPrice) * shares : null;
  const plPct  = currentPrice != null ? ((currentPrice - buyPrice) / buyPrice) * 100 : null;
  const value  = currentPrice != null ? currentPrice * shares : null;



  // Report this row's real numbers up to the parent so it can show
  // portfolio-wide totals (Total Value / Total Return / Today's P&L)
  useEffect(() => {
    if (currentPrice == null) return;
    const todaysPlAmt = dailyQuoteProfit(value, priceData?.change_pct, isLive);
    onStats(ticker, { value, costBasis: buyPrice * shares, plAmt, todaysPlAmt });
  }, [ticker, currentPrice, value, plAmt, priceData?.change_pct, isLive, buyPrice, shares, onStats]);

  return (
    <tr>
      <th scope="row" className="text-left">
        <Link to={`/detail/${ticker}`} className="font-mono font-medium text-white hover:text-indigo-300">{ticker}</Link>
        <span className="block text-xs font-normal text-gray-400">{companyName(ticker)}</span>
      </th>
      <td className="text-right">{shares}</td>
      <td className="text-right text-gray-300">${buyPrice.toFixed(2)}</td>
      <td className="text-right whitespace-nowrap">
        {currentPrice != null ? (
          <>
            ${currentPrice.toFixed(2)}
            <span className={`ml-1.5 text-[11px] ${isLive ? "text-green-400" : "text-gray-400"}`}>{isLive ? "live" : "Dec 2024"}</span>
            {priceData?.change_pct != null && (
              <span className={`block text-xs ${priceData.change_pct >= 0 ? "text-green-400" : "text-red-400"}`}>
                {priceData.change_pct >= 0 ? "+" : ""}{priceData.change_pct}% today
              </span>
            )}
          </>
        ) : priceError ? <span className="text-red-400 text-xs" title={priceError}>Price unavailable</span>
          : <span className="text-gray-400">Loading…</span>}
      </td>
      <td className="text-right whitespace-nowrap">
        {plAmt != null ? (
          <span className={plAmt >= 0 ? "text-green-400" : "text-red-400"}>
            {plAmt >= 0 ? "+" : "−"}${Math.abs(plAmt).toFixed(2)}
            <span className="block text-xs">{plPct >= 0 ? "+" : "−"}{Math.abs(plPct).toFixed(2)}%</span>
          </span>
        ) : <span className="text-gray-400">—</span>}
      </td>
      <td>
        {signal ? (
          <>
            <Signal value={signal} />
            <span className="block text-xs text-gray-400">{confidence == null ? "P(up) unavailable" : `${confidence}% mean P(up)`}</span>
          </>
        ) : explError ? <span className="text-red-400 text-xs" title={explError}>Signal unavailable</span>
          : <span className="text-gray-400 text-xs">Loading…</span>}
      </td>
      <td className="text-gray-400 font-mono text-xs">{explanation?.date ? String(explanation.date).slice(0, 10) : "Date unavailable"}</td>
      <td>
        <button onClick={() => onRemove(ticker)} className="text-xs text-gray-400 hover:text-red-400" aria-label={`Remove ${ticker} from portfolio`}>
          Remove
        </button>
      </td>
    </tr>
  );
}

// Other historical BUY votes (Strong agreement) not already held.
function WhatToBuyNext({ portfolioTickers }) {
  const { data: overviewData, loading, error } = useApi("/overview");
  const suggestions = useMemo(() => (overviewData?.data || [])
    .filter(row => row.overall_signal === "BUY" && row.agreement_level === "Strong" && !portfolioTickers.includes(row.ticker))
    .sort((a, b) => a.ticker.localeCompare(b.ticker))
    .slice(0, 5), [overviewData, portfolioTickers]);
  return (
    <section className="card" aria-labelledby="other-votes-title">
      <h2 id="other-votes-title" className="text-sm font-semibold">Other historical BUY votes</h2>
      <p className="mt-1 text-xs text-gray-400">Strong agreement, not in your portfolio. Agreement and mean P(up) are not measured accuracy.</p>
      <p className="mt-2 text-xs text-amber-300">These votes come from a historical snapshot and are not current trading instructions.</p>
      {loading ? <p role="status" className="mt-3 text-sm text-gray-400">Loading…</p>
        : error ? <p role="alert" className="mt-3 text-sm text-red-400">Could not load suggestions: {error}</p>
        : !suggestions.length ? <p className="mt-3 text-sm text-gray-400">No matching BUY votes in the historical snapshot.</p>
        : (
          <table className="data-table mt-3">
            <thead><tr><th scope="col">Instrument</th><th scope="col" className="!text-right">Mean P(up)</th></tr></thead>
            <tbody>
              {suggestions.map(row => (
                <tr key={row.ticker}>
                  <th scope="row" className="text-left">
                    <Link to={`/detail/${row.ticker}`} className="font-mono font-medium text-white hover:text-indigo-300">{row.ticker}</Link>
                    <span className="block text-xs font-normal text-gray-400">{companyName(row.ticker)}</span>
                  </th>
                  <td className="text-right">{row.overall_confidence == null ? "—" : `${row.overall_confidence}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
    </section>
  );
}

// Categorical allocation colours, distinct from BUY/SELL/HOLD meaning colours.
const ALLOCATION_COLORS = ["#4F86E4", "#C28E37", "#8B6FD6", "#3E9C9C", "#B5657F", "#7F8C3A", "#5A6E8C", "#9A7B5B"];

// ── Main Component ─────────────────────────────────────────────────────────────

export default function Portfolio() {
  const { user } = useAuth();
  const [holdings,    setHoldings]    = useState(loadPortfolio);
  const [formTicker,  setFormTicker]  = useState("");
  const [formShares,  setFormShares]  = useState("");
  const [formPrice,   setFormPrice]   = useState("");
  const [formError,   setFormError]   = useState("");
  const [holdingStats, setHoldingStats] = useState({}); // ticker -> {value, costBasis, plAmt, todaysPlAmt}
  const [importPrompt, setImportPrompt] = useState(false);

  const { data: tickerData } = useApi("/tickers");
  const availableTickers = tickerData?.tickers || [];

  const updateStats = useCallback((ticker, stats) => {
    setHoldingStats(prev => ({ ...prev, [ticker]: stats }));
  }, []);

  // On sign-in, load holdings from Supabase instead of localStorage. If the
  // account has none yet but this browser has guest-mode holdings, offer a
  // one-time, non-destructive import rather than silently losing them.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("portfolio_holdings")
        .select("ticker, shares, buy_price")
        .order("created_at");
      if (cancelled) return;
      if (error) {
        console.error("Failed to load portfolio from Supabase:", error);
        return;
      }
      const remote = data.map(r => ({ ticker: r.ticker, shares: r.shares, buyPrice: r.buy_price }));
      setHoldings(remote);

      const local = loadPortfolio();
      if (remote.length === 0 && local.length > 0) setImportPrompt(true);
    })();
    return () => { cancelled = true; };
  }, [user]);

  async function importLocalHoldings() {
    const local = loadPortfolio();
    setImportPrompt(false);
    if (!user || local.length === 0) return;
    const rows = local.map(h => ({
      user_id: user.id, ticker: h.ticker, shares: h.shares, buy_price: h.buyPrice,
    }));
    const { error } = await supabase
      .from("portfolio_holdings")
      .upsert(rows, { onConflict: "user_id,ticker" });
    if (error) {
      console.error("Failed to import local holdings:", error);
      return;
    }
    setHoldings(local);
  }

  // Portfolio-wide KPIs — real aggregates from each row's live-fetched price.
  // No "Win Rate" card here: that would need historical trade outcomes we
  // don't track, so it's left out rather than invented.
  const portfolioSummary = useMemo(() => {
    const rows = holdings.map(h => holdingStats[h.ticker]).filter(Boolean);
    if (rows.length === 0) return null;
    const totalValue     = rows.reduce((s, r) => s + r.value, 0);
    const totalCostBasis = rows.reduce((s, r) => s + r.costBasis, 0);
    const totalPlAmt     = rows.reduce((s, r) => s + r.plAmt, 0);
    const todaysPlAmt = rows.every(r => r.todaysPlAmt != null) ? rows.reduce((s, r) => s + r.todaysPlAmt, 0) : null;
    const totalReturnPct = totalCostBasis > 0 ? (totalPlAmt / totalCostBasis) * 100 : 0;
    return { totalValue, totalPlAmt, totalReturnPct, todaysPlAmt, pricedCount: rows.length };
  }, [holdings, holdingStats]);

  // Guest mode only — logged-in holdings persist to Supabase directly from
  // addHolding/removeHolding below, not via a watch-and-sync effect, so
  // localStorage (and guest mode) stays completely untouched once signed in.
  useEffect(() => {
    if (!user) savePortfolio(holdings);
  }, [holdings, user]);

  async function addHolding() {
    setFormError("");
    const ticker   = formTicker.trim().toUpperCase();
    const shares   = parseFloat(formShares);
    const buyPrice = parseFloat(formPrice);

    if (!ticker)           return setFormError("Please select a ticker.");
    if (!availableTickers.includes(ticker))
                           return setFormError(`${ticker} is not available in QuantSight.`);
    if (isNaN(shares) || shares <= 0)
                           return setFormError("Shares must be a positive number.");
    if (isNaN(buyPrice) || buyPrice <= 0)
                           return setFormError("Buy price must be a positive number.");
    if (holdings.find(h => h.ticker === ticker))
                           return setFormError(`${ticker} is already in your portfolio.`);

    setHoldings(prev => [...prev, { ticker, shares, buyPrice }]);
    setFormTicker("");
    setFormShares("");
    setFormPrice("");

    if (user) {
      const { error } = await supabase.from("portfolio_holdings").insert({
        user_id: user.id, ticker, shares, buy_price: buyPrice,
      });
      if (error) console.error("Failed to save holding to Supabase:", error);
    }
  }

  async function removeHolding(ticker) {
    setHoldings(prev => prev.filter(h => h.ticker !== ticker));

    if (user) {
      const { error } = await supabase.from("portfolio_holdings").delete().eq("ticker", ticker);
      if (error) console.error("Failed to delete holding from Supabase:", error);
    }
  }

  const portfolioTickers = holdings.map(h => h.ticker);
  const money = (v) => `$${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const signed = (v, text) => `${v >= 0 ? "+" : "−"}${text(Math.abs(v))}`;
  const allocation = holdings
    .map((h, i) => ({ ticker: h.ticker, value: holdingStats[h.ticker]?.value, color: ALLOCATION_COLORS[i % ALLOCATION_COLORS.length] }))
    .filter(a => Number.isFinite(a.value) && a.value > 0);
  const allocated = allocation.reduce((s, a) => s + a.value, 0);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {importPrompt && (
        <div role="status" className="border border-gray-700 rounded px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span>You have holdings saved on this device from before signing in. Import them into your account?</span>
          <div className="flex items-center gap-2">
            <button onClick={importLocalHoldings} className="btn-primary text-xs px-3 py-1.5">Import</button>
            <button onClick={() => setImportPrompt(false)} className="text-xs text-gray-400 hover:text-gray-200 px-2">Dismiss</button>
          </div>
        </div>
      )}

      <header className="page-heading">
        <div>
          <h1>Portfolio</h1>
          <p>Track your holdings at current quotes and see each instrument&apos;s dated historical model vote.</p>
        </div>
      </header>

      {!user && (
        <p className="text-sm text-gray-400 border-l-2 border-gray-700 pl-3">
          Guest mode: this portfolio is saved in this browser only. <Link to="/login" className="text-indigo-300 hover:text-indigo-200">Sign in</Link> to sync it across devices.
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="card lg:col-span-2" aria-labelledby="portfolio-overview-title">
          <h2 id="portfolio-overview-title" className="text-sm font-semibold">Portfolio overview</h2>
          {holdings.length === 0 ? (
            <p className="mt-3 text-sm text-gray-400">Your portfolio is empty. Add a holding to see its value and return.</p>
          ) : (
            <>
              <dl className="mt-3 flex flex-wrap gap-x-10 gap-y-3">
                <div><dt className="text-xs text-gray-400">Total value</dt>
                  <dd className="mt-0.5 text-2xl font-semibold tabular-nums">{portfolioSummary ? money(portfolioSummary.totalValue) : "Loading…"}</dd>
                  {portfolioSummary && <dd className="text-xs text-gray-400">{portfolioSummary.pricedCount} of {holdings.length} priced</dd>}</div>
                <div><dt className="text-xs text-gray-400">Total return</dt>
                  <dd className={`mt-0.5 text-2xl font-semibold tabular-nums ${!portfolioSummary ? "" : portfolioSummary.totalPlAmt >= 0 ? "text-green-400" : "text-red-400"}`}>
                    {portfolioSummary ? signed(portfolioSummary.totalReturnPct, v => `${v.toFixed(2)}%`) : "Loading…"}</dd>
                  {portfolioSummary && <dd className="text-xs text-gray-400">{signed(portfolioSummary.totalPlAmt, money)} since purchase</dd>}</div>
                <div><dt className="text-xs text-gray-400">Daily quote P&amp;L</dt>
                  <dd className="mt-0.5 text-2xl font-semibold tabular-nums">{portfolioSummary?.todaysPlAmt == null ? "Unavailable" : signed(portfolioSummary.todaysPlAmt, money)}</dd>
                  <dd className="text-xs text-gray-400">live-priced holdings only</dd></div>
              </dl>
              {allocation.length > 0 && (
                <div className="mt-5">
                  <h3 className="text-xs text-gray-400">Allocation by current value</h3>
                  <div className="mt-2 flex h-2 gap-0.5" aria-hidden="true">
                    {allocation.map(a => <span key={a.ticker} className="rounded-sm" style={{ width: `${(100 * a.value) / allocated}%`, background: a.color }} />)}
                  </div>
                  <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs">
                    {allocation.map(a => (
                      <li key={a.ticker} className="tabular-nums">
                        <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ background: a.color }} aria-hidden="true" />
                        <span className="font-mono">{a.ticker}</span> <span className="text-gray-400">{((100 * a.value) / allocated).toFixed(1)}%</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </section>

        <section className="card" aria-labelledby="add-holding-title">
          <h2 id="add-holding-title" className="text-sm font-semibold">Add a holding</h2>
          <form className="mt-3 space-y-3" onSubmit={e => { e.preventDefault(); addHolding(); }} noValidate>
            <div>
              <label htmlFor="holding-ticker" className="text-xs text-gray-400 mb-1 block">Ticker</label>
              <select id="holding-ticker" className="input w-full" value={formTicker} onChange={e => setFormTicker(e.target.value)}>
                <option value="">Select a ticker</option>
                {availableTickers.filter(t => !portfolioTickers.includes(t)).map(t => (
                  <option key={t} value={t}>{t}{companyName(t) ? ` — ${companyName(t)}` : ""}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="holding-shares" className="text-xs text-gray-400 mb-1 block">Number of shares</label>
                <input id="holding-shares" className="input w-full" type="number" min="0.01" step="0.01" placeholder="10"
                  value={formShares} onChange={e => setFormShares(e.target.value)} />
              </div>
              <div>
                <label htmlFor="holding-price" className="text-xs text-gray-400 mb-1 block">Buy price (USD)</label>
                <input id="holding-price" className="input w-full" type="number" min="0.01" step="0.01" placeholder="150.00"
                  value={formPrice} onChange={e => setFormPrice(e.target.value)} />
              </div>
            </div>
            {formError && <p role="alert" className="text-red-400 text-xs">{formError}</p>}
            <button type="submit" className="btn-primary w-full">Add holding</button>
          </form>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="card lg:col-span-2 !p-0 overflow-hidden" aria-labelledby="holdings-title">
          <div className="px-5 pt-5 pb-3">
            <h2 id="holdings-title" className="text-sm font-semibold">Your holdings</h2>
            <p className="mt-1 text-xs text-gray-400">
              Prices come live from Yahoo Finance where available (marked live); otherwise the last dataset price (Dec 2024) is shown.
              Model votes are saved historical outputs, not current trading instructions.
            </p>
          </div>
          {holdings.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-gray-400">Your portfolio is empty.</p>
          ) : (
            <div className="relative overflow-x-auto">
              <table className="data-table min-w-[44rem]">
                <thead>
                  <tr>
                    <th scope="col">Ticker</th>
                    <th scope="col" className="!text-right">Shares</th>
                    <th scope="col" className="!text-right">Buy price</th>
                    <th scope="col" className="!text-right">Current price</th>
                    <th scope="col" className="!text-right">P&amp;L</th>
                    <th scope="col">Model vote</th>
                    <th scope="col">Signal date</th>
                    <th scope="col"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {holdings.map(h => <HoldingRow key={h.ticker} holding={h} onRemove={removeHolding} onStats={updateStats} />)}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <WhatToBuyNext portfolioTickers={portfolioTickers} />
      </div>
    </div>
  );
}
