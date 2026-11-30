// Shared finance labels and states. BUY/SELL/HOLD always carry text, never colour alone.
const SIGNAL_STYLE = { BUY: "text-green-400", SELL: "text-red-400", HOLD: "text-amber-300" };
const ARROW = { BUY: "▲", SELL: "▼", HOLD: "◆" };
const RISK_STYLE = { Low: "text-gray-300", Medium: "text-amber-300", High: "text-red-300" };

export function Signal({ value, className = "" }) {
  if (!value || value === "N/A") return <span className="text-gray-500">—</span>;
  return (
    <span className={`font-medium whitespace-nowrap ${SIGNAL_STYLE[value] || ""} ${className}`}>
      <span aria-hidden="true" className="text-[10px] mr-1">{ARROW[value]}</span>{value}
    </span>
  );
}

export function Risk({ value }) {
  return <span className={RISK_STYLE[value] || "text-gray-400"}>{value || "—"}</span>;
}

// Percent already on a 0–100 scale.
export const pct = (v, digits = 1) => (Number.isFinite(Number(v)) && v !== null ? `${Number(v).toFixed(digits)}%` : "—");

export function Failure({ message, retry }) {
  return (
    <div role="alert" className="py-4 text-sm text-gray-300">
      <p>{message}</p>
      {retry && <button onClick={retry} className="btn-secondary mt-3">Try again</button>}
    </div>
  );
}

export function Waiting({ isSlow, label }) {
  return (
    <p role="status" className="py-4 text-sm text-gray-400">
      {isSlow ? "Still waiting. The server may be starting or busy." : label}
    </p>
  );
}
