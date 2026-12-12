import { DurableObject } from "cloudflare:workers";
import { ASSETS } from "./assets.generated";
import { type Action, type DemoState, MATERIALS, type ItemInput, type PayInput, type PayMode, initialState, normalizeState, reduce } from "../src/lib/store";

interface Env {
  ROOM: DurableObjectNamespace<Room>;
}

const ROOM_RE = /^\/api\/room\/([A-Z0-9]{4,12})$/;
// Actions are tiny (a photo adds <= 60 KB); the first device seeding a room sends its whole state, <= ~1 MB.
const MAX_MESSAGE = 1024 * 1024;
const IDLE_MS = 7 * 24 * 3600 * 1000;
const ACTIONS = new Set(["approve", "vehicle", "photo", "print", "dispatch", "undo", "cancel", "reset", "receive", "unpay", "party"]);

/** Accepts only well-formed actions; the server stamps its own clock so all devices agree on times. */
function parseAction(raw: unknown): Action | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  if (typeof a.type !== "string" || !ACTIONS.has(a.type)) return null;
  const at = Date.now();
  if (a.type === "reset") return { type: "reset", at };
  // Money values and names are fully validated by the reducer; only the outer shape is checked here.
  if (a.type === "party") {
    const ok = typeof a.name === "string" && typeof a.phone === "string" && typeof a.opening === "number" && typeof a.limit === "number";
    return ok ? { type: "party", at, name: a.name as string, phone: a.phone as string, opening: a.opening as number, limit: a.limit as number } : null;
  }
  if (typeof a.id !== "string") return null;
  if (a.type === "unpay") return { type: "unpay", id: a.id, at };
  if (a.type === "receive") {
    if (typeof a.party !== "string" || typeof a.amount !== "number" || typeof a.mode !== "string") return null;
    if (a.ref !== undefined && typeof a.ref !== "string") return null;
    if (a.orderId !== undefined && typeof a.orderId !== "string") return null;
    return { type: "receive", id: a.id, at, party: a.party, amount: a.amount, mode: a.mode as PayMode, ref: a.ref as string | undefined, orderId: a.orderId as string | undefined };
  }
  // Vehicle and photo values are fully validated by the reducer; only the outer shape is checked here.
  if (a.type === "vehicle") return typeof a.vehicle === "string" ? { type: "vehicle", id: a.id, at, vehicle: a.vehicle } : null;
  if (a.type === "photo") {
    return a.photo === null || typeof a.photo === "string" ? { type: "photo", id: a.id, at, photo: a.photo } : null;
  }
  if (a.type !== "approve") return { type: a.type as "print" | "dispatch" | "undo" | "cancel", id: a.id, at };
  if (typeof a.party !== "string" || typeof a.vehicle !== "string" || !Array.isArray(a.items)) return null;
  // Items are fully validated by the reducer (sanitizeItems); only the outer shape is checked here.
  if (a.items.length > 8 || a.items.some((i) => !i || typeof i !== "object" || !((i as ItemInput).material in MATERIALS))) return null;
  if (a.pay !== undefined && a.pay !== null && typeof a.pay !== "object") return null;
  const pay = a.pay ? (a.pay as PayInput) : undefined;
  return { type: "approve", id: a.id, at, party: a.party, vehicle: a.vehicle, items: a.items as ItemInput[], pay };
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
    const state = normalizeState(await this.ctx.storage.get("state"));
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
    const current = normalizeState(await this.ctx.storage.get("state")) ?? undefined;
    let next: DemoState | undefined;
    if (msg.type === "init") {
      // First device to open a new room seeds it with its own state.
      if (!current) next = normalizeState(msg.state) ?? initialState(Date.now());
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
  return new Response(body.slice(), {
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
    if (ASSETS[pathname]) return serveAsset(pathname);
    // A missing file (font, script, image) must be a real 404. Returning index.html for it makes
    // browsers try to decode HTML as a font, which shows up as boxes instead of text.
    if (/\.[a-z0-9]{2,5}$/i.test(pathname)) return new Response("Not found", { status: 404 });
    return serveAsset("/index.html");
  },
} satisfies ExportedHandler<Env>;
