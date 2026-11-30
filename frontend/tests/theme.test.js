import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTheme } from "../src/lib/theme.js";
import { matchTicker } from "../src/data/companyNames.js";

test("only light and dark are themes; anything else is dark", () => {
  assert.equal(normalizeTheme("light"), "light");
  assert.equal(normalizeTheme("dark"), "dark");
  for (const value of [null, undefined, "", "LIGHT", "blue"]) assert.equal(normalizeTheme(value), "dark");
});

test("search resolves tickers, datalist labels and unique company names", () => {
  assert.equal(matchTicker("aapl"), "AAPL");
  assert.equal(matchTicker("  NVDA "), "NVDA");
  assert.equal(matchTicker("MSFT — Microsoft Corp."), "MSFT");
  assert.equal(matchTicker("apple"), "AAPL");
  assert.equal(matchTicker("costco"), "COST");
});

test("unknown or ambiguous searches do not guess", () => {
  assert.equal(matchTicker(""), null);
  assert.equal(matchTicker("BRK.B"), null);
  assert.equal(matchTicker("inc"), null);
});
