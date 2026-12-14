import postgres from "postgres";

/** One climbing session as stored. Times are ISO strings; deleted rows keep deleted_at so deletes sync. */
export interface SessionRow {
  id: string;
  started_at: Date;
  ended_at: Date;
  minutes: number;
  source: "timer" | "manual" | "claude";
  updated_at: Date;
  deleted_at: Date | null;
}

let client: postgres.Sql | null = null;

/** Connects as walltime_api through Supabase's transaction pooler; that login can only touch `sessions` and `sends`. The connector and the old iPhone sync only see Riley's rows. */
export function sql(): postgres.Sql {
  if (client) return client;
  const host = process.env.DB_HOST, password = process.env.DB_PASSWORD, ref = process.env.SUPABASE_PROJECT_REF;
  if (!host || !password || !ref) throw new Error("Database is not configured");
  client = postgres({
    host, port: 6543, database: "postgres", username: `walltime_api.${ref}`, password,
    ssl: "require", prepare: false, max: 1, idle_timeout: 20, connect_timeout: 10,
  });
  return client;
}

const COLUMNS = "id, started_at, ended_at, minutes, source, updated_at, deleted_at";

export async function sessionsBetween(start: Date, end: Date): Promise<SessionRow[]> {
  return sql().unsafe<SessionRow[]>(
    `select ${COLUMNS} from sessions where owner = 'riley' and deleted_at is null and started_at >= $1 and started_at < $2 order by started_at`,
    [start, end],
  );
}

export async function allSessions(): Promise<SessionRow[]> {
  return sql().unsafe<SessionRow[]>(`select ${COLUMNS} from sessions where owner = 'riley' order by started_at`);
}

export async function insertSession(s: Omit<SessionRow, "deleted_at">): Promise<void> {
  await sql()`insert into sessions (id, started_at, ended_at, minutes, source, updated_at, synced_at)
    values (${s.id}, ${s.started_at}, ${s.ended_at}, ${s.minutes}, ${s.source}, ${s.updated_at}, now())`;
}

/** Soft delete. Returns the row as it was, or null when there was no live session with that id. */
export async function deleteSession(id: string): Promise<SessionRow | null> {
  const rows = await sql().unsafe<SessionRow[]>(
    `update sessions set deleted_at = now(), updated_at = now(), synced_at = now()
     where id = $1 and owner = 'riley' and deleted_at is null returning ${COLUMNS}`,
    [id],
  );
  return rows[0] ?? null;
}

/** Writes each incoming row unless the stored copy is as new or newer (last write wins on updated_at). */
export async function upsertNewer(rows: SessionRow[]): Promise<number> {
  let written = 0;
  for (const r of rows) {
    const res = await sql()`
      insert into sessions (id, started_at, ended_at, minutes, source, updated_at, deleted_at, synced_at)
      values (${r.id}, ${r.started_at}, ${r.ended_at}, ${r.minutes}, ${r.source}, ${r.updated_at}, ${r.deleted_at}, now())
      on conflict (id) do update set
        started_at = excluded.started_at, ended_at = excluded.ended_at, minutes = excluded.minutes,
        source = excluded.source, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at, synced_at = now()
      where sessions.updated_at < excluded.updated_at and sessions.owner = 'riley'`;
    written += res.count;
  }
  return written;
}
