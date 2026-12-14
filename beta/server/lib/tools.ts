import { randomUUID } from "node:crypto";
import * as db from "./db.js";
import { formatMinutes, isoDate, local, parseDate, summarize, weekOf, zoned } from "./week.js";

export class ToolError extends Error {}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** How a session reads to Claude: Israel-time date and clock times. */
export function present(s: db.SessionRow) {
  const a = local(s.started_at), b = local(s.ended_at);
  const hm = (p: { h: number; min: number }) => `${String(p.h).padStart(2, "0")}:${String(p.min).padStart(2, "0")}`;
  return {
    id: s.id,
    date: isoDate(s.started_at),
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][a.weekday],
    start: hm(a),
    end: hm(b),
    minutes: s.minutes,
    duration: formatMinutes(s.minutes),
    source: s.source,
  };
}

async function weekReport(around: Date, now: Date) {
  const week = weekOf(around);
  const rows = await db.sessionsBetween(week.start, week.end);
  const current = week.start <= now && now < week.end;
  const summary = summarize(rows.map((r) => r.minutes), week, current ? now : week.end);
  return { summary, sessions: rows.map(present), current };
}

export async function logSession(args: Record<string, unknown>, now = new Date()) {
  const date = parseDate(String(args.date ?? ""));
  if (!date) throw new ToolError("date must be YYYY-MM-DD, e.g. 2026-11-09");
  const minutes = args.minutes;
  if (typeof minutes !== "number" || !Number.isInteger(minutes) || minutes < 1 || minutes > 720) {
    throw new ToolError("minutes must be a whole number from 1 to 720");
  }
  const time = String(args.start_time ?? "18:00");
  const tm = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!tm) throw new ToolError("start_time must be HH:MM in 24-hour time, e.g. 18:30");

  const start = zoned(date.y, date.m, date.d, +tm[1]!, +tm[2]!);
  if (start.getTime() > now.getTime() + 60_000) throw new ToolError("That session would start in the future.");
  const end = new Date(start.getTime() + minutes * 60_000);

  const row = { id: randomUUID(), started_at: start, ended_at: end, minutes, source: "claude" as const, updated_at: now };
  await db.insertSession(row);
  const report = await weekReport(start, now);
  return { logged: present({ ...row, deleted_at: null }), week: report.summary };
}

export async function listWeek(args: Record<string, unknown>, now = new Date()) {
  let around = now;
  if (args.date !== undefined) {
    const d = parseDate(String(args.date));
    if (!d) throw new ToolError("date must be YYYY-MM-DD");
    around = zoned(d.y, d.m, d.d, 12);
  }
  const r = await weekReport(around, now);
  return { week_start: r.summary.week_start, week_end: r.summary.week_end, total: r.summary.total, total_minutes: r.summary.total_minutes, sessions: r.sessions };
}

export async function weekTotal(now = new Date()) {
  const r = await weekReport(now, now);
  return { ...r.summary, note: "Counts logged sessions only; a check-in still running on the phone is added when it ends." };
}

export async function removeSession(args: Record<string, unknown>) {
  const id = String(args.id ?? "");
  if (!UUID.test(id)) throw new ToolError("id must be a session id from list_week");
  const row = await db.deleteSession(id.toLowerCase());
  if (!row) throw new ToolError("No session with that id (it may already be deleted).");
  return { deleted: present(row) };
}
