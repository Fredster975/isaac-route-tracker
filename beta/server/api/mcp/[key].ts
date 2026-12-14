import { json, readJson, unauthorized, validUrlKey } from "../../lib/http.js";
import { handleRpc } from "../../lib/mcp.js";

/**
 * Claude's custom connector: https://<host>/api/mcp/<MCP_URL_SECRET>.
 * The secret in the URL is the credential (the connector form can't send headers).
 */
export async function POST(req: Request): Promise<Response> {
  const key = new URL(req.url).pathname.split("/").pop();
  if (!validUrlKey(key)) return unauthorized();

  const read = await readJson(req, 256 * 1024);
  if (!read.ok) return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: read.error } }, read.status);

  const batch = Array.isArray(read.body);
  const messages = batch ? (read.body as unknown[]) : [read.body];
  if (messages.length === 0 || messages.length > 20) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } }, 400);

  const out = [];
  for (const m of messages) {
    const r = await handleRpc(m);
    if (r) out.push(r);
  }
  if (out.length === 0) return new Response(null, { status: 202 });
  return json(batch ? out : out[0]);
}

export function GET(): Response {
  return new Response("Use POST (MCP over HTTP).", { status: 405, headers: { Allow: "POST" } });
}
