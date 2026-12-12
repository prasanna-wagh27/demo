import { DurableObject } from "cloudflare:workers";
import { ASSETS } from "./assets.generated";
import { type Action, type DemoState, MATERIALS, initialState, isDemoState, reduce } from "../src/lib/store";

interface Env {
  ROOM: DurableObjectNamespace<Room>;
}

const ROOM_RE = /^\/api\/room\/([A-Z0-9]{4,12})$/;
const MAX_MESSAGE = 4096;
const IDLE_MS = 7 * 24 * 3600 * 1000;
const ACTIONS = new Set(["approve", "print", "dispatch", "undo", "cancel", "reset"]);

/** Accepts only well-formed actions; the server stamps its own clock so all devices agree on times. */
function parseAction(raw: unknown): Action | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  if (typeof a.type !== "string" || !ACTIONS.has(a.type)) return null;
  const at = Date.now();
  if (a.type === "reset") return { type: "reset", at };
  if (typeof a.id !== "string") return null;
  if (a.type !== "approve") return { type: a.type as "print" | "dispatch" | "undo" | "cancel", id: a.id, at };
  if (typeof a.party !== "string" || typeof a.vehicle !== "string" || typeof a.qty !== "number") return null;
  if (typeof a.material !== "string" || !(a.material in MATERIALS)) return null;
  return {
    type: "approve",
    id: a.id,
    at,
    party: a.party,
    vehicle: a.vehicle,
    qty: a.qty,
    material: a.material as keyof typeof MATERIALS,
  };
}

/** One Durable Object per room code: holds the authoritative state and fans out every change. */
export class Room extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected websocket", { status: 426 });
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server);
    const state = (await this.ctx.storage.get<DemoState>("state")) ?? null;
    server.send(JSON.stringify({ type: "hello", state }));
    await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== "string" || message.length > MAX_MESSAGE) return;
    let msg: { type?: string; action?: unknown; state?: unknown };
    try {
      msg = JSON.parse(message);
    } catch {
      return;
    }
    const current = await this.ctx.storage.get<DemoState>("state");
    let next: DemoState | undefined;
    if (msg.type === "init") {
      // First device to open a new room seeds it with its own state.
      if (!current) next = isDemoState(msg.state) ? msg.state : initialState(Date.now());
    } else if (msg.type === "action") {
      const action = parseAction(msg.action);
      if (action) next = reduce(current ?? initialState(Date.now()), action);
    }
    if (!next || next === current) return;
    await this.ctx.storage.put("state", next);
    await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
    const payload = JSON.stringify({ type: "state", state: next });
    for (const peer of this.ctx.getWebSockets()) {
      try {
        peer.send(payload);
      } catch {
        /* peer gone */
      }
    }
    void ws;
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 ? 1000 : code);
    } catch {
      /* already closed */
    }
  }

  /** Idle rooms clean themselves up after a week. */
  async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }
}

const decoded = new Map<string, Uint8Array>();

function serveAsset(path: string): Response {
  const asset = ASSETS[path];
  if (!asset) return new Response("Not found", { status: 404 });
  let body = decoded.get(path);
  if (!body) {
    const bin = atob(asset.b64);
    body = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    decoded.set(path, body);
  }
  const hashed = path.startsWith("/assets/");
  return new Response(body, {
    headers: {
      "content-type": asset.type,
      "cache-control": hashed ? "public, max-age=31536000, immutable" : "no-cache",
      "x-content-type-options": "nosniff",
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const match = ROOM_RE.exec(pathname);
    if (match) {
      const stub = env.ROOM.get(env.ROOM.idFromName(match[1] as string));
      return stub.fetch(request);
    }
    if (pathname.startsWith("/api/")) return new Response("Not found", { status: 404 });
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    // Static site; unknown paths fall back to the single-page app.
    return serveAsset(ASSETS[pathname] ? pathname : "/index.html");
  },
} satisfies ExportedHandler<Env>;
