import { sql } from "./db.js";
import type { Owner } from "./http.js";

// One photo per climb (send), stored as bytea. The phone shrinks it to about 1600px JPEG first, so rows stay ~200-400 KB.
// Photos of soft-deleted climbs are kept (so Undo brings them back) and purged after 30 days by the keepalive cron.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_BYTES = 1_500_000;

export function sendId(url: string): string | null {
  const v = new URL(url).searchParams.get("send");
  return v && UUID.test(v) ? v.toLowerCase() : null;
}

/** JPEG or WebP by magic bytes; anything else is refused. */
export function sniff(b: Uint8Array): "image/jpeg" | "image/webp" | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

export async function getPhoto(owner: Owner, id: string): Promise<{ mime: string; data: Uint8Array } | null> {
  const rows = await sql()`select mime, data from photos where send_id = ${id} and owner = ${owner}`;
  return rows[0] ? { mime: rows[0].mime as string, data: rows[0].data as Uint8Array } : null;
}

/** Saves (or replaces) the photo for a climb the caller owns. False when the climb isn't theirs or doesn't exist yet. */
export async function putPhoto(owner: Owner, id: string, mime: string, data: Uint8Array, width: number | null, height: number | null): Promise<boolean> {
  const own = await sql()`select 1 from sends where id = ${id} and owner = ${owner} and deleted_at is null`;
  if (!own.length) return false;
  await sql()`insert into photos (send_id, owner, mime, data, width, height) values (${id}, ${owner}, ${mime}, ${data}, ${width}, ${height})
    on conflict (send_id) do update set mime = excluded.mime, data = excluded.data, width = excluded.width,
      height = excluded.height, created_at = now() where photos.owner = excluded.owner`;
  return true;
}

export async function deletePhoto(owner: Owner, id: string): Promise<void> {
  await sql()`delete from photos where send_id = ${id} and owner = ${owner}`;
}

export async function purgeOrphans(): Promise<number> {
  const r = await sql()`delete from photos p using sends s where s.id = p.send_id and s.deleted_at < now() - interval '30 days'`;
  return r.count;
}
