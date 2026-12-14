import assert from "node:assert/strict";
import { test } from "node:test";
import { formatMinutes, isoDate, parseDate, summarize, weekOf, zoned } from "../lib/week.js";

test("weeks run Sunday to Sunday in Israel time", () => {
  // Monday 9 Nov 2026, 21:00 Israel (UTC+2 in winter)
  const w = weekOf(new Date("2026-11-09T19:00:00Z"));
  assert.equal(w.start.toISOString(), "2026-11-07T22:00:00.000Z"); // Sun 8 Nov 00:00 Israel
  assert.equal(w.end.toISOString(), "2026-11-14T22:00:00.000Z");
});

test("Saturday late night belongs to the week that started Sunday", () => {
  const w = weekOf(new Date("2026-11-14T21:30:00Z")); // Sat 14 Nov 23:30 Israel
  assert.equal(isoDate(w.start), "2026-11-08");
});

test("Sunday just after midnight starts a new week", () => {
  const w = weekOf(new Date("2026-11-14T22:05:00Z")); // Sun 15 Nov 00:05 Israel
  assert.equal(isoDate(w.start), "2026-11-15");
});

test("daylight saving: summer is UTC+3", () => {
  assert.equal(zoned(2026, 7, 1, 18, 0).toISOString(), "2026-07-01T15:00:00.000Z");
  assert.equal(zoned(2026, 12, 1, 18, 0).toISOString(), "2026-12-01T16:00:00.000Z");
});

test("a week spanning the October clock change is 7 days plus an hour", () => {
  const w = weekOf(new Date("2026-10-28T12:00:00Z"));
  assert.equal(isoDate(w.start), "2026-10-25");
  assert.equal((w.end.getTime() - w.start.getTime()) / 3_600_000, 169);
});

test("parseDate rejects impossible dates", () => {
  assert.deepEqual(parseDate("2026-11-09"), { y: 2026, m: 11, d: 9 });
  assert.equal(parseDate("2026-02-30"), null);
  assert.equal(parseDate("9/11/2026"), null);
});

test("summary against the 3h goal", () => {
  const week = weekOf(new Date("2026-11-11T10:00:00Z"));
  const s = summarize([85, 40], week, new Date("2026-11-11T10:00:00Z"));
  assert.equal(s.total, "2h 5m");
  assert.equal(s.remaining_minutes, 55);
  assert.equal(s.goal_met, false);
  assert.equal(s.days_left, 4);
  assert.equal(summarize([200], week, week.start).over_goal_minutes, 20);
  assert.equal(formatMinutes(180), "3h");
});
