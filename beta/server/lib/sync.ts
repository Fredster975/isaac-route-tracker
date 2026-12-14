import * as db from "./db.js";

// The app sends every session it has (plus deletes) and gets every stored row back. A few hundred rows a year,
// so no cursors: both sides merge by id, newest updated_at wins.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SOURCES = new Set(["timer", "manual", "claude"]);

export interface WireSession {
  id: string;
  start: string;
  end: string;
  minutes: number;
  source: string;
  updatedAt: string;
  deletedAt?: string | null;
}

function date(s: unknown): Date | null {
  if (typeof s !== "string") return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Validates one incoming session; null when it is malformed. */
export function parseWire(w: unknown, now: Date): db.SessionRow | null {
  const s = (w ?? {}) as Partial<WireSession>;
  const start = date(s.start), end = date(s.end), updated = date(s.updatedAt);
  const deleted = s.deletedAt == null ? null : date(s.deletedAt);
  if (typeof s.id !== "string" || !UUID.test(s.id) || !start || !end || !updated) return null;
  if (s.deletedAt != null && !deleted) return null;
  if (typeof s.minutes !== "number" || !Number.isInteger(s.minutes) || s.minutes < 1 || s.minutes > 1440) return null;
  if (typeof s.source !== "string" || !SOURCES.has(s.source)) return null;
  // A clock far ahead would win every future merge; clamp it to now.
  const updated_at = updated.getTime() > now.getTime() + 5 * 60_000 ? now : updated;
  return {
    id: s.id.toLowerCase(), started_at: start, ended_at: end, minutes: s.minutes,
    source: s.source as db.SessionRow["source"], updated_at, deleted_at: deleted,
  };
}

export function toWire(r: db.SessionRow): WireSession {
  return {
    id: r.id, start: r.started_at.toISOString(), end: r.ended_at.toISOString(), minutes: r.minutes,
    source: r.source, updatedAt: r.updated_at.toISOString(), deletedAt: r.deleted_at ? r.deleted_at.toISOString() : null,
  };
}

export async function sync(body: unknown, now = new Date()) {
  const incoming = (body as { sessions?: unknown })?.sessions;
  if (!Array.isArray(incoming) || incoming.length > 5000) return { status: 400, body: { error: "sessions must be an array" } };
  const rows: db.SessionRow[] = [];
  let rejected = 0;
  for (const w of incoming) {
    const r = parseWire(w, now);
    if (r) rows.push(r); else rejected++;
  }
  const written = await db.upsertNewer(rows);
  const all = await db.allSessions();
  return { status: 200, body: { written, rejected, sessions: all.map(toWire), serverTime: now.toISOString() } };
}
