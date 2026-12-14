// Week math in Israel time, matching the app's WeekMath: weeks run Sunday to Saturday, goal 3h.

export const TZ = "Asia/Jerusalem";
export const GOAL = 180;

const fmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ, hourCycle: "h23",
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short",
});
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface LocalParts { y: number; m: number; d: number; h: number; min: number; weekday: number }

/** The wall-clock date and time in Israel for an instant. */
export function local(t: Date): LocalParts {
  const p: Record<string, string> = {};
  for (const { type, value } of fmt.formatToParts(t)) p[type] = value;
  return { y: +p.year!, m: +p.month!, d: +p.day!, h: +p.hour!, min: +p.minute!, weekday: DAYS.indexOf(p.weekday!) };
}

function offsetAt(t: number): number {
  const p = local(new Date(t));
  const sec = new Date(t).getUTCSeconds();
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, sec) - (t - (t % 1000));
}

/** The instant of an Israel wall-clock time (handles daylight saving). */
export function zoned(y: number, m: number, d: number, h = 0, min = 0): Date {
  const guess = Date.UTC(y, m - 1, d, h, min);
  let t = guess - offsetAt(guess);
  t = guess - offsetAt(t);
  return new Date(t);
}

/** "2026-11-09" for an instant, in Israel. */
export function isoDate(t: Date): string {
  const p = local(t);
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

/** Parses "YYYY-MM-DD" (a real calendar date) or returns null. */
export function parseDate(s: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const y = +m[1]!, mo = +m[2]!, d = +m[3]!;
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return { y, m: mo, d };
}

/** Sunday 00:00 to the next Sunday 00:00, Israel time, around an instant. */
export function weekOf(t: Date): { start: Date; end: Date } {
  const p = local(t);
  const sunday = new Date(Date.UTC(p.y, p.m - 1, p.d - p.weekday));
  const next = new Date(Date.UTC(p.y, p.m - 1, p.d - p.weekday + 7));
  return {
    start: zoned(sunday.getUTCFullYear(), sunday.getUTCMonth() + 1, sunday.getUTCDate()),
    end: zoned(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate()),
  };
}

/** "3h 5m", "45m", "2h", like the app. */
export function formatMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60), r = m % 60;
  if (h === 0) return `${r}m`;
  if (r === 0) return `${h}h`;
  return `${h}h ${r}m`;
}

export interface WeekTotal {
  week_start: string;
  week_end: string;
  total_minutes: number;
  total: string;
  goal_minutes: number;
  goal: string;
  remaining_minutes: number;
  over_goal_minutes: number;
  goal_met: boolean;
  on_pace: boolean;
  days_left: number;
  sessions: number;
}

/** This week against the goal, the way the app's home screen reports it. */
export function summarize(minutes: number[], week: { start: Date; end: Date }, now: Date): WeekTotal {
  const total = minutes.reduce((a, b) => a + b, 0);
  const span = week.end.getTime() - week.start.getTime();
  const fraction = Math.min(1, Math.max(0, (now.getTime() - week.start.getTime()) / span));
  const expected = GOAL * fraction;
  return {
    week_start: isoDate(week.start),
    week_end: isoDate(new Date(week.end.getTime() - 1)),
    total_minutes: total,
    total: formatMinutes(total),
    goal_minutes: GOAL,
    goal: formatMinutes(GOAL),
    remaining_minutes: Math.max(0, GOAL - total),
    over_goal_minutes: Math.max(0, total - GOAL),
    goal_met: total >= GOAL,
    on_pace: total + 0.5 >= expected,
    days_left: Math.max(1, Math.ceil((week.end.getTime() - now.getTime()) / 86_400_000)),
    sessions: minutes.length,
  };
}
