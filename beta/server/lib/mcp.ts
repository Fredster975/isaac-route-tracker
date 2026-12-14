import { listWeek, logSession, removeSession, ToolError, weekTotal } from "./tools.js";

// MCP over Streamable HTTP with plain JSON responses: initialize, tools/list, tools/call, ping.

const PROTOCOL = "2025-06-18";

const TOOLS = [
  {
    name: "log_session",
    description: "Log a climbing session in Wall Time. Shows up in the iPhone app the next time it's opened. Returns the session and that week's new total against the 3h weekly goal.",
    inputSchema: {
      type: "object",
      properties: {
        date: { type: "string", description: "Day climbed, YYYY-MM-DD (Israel time)." },
        minutes: { type: "integer", minimum: 1, maximum: 720, description: "Time on the wall in minutes." },
        start_time: { type: "string", description: "Optional start time, HH:MM 24-hour. Defaults to 18:00." },
      },
      required: ["date", "minutes"],
      additionalProperties: false,
    },
    annotations: { title: "Log climbing session", readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  },
  {
    name: "list_week",
    description: "List the climbing sessions in one week (Sunday to Saturday, Israel time) with the week's total.",
    inputSchema: {
      type: "object",
      properties: { date: { type: "string", description: "Any day in the week, YYYY-MM-DD. Defaults to this week." } },
      additionalProperties: false,
    },
    annotations: { title: "List a week's sessions", readOnlyHint: true },
  },
  {
    name: "week_total",
    description: "This week's climbing total against the 3 hour weekly goal: minutes so far, remaining or over, days left, and whether it's on pace.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "This week vs goal", readOnlyHint: true },
  },
  {
    name: "delete_session",
    description: "Delete one climbing session by id (from list_week). Use to fix a wrong entry; confirm with the user first.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "The session id." } },
      required: ["id"],
      additionalProperties: false,
    },
    annotations: { title: "Delete climbing session", readOnlyHint: false, destructiveHint: true, idempotentHint: true },
  },
];

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

const result = (id: Rpc["id"], r: unknown) => ({ jsonrpc: "2.0", id, result: r });
const error = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Answers one JSON-RPC message; notifications (no id) get null. */
export async function handleRpc(raw: unknown): Promise<unknown | null> {
  const m = (raw ?? {}) as Rpc;
  if (typeof m !== "object" || typeof m.method !== "string") return error(m.id, -32600, "Invalid request");
  const isNotification = m.id === undefined;

  switch (m.method) {
    case "initialize": {
      const asked = typeof m.params?.protocolVersion === "string" ? m.params.protocolVersion : PROTOCOL;
      return result(m.id, {
        protocolVersion: asked <= PROTOCOL ? asked : PROTOCOL,
        capabilities: { tools: { listChanged: false } },
        serverInfo: {
          name: "wall-time", title: "Wall Time", version: "1.0.0",
          icons: [{ src: "https://walltime-eta.vercel.app/icon.png", mimeType: "image/png", sizes: ["512x512"] }],
        },
        instructions: "Wall Time tracks Riley's climbing-gym time against a 3 hour weekly goal. Weeks run Sunday to Saturday in Israel time.",
      });
    }
    case "ping":
      return isNotification ? null : result(m.id, {});
    case "tools/list":
      return result(m.id, { tools: TOOLS });
    case "tools/call": {
      const name = String(m.params?.name ?? "");
      const args = (m.params?.arguments ?? {}) as Record<string, unknown>;
      try {
        const out =
          name === "log_session" ? await logSession(args)
          : name === "list_week" ? await listWeek(args)
          : name === "week_total" ? await weekTotal()
          : name === "delete_session" ? await removeSession(args)
          : undefined;
        if (out === undefined) return error(m.id, -32602, `Unknown tool: ${name}`);
        return result(m.id, { content: [{ type: "text", text: JSON.stringify(out, null, 2) }], structuredContent: out });
      } catch (e) {
        const message = e instanceof ToolError ? e.message : "Wall Time couldn't reach its database. Try again shortly.";
        if (!(e instanceof ToolError)) console.error(e);
        return result(m.id, { content: [{ type: "text", text: message }], isError: true });
      }
    }
    default:
      if (isNotification) return null;
      return error(m.id, -32601, `Method not found: ${m.method}`);
  }
}
