"use client";

/**
 * Seleções do bilhete, guardadas no localStorage. Várias abas abertas ficam em sincronia pelo evento `storage`:
 * cada mudança relê o que está gravado antes de escrever, então uma aba não apaga o que a outra acabou de pôr.
 */
import { useSyncExternalStore } from "react";

export type SlipSelection = {
  selectionId: string;
  marketId: string;
  eventId: string;
  eventName: string;
  marketTitle: string;
  label: string;
  /** Odd que o usuário viu ao escolher. O servidor confere a atual na hora de apostar. */
  oddMilli: number;
};

const KEY = "pulso:slip:v1";
export const MAX_SELECTIONS = 20;

const listeners = new Set<() => void>();
let cache: SlipSelection[] = [];
let cacheRaw: string | null = null;

function read(): SlipSelection[] {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(KEY);
  if (raw === cacheRaw) return cache;
  cacheRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cache = Array.isArray(parsed) ? (parsed as SlipSelection[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: SlipSelection[]) {
  window.localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

const EMPTY: SlipSelection[] = [];

export function useSlip(): SlipSelection[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** Liga/desliga uma seleção. No mesmo mercado só cabe uma: escolher outra troca. */
export function toggleSelection(sel: SlipSelection): "added" | "removed" | "full" {
  const current = read();
  if (current.some((s) => s.selectionId === sel.selectionId)) {
    write(current.filter((s) => s.selectionId !== sel.selectionId));
    return "removed";
  }
  const withoutMarket = current.filter((s) => s.marketId !== sel.marketId);
  if (withoutMarket.length >= MAX_SELECTIONS) return "full";
  write([...withoutMarket, sel]);
  return "added";
}

export function removeSelection(selectionId: string) {
  write(read().filter((s) => s.selectionId !== selectionId));
}

export function updateOdds(changes: Record<string, number>) {
  write(
    read().map((s) => (changes[s.selectionId] ? { ...s, oddMilli: changes[s.selectionId]! } : s)),
  );
}

export function clearSlip() {
  write([]);
}
