"use client";

/**
 * Assinatura do ao vivo. Cada componente pede o evento que mostra; a loja junta os pedidos numa única conexão SSE
 * (`/api/live?ids=...`) e refaz a conexão quando a lista muda. Sem nenhum pedido, não há conexão.
 */
import { useCallback, useSyncExternalStore } from "react";
import type { LiveEventPayload, LivePayload } from "@/app/api/live/route";

const data = new Map<string, LiveEventPayload>();
const listeners = new Map<string, Set<() => void>>();
let source: EventSource | null = null;
let currentKey = "";
let pending: ReturnType<typeof setTimeout> | undefined;
/** Sobe a cada mensagem: snapshot estável para quem assina vários eventos de uma vez. */
let version = 0;

function reconnect() {
  clearTimeout(pending);
  // Espera a página terminar de montar: vários componentes assinam juntos, uma conexão só.
  pending = setTimeout(() => {
    const key = [...listeners.keys()].sort().join(",");
    if (key === currentKey) return;
    source?.close();
    source = null;
    currentKey = key;
    if (!key) return;
    source = new EventSource(`/api/live?ids=${encodeURIComponent(key)}`);
    source.onmessage = (e: MessageEvent<string>) => {
      const msg = JSON.parse(e.data) as LivePayload;
      version++;
      for (const [id, payload] of Object.entries(msg)) {
        data.set(id, payload);
        listeners.get(id)?.forEach((l) => l());
      }
    };
  }, 50);
}

function subscribe(eventId: string, cb: () => void) {
  let set = listeners.get(eventId);
  if (!set) {
    set = new Set();
    listeners.set(eventId, set);
  }
  set.add(cb);
  reconnect();
  return () => {
    set.delete(cb);
    if (!set.size) listeners.delete(eventId);
    reconnect();
  };
}

/** Último estado recebido do evento; `undefined` até a primeira mensagem (use o que veio do servidor). */
export function useLiveEvent(eventId: string | null): LiveEventPayload | undefined {
  const sub = useCallback(
    (cb: () => void) => (eventId ? subscribe(eventId, cb) : () => {}),
    [eventId],
  );
  return useSyncExternalStore(
    sub,
    () => (eventId ? data.get(eventId) : undefined),
    () => undefined,
  );
}

/** Vários eventos de uma vez (cash out de múltipla). Devolve um leitor do último estado de cada um. */
export function useLiveEvents(
  eventIds: readonly string[],
): (id: string) => LiveEventPayload | undefined {
  const key = eventIds.join(",");
  const sub = useCallback(
    (cb: () => void) => {
      const offs = key ? key.split(",").map((id) => subscribe(id, cb)) : [];
      return () => offs.forEach((off) => off());
    },
    [key],
  );
  useSyncExternalStore(
    sub,
    () => version,
    () => 0,
  );
  return (id) => data.get(id);
}
