import test from "node:test";
import assert from "node:assert/strict";
import { retainRecentActivity } from "../management/activity-log.js";

test("retains the newest 200 entries and includes the new entry", () => {
  const current = Object.fromEntries(Array.from({length: 205}, (_, i) => ["old-"+i, {at: i + 1}]));
  const result = retainRecentActivity(current, "new-entry", {at: 999, action:"Created", details:"", admin:"owner"});
  assert.equal(Object.keys(result).length, 200);
  assert.equal(result["new-entry"].at, 999);
  assert.equal(Object.values(result).some(x => x.at === 1), false);
  assert.equal(Object.values(result).some(x => x.at === 7), true);
});
test("retention is deterministic for equal timestamps and keeps valid legacy entries", () => {
  const result = retainRecentActivity({z:{at:10},a:{at:10},bad:null,arr:[]}, "m", {at:10,action:"Updated"}, 3);
  assert.deepEqual(Object.keys(result), ["a","m","z"]);
});
test("normalizes empty or malformed stored values without losing the new entry", () => {
  assert.deepEqual(retainRecentActivity(null, "one", {at:1,action:"Created"}), {one:{at:1,action:"Created",details:"",admin:""}});
  assert.deepEqual(retainRecentActivity(["legacy"], "two", {at:2,action:"Updated"}), {two:{at:2,action:"Updated",details:"",admin:""}});
});
test("bounds new activity text fields and trims the action", () => {
  const result = retainRecentActivity({}, "bounded", {at:123,action:"  "+ "A".repeat(150),details:"D".repeat(1200),admin:"M".repeat(250)});
  assert.equal(result.bounded.action.length, 120);
  assert.equal(result.bounded.action.startsWith("A"), true);
  assert.equal(result.bounded.details.length, 1000);
  assert.equal(result.bounded.admin.length, 200);
});
test("rejects invalid keys, entries, timestamps, actions and retention limits", () => {
  assert.throws(() => retainRecentActivity({}, "", {at:1,action:"x"}), TypeError);
  assert.throws(() => retainRecentActivity({}, "x", null), TypeError);
  assert.throws(() => retainRecentActivity({}, "x", {at:0,action:"x"}), TypeError);
  assert.throws(() => retainRecentActivity({}, "x", {at:Infinity,action:"x"}), TypeError);
  assert.throws(() => retainRecentActivity({}, "x", {at:1,action:"  "}), TypeError);
  assert.throws(() => retainRecentActivity({}, "x", {at:1,action:"x"}, 0), RangeError);
});
