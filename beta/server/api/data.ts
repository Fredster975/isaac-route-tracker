import { BadInput, readAll, write } from "../lib/data.js";
import { json, readJson, statsOwner, unauthorized, webOwner } from "../lib/http.js";

/** The caller's live sessions and sends. Each web token sees only its owner's rows; the Mac token sees Riley's. */
export async function GET(req: Request): Promise<Response> {
  const auth = req.headers.get("authorization");
  const owner = webOwner(auth) ?? statsOwner(auth);
  if (!owner) return unauthorized();
  try {
    return json({ ...(await readAll(owner)), user: owner, serverTime: new Date().toISOString() });
  } catch (e) {
    console.error(e);
    return json({ error: "database unavailable" }, 503);
  }
}

/** One write from the web app: { op: saveSession | deleteSession | saveSend | deleteSend, ... }, as the token's owner. */
export async function POST(req: Request): Promise<Response> {
  const owner = webOwner(req.headers.get("authorization"));
  if (!owner) return unauthorized();
  const read = await readJson(req, 16 * 1024);
  if (!read.ok) return json({ error: read.error }, read.status);
  try {
    return json(await write(read.body, owner));
  } catch (e) {
    if (e instanceof BadInput) return json({ error: e.message }, 400);
    console.error(e);
    return json({ error: "database unavailable" }, 503);
  }
}
