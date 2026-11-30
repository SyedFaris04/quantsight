// Static GICS sector reference data (post-March-2023 classification) for the
// 44 tracked instruments. Factual labels for filtering, not a model output.
const BY_SECTOR = {
  Technology: ["AAPL", "MSFT", "NVDA", "ADBE", "CRM", "ORCL", "INTC", "AMD"],
  Communication: ["GOOGL", "META", "NFLX", "SNAP"],
  "Consumer discretionary": ["AMZN", "TSLA", "MCD", "NKE"],
  "Consumer staples": ["WMT", "COST", "TGT"],
  Industrials: ["UBER"],
  Financials: ["JPM", "BAC", "C", "GS", "MS", "WFC", "PYPL"],
  "Health care": ["UNH", "JNJ", "PFE", "MRNA", "ABBV", "CVS"],
  Energy: ["XOM", "CVX", "COP", "SLB", "OXY"],
  ETF: ["SPY", "QQQ", "DIA", "IWM", "GLD", "TLT"],
};

export const SECTORS = Object.keys(BY_SECTOR);
const LOOKUP = Object.fromEntries(Object.entries(BY_SECTOR).flatMap(([sector, tickers]) => tickers.map((t) => [t, sector])));

export const sectorOf = (ticker) => LOOKUP[ticker?.toUpperCase()] || null;
