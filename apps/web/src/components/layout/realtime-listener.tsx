"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";
import type { RealtimeEvent } from "@/lib/realtime";

/** Opens /ws for the signed-in user; server events re-render the current page and show a toast. */
export function RealtimeListener() {
  const router = useRouter();
  useEffect(() => {
    let ws: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let stopped = false;
    const connect = () => {
      ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
      ws.onopen = () => {
        if (attempt > 0) router.refresh(); // catch up on anything missed while offline
        attempt = 0;
      };
      ws.onmessage = (e) => {
        const ev = JSON.parse(e.data) as RealtimeEvent;
        router.refresh();
        // Skip the toast when the user is already looking at the linked page (e.g. the open chat).
        if (ev.title && ev.link !== location.pathname) {
          toast(ev.title, {
            description: ev.body,
            action: ev.link ? { label: "Open", onClick: () => router.push(ev.link!) } : undefined,
          });
        }
      };
      ws.onclose = () => {
        if (stopped) return;
        retry = setTimeout(connect, Math.min(30_000, 1000 * 2 ** attempt++));
      };
    };
    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      ws?.close();
    };
  }, [router]);
  return null;
}
