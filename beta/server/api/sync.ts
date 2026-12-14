import { json, readJson, unauthorized, validSyncToken } from "../lib/http.js";
import { sync } from "../lib/sync.js";

/** The iPhone app's two-way sync. Authorization: Bearer <SYNC_TOKEN>. */
export async function POST(req: Request): Promise<Response> {
  if (!validSyncToken(req.headers.get("authorization"))) return unauthorized();
  const read = await readJson(req, 2 * 1024 * 1024);
  if (!read.ok) return json({ error: read.error }, read.status);
  try {
    const r = await sync(read.body);
    return json(r.body, r.status);
  } catch (e) {
    console.error(e);
    return json({ error: "database unavailable" }, 503);
  }
}
