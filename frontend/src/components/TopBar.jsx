import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { COMPANY_NAMES, matchTicker } from "../data/companyNames";
import { useAuth } from "../context/AuthContext";
import { getTheme, setTheme } from "../lib/theme";
import Icon from "./Icon";

export default function TopBar({ onOpenNav, navOpen }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [miss, setMiss] = useState("");
  const [theme, setThemeState] = useState(getTheme);

  function search(event) {
    event.preventDefault();
    const ticker = matchTicker(query);
    if (!ticker) return setMiss(query.trim() ? `No single instrument matches “${query.trim()}”.` : "");
    setMiss("");
    setQuery("");
    navigate(`/detail/${ticker}`);
  }

  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 h-14 px-4 sm:px-6 lg:px-8 border-b border-gray-800 bg-gray-950">
      <button onClick={onOpenNav} aria-label="Open navigation menu" aria-expanded={navOpen}
        aria-controls="primary-navigation"
        className="lg:hidden w-9 h-9 flex items-center justify-center rounded text-gray-300 hover:bg-gray-800">
        <Icon name="menu" />
      </button>
      <span className="lg:hidden font-semibold text-white">QuantSight</span>

      <form role="search" onSubmit={search} className="relative flex-1 max-w-md ml-auto lg:ml-0">
        <label htmlFor="global-search" className="sr-only">Search stocks by ticker or company</label>
        <input id="global-search" list="instrument-options" value={query}
          onChange={(e) => { setQuery(e.target.value); setMiss(""); }}
          placeholder="Search stocks…" autoComplete="off"
          className="input w-full h-9 py-1.5" aria-describedby={miss ? "global-search-miss" : undefined} />
        <datalist id="instrument-options">
          {Object.entries(COMPANY_NAMES).map(([t, name]) => <option key={t} value={`${t} — ${name}`} />)}
        </datalist>
        {miss && (
          <p id="global-search-miss" role="status" className="absolute left-0 top-full mt-1 rounded border border-gray-700 bg-gray-900 px-2 py-1 text-xs text-gray-300">
            {miss}
          </p>
        )}
      </form>

      <button onClick={() => setThemeState(setTheme(theme === "dark" ? "light" : "dark"))}
        aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
        className="w-9 h-9 flex items-center justify-center rounded text-gray-300 hover:bg-gray-800 hover:text-white">
        <Icon name={theme === "dark" ? "sun" : "moon"} />
      </button>
      <Link to={user ? "/settings" : "/login"} aria-label={user ? "Account settings" : "Sign in"}
        className="w-9 h-9 flex items-center justify-center rounded text-gray-300 hover:bg-gray-800 hover:text-white">
        <Icon name="user" />
      </Link>
    </header>
  );
}
