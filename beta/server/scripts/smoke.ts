// End-to-end check against a real database (local handlers) or a deployment (BASE_URL).
// Secrets come from ~/.config/walltime/secrets.env and are never printed.
// Logs a test session, lists it, checks the total, syncs, then deletes it.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";

const env = Object.fromEntries(
  readFileSync(`${homedir()}/.config/walltime/secrets.env`, "utf8").split("\n").filter(Boolean).map((l) => l.split("=", 2) as [string, string]),
);
for (const [k, v] of Object.entries(env)) process.env[k] ??= v;

const base = process.env.BASE_URL;
const mcpKey = process.env.MCP_URL_SECRET!;

async function call(path: string, body: unknown, headers: Record<string, string> = {}): Promise<Response> {
  const init = { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) };
  if (base) return fetch(base + path, init);
  const req = new Request("http://local" + path, init);
  if (path.startsWith("/api/mcp/")) return (await import("../api/mcp/[key].js")).POST(req);
  return (await import("../api/sync.js")).POST(req);
}

async function tool(name: string, args: Record<string, unknown> = {}) {
  const res = await call(`/api/mcp/${mcpKey}`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
  const j = (await res.json()) as { result: { isError?: boolean; structuredContent?: any; content: { text: string }[] } };
  if (j.result.isError) throw new Error(`${name}: ${j.result.content[0]!.text}`);
  return j.result.structuredContent;
}

const check = (ok: boolean, what: string) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) process.exitCode = 1; };

const bad = await call("/api/mcp/wrong-key", { jsonrpc: "2.0", id: 1, method: "tools/list" });
check(bad.status === 401, "wrong URL key is rejected");
const badSync = await call("/api/sync", { sessions: [] }, { Authorization: "Bearer nope" });
check(badSync.status === 401, "wrong sync token is rejected");

const init = await call(`/api/mcp/${mcpKey}`, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } });
check(init.status === 200, "initialize");
const list = (await (await call(`/api/mcp/${mcpKey}`, { jsonrpc: "2.0", id: 2, method: "tools/list" })).json()) as any;
check(list.result.tools.length === 4, `tools/list: ${list.result.tools.map((t: any) => t.name).join(", ")}`);

const before = await tool("week_total");
const today = before.week_end <= new Date().toISOString().slice(0, 10) ? before.week_end : new Date().toISOString().slice(0, 10);
const logged = await tool("log_session", { date: before.week_start, minutes: 7, start_time: "06:00" });
check(logged.logged.minutes === 7 && logged.week.total_minutes === before.total_minutes + 7, `log_session → week ${logged.week.total}`);
const week = await tool("list_week", { date: today });
check(week.sessions.some((s: any) => s.id === logged.logged.id), "list_week shows it");
const after = await tool("week_total");
check(after.total_minutes === before.total_minutes + 7, `week_total ${after.total} of ${after.goal}`);

const synced = (await (await call("/api/sync", { sessions: [] }, { Authorization: `Bearer ${process.env.SYNC_TOKEN}` })).json()) as any;
check(synced.sessions.some((s: any) => s.id === logged.logged.id && s.source === "claude"), "sync returns the Claude-logged session");

await tool("delete_session", { id: logged.logged.id });
const end = await tool("week_total");
check(end.total_minutes === before.total_minutes, "delete_session removes it from the total");
const synced2 = (await (await call("/api/sync", { sessions: [] }, { Authorization: `Bearer ${process.env.SYNC_TOKEN}` })).json()) as any;
check(synced2.sessions.some((s: any) => s.id === logged.logged.id && s.deletedAt), "sync reports the delete");
process.exit();
