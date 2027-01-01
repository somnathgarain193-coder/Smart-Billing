import test from "node:test";
import assert from "node:assert/strict";
import { csvCell } from "../management/csv-export.js";

test("CSV cells quote commas, quotes and line breaks", () => {
  assert.equal(csvCell('Shop, "North"\nLine 2'), '"Shop, ""North""\nLine 2"');
});

test("CSV cells neutralize spreadsheet formula prefixes after whitespace and controls", () => {
  for (const value of [
    "=1+1",
    "+SUM(A1:A2)",
    "-1+2",
    "@SUM(A1)",
    '  =HYPERLINK("https://example.com","open")',
    "\t=1+1",
    "\r\n+SUM(A1:A2)",
    "\u00a0=1+1",
    "\u2003@SUM(A1)"
  ]) {
    assert.equal(csvCell(value).startsWith('"\''), true,
      "unsafe formula prefix: " + JSON.stringify(value));
  }
});

test("CSV cells preserve numeric values and ordinary text", () => {
  assert.equal(csvCell(-125), '"-125"');
  assert.equal(csvCell(499), '"499"');
  assert.equal(csvCell("CounterStock"), '"CounterStock"');
  assert.equal(csvCell("Shop = Central"), '"Shop = Central"');
  assert.equal(csvCell(null), '""');
});
