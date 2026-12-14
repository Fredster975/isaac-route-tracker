import { sql } from "./db.js";
import type { Owner } from "./http.js";

// The web app's data: sessions (shared with the connector and the old iPhone app) and sends (climbs logged
// during a session). Everything is small, so reads return all live rows and the client does the math.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const LEVELS = ["pink", "green", "yellow", "red", "blue", "white", "lightblue", "orange", "brown", "lime", "black"] as const;
export const SECTORS = ["shapirit", "mirror", "shiitake", "swiss", "training"] as const;
export const RESULTS = ["flash", "send", "project"] as const;
/** Hold colour, separate from the level (Isaac grades with tags; the holds themselves can be any colour). */
export const HOLDS = ["red", "orange", "yellow", "lime", "green", "lightblue", "blue", "purple", "pink", "white", "grey", "black", "brown"] as const;

export class BadInput extends Error {}

export interface WebSession { id: string; start: string; end: string; minutes: number; source: string }
export interface WebSend {
  id: string; sessionId: string | null; climbedAt: string; level: string; sector: string | null;
  result: string; attempts: number | null; notes: string | null; hasPhoto: boolean; holdColor: string | null;
}

function uuid(v: unknown, field: string): string {
  if (typeof v !== "string" || !UUID.test(v)) throw new BadInput(`${field} must be a UUID`);
  return v.toLowerCase();
}

function instant(v: unknown, field: string, now: Date): Date {
  const d = typeof v === "string" ? new Date(v) : null;
  if (!d || Number.isNaN(d.getTime())) throw new BadInput(`${field} must be an ISO date-time`);
  if (d.getTime() > now.getTime() + 10 * 60_000) throw new BadInput(`${field} is in the future`);
  if (d.getTime() < Date.UTC(2020, 0, 1)) throw new BadInput(`${field} is too far back`);
  return d;
}

function oneOf<T extends readonly string[]>(v: unknown, list: T, field: string): T[number] {
  if (typeof v !== "string" || !list.includes(v)) throw new BadInput(`${field} must be one of ${list.join(", ")}`);
  return v;
}

export async function readAll(owner: Owner): Promise<{ sessions: WebSession[]; sends: WebSend[] }> {
  // One after the other: two pipelined queries on the single pooled connection can stall the transaction pooler.
  const sessions = await sql()`select id, started_at, ended_at, minutes, source from sessions where owner = ${owner} and deleted_at is null order by started_at`;
  const sends = await sql()`select s.id, s.session_id, s.climbed_at, s.level, s.sector, s.result, s.attempts, s.notes, s.hold_color, (p.send_id is not null) as has_photo
    from sends s left join photos p on p.send_id = s.id where s.owner = ${owner} and s.deleted_at is null order by s.climbed_at`;
  return {
    sessions: sessions.map((r) => ({
      id: r.id, start: (r.started_at as Date).toISOString(), end: (r.ended_at as Date).toISOString(),
      minutes: r.minutes as number, source: r.source as string,
    })),
    sends: sends.map((r) => ({
      id: r.id, sessionId: r.session_id ?? null, climbedAt: (r.climbed_at as Date).toISOString(), level: r.level,
      sector: r.sector ?? null, result: r.result, attempts: r.attempts ?? null, notes: r.notes ?? null, hasPhoto: !!r.has_photo, holdColor: r.hold_color ?? null,
    })),
  };
}

/** Applies one write from the web app. Throws BadInput for anything malformed. */
export async function write(body: unknown, owner: Owner, now = new Date()): Promise<unknown> {
  const b = (body ?? {}) as Record<string, unknown>;
  switch (b.op) {
    case "saveSession": {
      const id = uuid(b.id, "id");
      const start = instant(b.start, "start", now), end = instant(b.end, "end", now);
      const source = oneOf(b.source, ["timer", "manual"] as const, "source");
      const minutes = b.minutes;
      if (typeof minutes !== "number" || !Number.isInteger(minutes) || minutes < 1 || minutes > 720) throw new BadInput("minutes must be 1 to 720");
      if (end.getTime() < start.getTime()) throw new BadInput("end is before start");
      const res = await sql()`insert into sessions (id, owner, started_at, ended_at, minutes, source, updated_at, synced_at)
        values (${id}, ${owner}, ${start}, ${end}, ${minutes}, ${source}, now(), now())
        on conflict (id) do update set started_at = excluded.started_at, ended_at = excluded.ended_at,
          minutes = excluded.minutes, updated_at = now(), deleted_at = null, synced_at = now()
        where sessions.owner = excluded.owner`;
      if (res.count === 0) throw new BadInput("id belongs to someone else");
      return { saved: id };
    }
    case "deleteSession": {
      const id = uuid(b.id, "id");
      await sql()`update sessions set deleted_at = now(), updated_at = now(), synced_at = now() where id = ${id} and owner = ${owner} and deleted_at is null`;
      await sql()`update sends set deleted_at = now(), updated_at = now() where session_id = ${id} and owner = ${owner} and deleted_at is null`;
      return { deleted: id };
    }
    case "saveSend": {
      const id = uuid(b.id, "id");
      const sessionId = b.sessionId == null ? null : uuid(b.sessionId, "sessionId");
      const climbedAt = instant(b.climbedAt, "climbedAt", now);
      const level = oneOf(b.level, LEVELS, "level");
      const sector = b.sector == null ? null : oneOf(b.sector, SECTORS, "sector");
      const result = oneOf(b.result, RESULTS, "result");
      const holdColor = b.holdColor == null ? null : oneOf(b.holdColor, HOLDS, "holdColor");
      const attempts = b.attempts == null ? null : b.attempts;
      if (attempts !== null && (typeof attempts !== "number" || !Number.isInteger(attempts) || attempts < 1 || attempts > 200)) throw new BadInput("attempts must be 1 to 200");
      const notes = b.notes == null || b.notes === "" ? null : b.notes;
      if (notes !== null && (typeof notes !== "string" || notes.length > 500)) throw new BadInput("notes must be under 500 characters");
      const res = await sql()`insert into sends (id, owner, session_id, climbed_at, level, sector, result, attempts, notes, hold_color, updated_at)
        values (${id}, ${owner}, ${sessionId}, ${climbedAt}, ${level}, ${sector}, ${result}, ${attempts}, ${notes}, ${holdColor}, now())
        on conflict (id) do update set session_id = excluded.session_id, climbed_at = excluded.climbed_at,
          level = excluded.level, sector = excluded.sector, result = excluded.result, attempts = excluded.attempts,
          notes = excluded.notes, hold_color = excluded.hold_color, updated_at = now(), deleted_at = null
        where sends.owner = excluded.owner`;
      if (res.count === 0) throw new BadInput("id belongs to someone else");
      return { saved: id };
    }
    case "deleteSend": {
      const id = uuid(b.id, "id");
      await sql()`update sends set deleted_at = now(), updated_at = now() where id = ${id} and owner = ${owner} and deleted_at is null`;
      return { deleted: id };
    }
    default:
      throw new BadInput("op must be saveSession, deleteSession, saveSend or deleteSend");
  }
}
