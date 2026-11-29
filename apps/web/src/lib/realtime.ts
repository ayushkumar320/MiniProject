// Server-side push to connected browsers. The hub lives on globalThis, set up by server.ts.
// No-op when the app runs without the custom server (e.g. plain `next start`).
export type RealtimeEvent = { type: "refresh"; title?: string; body?: string; link?: string | null };

declare global {
  var __stcRealtime: { publish(userIds: string[], event: RealtimeEvent): void } | undefined;
}

export function publish(userIds: string[], event: RealtimeEvent) {
  globalThis.__stcRealtime?.publish(userIds, event);
}
