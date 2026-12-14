import { sql } from "../lib/db.js";
import { purgeOrphans } from "../lib/photos.js";
import { json, unauthorized, validCron } from "../lib/http.js";

/** Daily Vercel Cron: one tiny query so the free Supabase project never pauses for inactivity. */
export async function GET(req: Request): Promise<Response> {
  if (!validCron(req.headers.get("authorization"))) return unauthorized();
  try {
    await sql()`select count(*) from sessions`;
    const purged = await purgeOrphans();
    return json({ ok: true, purged });
  } catch (e) {
    console.error(e);
    return json({ error: "database unavailable" }, 503);
  }
}
