import { json, statsOwner, unauthorized, webOwner } from "../lib/http.js";
import { deletePhoto, getPhoto, MAX_BYTES, putPhoto, sendId, sniff } from "../lib/photos.js";

const fail = (e: unknown) => { console.error(e); return json({ error: "database unavailable" }, 503); };

/** GET /api/photo?send=<id>: the climb's photo. Web token (own climbs) or the Mac's stats token (Riley's). */
export async function GET(req: Request): Promise<Response> {
  const auth = req.headers.get("authorization");
  const owner = webOwner(auth) ?? statsOwner(auth);
  if (!owner) return unauthorized();
  const id = sendId(req.url);
  if (!id) return json({ error: "send must be a climb id" }, 400);
  try {
    const p = await getPhoto(owner, id);
    if (!p) return json({ error: "no photo" }, 404);
    return new Response(Buffer.from(p.data), { headers: { "Content-Type": p.mime, "Cache-Control": "private, max-age=31536000, immutable" } });
  } catch (e) { return fail(e); }
}

/** PUT /api/photo?send=<id>&w=&h=: raw JPEG/WebP body, up to 1.5 MB. The climb must already be saved. */
export async function PUT(req: Request): Promise<Response> {
  const owner = webOwner(req.headers.get("authorization"));
  if (!owner) return unauthorized();
  const id = sendId(req.url);
  if (!id) return json({ error: "send must be a climb id" }, 400);
  const buf = new Uint8Array(await req.arrayBuffer());
  if (buf.length > MAX_BYTES) return json({ error: "photo too large" }, 413);
  const mime = sniff(buf);
  if (!mime) return json({ error: "photo must be JPEG or WebP" }, 415);
  const q = new URL(req.url).searchParams, dim = (k: string) => { const n = Number(q.get(k)); return Number.isInteger(n) && n > 0 && n < 10000 ? n : null; };
  try {
    if (!(await putPhoto(owner, id, mime, buf, dim("w"), dim("h")))) return json({ error: "climb not found (save it first)" }, 409);
    return json({ saved: id });
  } catch (e) { return fail(e); }
}

export async function DELETE(req: Request): Promise<Response> {
  const owner = webOwner(req.headers.get("authorization"));
  if (!owner) return unauthorized();
  const id = sendId(req.url);
  if (!id) return json({ error: "send must be a climb id" }, 400);
  try { await deletePhoto(owner, id); return json({ deleted: id }); } catch (e) { return fail(e); }
}
