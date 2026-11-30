import test from "node:test";
import assert from "node:assert/strict";
import { COMPANY_NAMES } from "../src/data/companyNames.js";
import { SECTORS, sectorOf } from "../src/data/sectors.js";

test("every tracked instrument has exactly one known sector", () => {
  for (const ticker of Object.keys(COMPANY_NAMES)) assert.ok(SECTORS.includes(sectorOf(ticker)), ticker);
  assert.equal(Object.keys(COMPANY_NAMES).length, 44);
});

test("unknown tickers have no sector", () => {
  assert.equal(sectorOf("BRK.B"), null);
  assert.equal(sectorOf("aapl"), "Technology");
});
