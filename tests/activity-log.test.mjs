import test from "node:test";
import assert from "node:assert/strict";
import { retainRecentActivity } from "../management/activity-log.js";

test("retains the newest 200 entries and includes the new entry", () => {
  const current = Object.fromEntries(Array.from({length: 205}, (_, i) => ["old-"+i, {at: i + 1}]));
  const result = retainRecentActivity(current, "new-entry", {at: 999});
  assert.equal(Object.keys(result).length, 200);
  assert.equal(result["new-entry"].at, 999);
  assert.equal(Object.values(result).some(x => x.at === 1), false);
  assert.equal(Object.values(result).some(x => x.at === 6), true);
});
test("retention is deterministic for equal timestamps and keeps valid legacy entries", () => {
  const result = retainRecentActivity({z:{at:10},a:{at:10},bad:null,arr:[]}, "m", {at:10}, 3);
  assert.deepEqual(Object.keys(result), ["a","m","z"]);
});
test("normalizes empty or malformed stored values without losing the new entry", () => {
  assert.deepEqual(retainRecentActivity(null, "one", {at:1}), {one:{at:1}});
  assert.deepEqual(retainRecentActivity(["legacy"], "two", {at:2}), {two:{at:2}});
});
test("rejects invalid keys, entries and retention limits", () => {
  assert.throws(() => retainRecentActivity({}, "", {at:1}), TypeError);
  assert.throws(() => retainRecentActivity({}, "x", null), TypeError);
  assert.throws(() => retainRecentActivity({}, "x", {at:1}, 0), RangeError);
});
