import { timingSafeEqual } from "node:crypto";

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export const unauthorized = () => json({ error: "unauthorized" }, 401);

function same(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** The secret path segment of /api/mcp/<key>: the Claude connector's only credential. Rejected when unset or weak. */
export function validUrlKey(key: string | undefined): boolean {
  const expected = process.env.MCP_URL_SECRET;
  return !!key && !!expected && expected.length >= 32 && same(key, expected);
}

/** The app's bearer token for /api/sync. A separate value so each can be rotated alone. */
export function validSyncToken(header: string | null): boolean {
  const expected = process.env.SYNC_TOKEN;
  const m = /^Bearer\s+(\S+)\s*$/i.exec(header ?? "");
  return !!m && !!expected && expected.length >= 32 && same(m[1]!, expected);
}

/** Reads a JSON body up to `limit` bytes. */
export async function readJson(req: Request, limit: number): Promise<{ ok: true; body: unknown } | { ok: false; status: number; error: string }> {
  const text = await req.text();
  if (Buffer.byteLength(text) > limit) return { ok: false, status: 413, error: "Body too large" };
  try {
    return { ok: true, body: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400, error: "Parse error" };
  }
}

function bearer(header: string | null, envName: string): boolean {
  const expected = process.env[envName];
  const m = /^Bearer\s+(\S+)\s*$/i.exec(header ?? "");
  return !!m && !!expected && expected.length >= 32 && same(m[1]!, expected);
}

export type Owner = "riley" | "freddy";

/** The phone web app's per-person tokens (read and write). WEB_TOKEN is Riley's, WEB_TOKEN_FREDDY is Freddy's. */
export function webOwner(header: string | null): Owner | null {
  if (bearer(header, "WEB_TOKEN")) return "riley";
  if (bearer(header, "WEB_TOKEN_FREDDY")) return "freddy";
  return null;
}

/** The Mac analytics app's token: read only, Riley's data. */
export const statsOwner = (header: string | null): Owner | null => (bearer(header, "STATS_TOKEN") ? "riley" : null);

/** Vercel Cron sends Authorization: Bearer <CRON_SECRET>. */
export const validCron = (header: string | null) => bearer(header, "CRON_SECRET");
