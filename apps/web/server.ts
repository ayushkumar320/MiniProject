// Custom server: Next.js + a WebSocket endpoint at /ws for real-time updates.
// Run with `pnpm dev` / `pnpm start` (both go through this file).
import { createServer } from "node:http";
import next from "next";
import { WebSocketServer, type WebSocket } from "ws";
import { SESSION_COOKIE, verifySession } from "./src/lib/auth/session-token";
import type { RealtimeEvent } from "./src/lib/realtime";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT ?? 3000);
const app = next({ dev, hostname: "localhost", port });

// ponytail: in-process hub, single server instance only. Use Redis/PG pub-sub when running >1 instance.
const sockets = new Map<string, Set<WebSocket>>();

globalThis.__stcRealtime = {
  publish(userIds: string[], event: RealtimeEvent) {
    const data = JSON.stringify(event);
    for (const id of userIds) for (const ws of sockets.get(id) ?? []) if (ws.readyState === ws.OPEN) ws.send(data);
  },
};

function cookie(header: string | undefined, name: string) {
  const hit = header?.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${name}=`));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : undefined;
}

function register(userId: string, ws: WebSocket) {
  const set = sockets.get(userId) ?? new Set();
  set.add(ws);
  sockets.set(userId, set);
  // Heartbeat: drop sockets that stop answering pings (sleeping laptops, dead proxies).
  let alive = true;
  ws.on("pong", () => (alive = true));
  const ping = setInterval(() => {
    if (!alive) return ws.terminate();
    alive = false;
    ws.ping();
  }, 30_000);
  ws.on("close", () => {
    clearInterval(ping);
    set.delete(ws);
    if (set.size === 0) sockets.delete(userId);
  });
}

app.prepare().then(() => {
  const handle = app.getRequestHandler();
  const upgradeNext = app.getUpgradeHandler(); // keeps dev HMR websockets working
  const wss = new WebSocketServer({ noServer: true });
  const server = createServer((req, res) => handle(req, res));

  server.on("upgrade", async (req, socket, head) => {
    if (new URL(req.url ?? "/", "http://x").pathname !== "/ws") return upgradeNext(req, socket, head);
    // Reject cross-site handshakes (browsers send cookies on WS upgrades regardless of origin).
    if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return socket.destroy();
    const session = await verifySession(cookie(req.headers.cookie, SESSION_COOKIE));
    if (!session) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      return socket.destroy();
    }
    wss.handleUpgrade(req, socket, head, (ws) => register(session.userId, ws));
  });

  server.listen(port, () => console.log(`> Ready on http://localhost:${port} (ws: /ws)`));
});
