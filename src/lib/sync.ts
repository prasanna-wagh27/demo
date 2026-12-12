import { type Action, type DemoState, initialState, normalizeState, reduce } from "./store";

/**
 * Live sync, zero backend by default:
 *   localStorage        -> the persisted state (survives reload)
 *   BroadcastChannel    -> instant push to other tabs of this browser
 *   storage event       -> fallback for browsers without BroadcastChannel
 * Optional "room" mode adds a WebSocket to the dispatch room worker so a phone can join.
 */
export type Conn = "local" | "connecting" | "online" | "offline";
export interface SyncStatus {
  room: string | null;
  conn: Conn;
}

// v2: orders carry several line items. v1 data is ignored so everyone starts from the new sample orders.
const LOCAL_KEY = "gdd:v2";
const ROOM_PREF = "gdd:room";
const ROOM_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_RE = /^[A-Z0-9]{4,12}$/;

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `o${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function newRoomCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ROOM_CHARS[b % ROOM_CHARS.length]).join("");
}

function read(key: string): DemoState | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return normalizeState(JSON.parse(raw));
  } catch {
    return null;
  }
}

function write(key: string, state: DemoState) {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    /* storage full or blocked: keep working in memory */
  }
}

class SyncClient {
  private state: DemoState;
  private status: SyncStatus = { room: null, conn: "local" };
  private listeners = new Set<() => void>();
  private channel: BroadcastChannel | null = null;
  private ws: WebSocket | null = null;
  private retry = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private pingTimer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    const urlRoom = new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "";
    let room: string | null = ROOM_RE.test(urlRoom) ? urlRoom : null;
    if (room) {
      try {
        localStorage.setItem(ROOM_PREF, room);
      } catch {
        /* ignore */
      }
    } else {
      try {
        const saved = localStorage.getItem(ROOM_PREF);
        room = saved && ROOM_RE.test(saved) ? saved : null;
      } catch {
        room = null;
      }
    }
    this.status = { room, conn: room ? "connecting" : "local" };
    this.state = read(this.key()) ?? initialState(Date.now());
    write(this.key(), this.state);
    this.openChannel();
    window.addEventListener("storage", (e) => {
      if (e.key === this.key()) this.pull();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && this.status.room && this.ws?.readyState !== WebSocket.OPEN) {
        this.connect();
      }
    });
    if (room) this.connect();
  }

  private key() {
    return this.status.room ? `${LOCAL_KEY}:${this.status.room}` : LOCAL_KEY;
  }

  private openChannel() {
    this.channel?.close();
    this.channel = null;
    if (typeof BroadcastChannel === "undefined") return;
    this.channel = new BroadcastChannel(this.key());
    this.channel.onmessage = () => this.pull();
  }

  private emit() {
    for (const l of this.listeners) l();
  }

  /** Re-read persisted state written by another tab. */
  private pull() {
    const stored = read(this.key());
    if (stored && stored.rev !== this.state.rev) {
      this.state = stored;
      this.emit();
    }
  }

  private setState(next: DemoState) {
    this.state = next;
    write(this.key(), next);
    this.channel?.postMessage(next.rev);
    this.emit();
  }

  private setStatus(patch: Partial<SyncStatus>) {
    this.status = { ...this.status, ...patch };
    this.emit();
  }

  // ---- public API -------------------------------------------------------
  getState = () => this.state;
  getStatus = () => this.status;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  dispatch(action: Action) {
    // Always start from the newest persisted state, so two tabs never overwrite each other.
    const base = read(this.key()) ?? this.state;
    const next = reduce(base, action);
    if (next !== base) this.setState(next);
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "action", action }));
    }
  }

  startRoom(): string {
    const code = this.status.room ?? newRoomCode();
    this.joinRoom(code, true);
    return code;
  }

  private joinRoom(code: string, carryState: boolean) {
    const current = this.state;
    this.stopSocket();
    this.status = { room: code, conn: "connecting" };
    try {
      localStorage.setItem(ROOM_PREF, code);
    } catch {
      /* ignore */
    }
    this.openChannel();
    this.state = carryState ? current : (read(this.key()) ?? current);
    write(this.key(), this.state);
    const url = new URL(location.href);
    url.searchParams.set("room", code);
    history.replaceState(null, "", url);
    this.emit();
    this.connect();
  }

  leaveRoom() {
    const current = this.state;
    this.stopSocket();
    try {
      localStorage.removeItem(ROOM_PREF);
    } catch {
      /* ignore */
    }
    this.status = { room: null, conn: "local" };
    this.openChannel();
    this.state = current;
    write(this.key(), current);
    const url = new URL(location.href);
    url.searchParams.delete("room");
    history.replaceState(null, "", url);
    this.emit();
  }

  // ---- websocket (room mode) -------------------------------------------
  private stopSocket() {
    clearTimeout(this.retryTimer);
    clearInterval(this.pingTimer);
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    this.retry = 0;
  }

  private connect() {
    const room = this.status.room;
    if (!room) return;
    clearTimeout(this.retryTimer);
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) return;
    const proto = location.protocol === "https:" ? "wss" : "ws";
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${proto}://${location.host}/api/room/${room}`);
    } catch {
      this.scheduleRetry();
      return;
    }
    this.ws = ws;
    if (this.status.conn !== "online") this.setStatus({ conn: this.retry > 0 ? "offline" : "connecting" });
    ws.onmessage = (ev) => {
      let msg: { type?: string; state?: unknown };
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      if (msg.type === "hello") {
        this.retry = 0;
        this.setStatus({ conn: "online" });
        const server = normalizeState(msg.state);
        if (server) this.setState(server);
        else ws.send(JSON.stringify({ type: "init", state: this.state }));
      } else if (msg.type === "state") {
        const server = normalizeState(msg.state);
        if (server) this.setState(server);
      }
    };
    ws.onopen = () => {
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send("ping");
      }, 25_000);
    };
    ws.onclose = () => {
      clearInterval(this.pingTimer);
      if (this.ws === ws) this.ws = null;
      this.setStatus({ conn: "offline" });
      this.scheduleRetry();
    };
    ws.onerror = () => ws.close();
  }

  private scheduleRetry() {
    clearTimeout(this.retryTimer);
    const wait = Math.min(1000 * 2 ** this.retry, 10_000);
    this.retry++;
    this.retryTimer = setTimeout(() => this.connect(), wait);
  }
}

export const sync = new SyncClient();
