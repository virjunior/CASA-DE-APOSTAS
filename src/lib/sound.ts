/**
 * Efeitos sonoros do cassino (D41), sintetizados na hora pelo ZzFX (MIT): nenhum arquivo de áudio, nada baixado.
 *
 * - Só tocam depois de um clique do jogador (o navegador só libera áudio assim) e só em resposta a uma jogada.
 * - Ligado por padrão, com botão de mudo em cada jogo; a escolha fica no navegador (`localStorage`).
 * - O ZzFX cria o contexto de áudio ao ser carregado: por isso é importado só no primeiro som, no navegador.
 */
"use client";

import { useSyncExternalStore } from "react";

type Params = (number | undefined)[];

/** Parâmetros do ZzFX: volume, aleatório, frequência, ataque, sustentação, soltura, forma, curva, deslize... */
const SOUNDS = {
  chip: [0.4, 0, 900, 0, 0.01, 0.03, 1, 1.5],
  tick: [0.25, 0.1, 1300, 0, 0, 0.012, 1],
  peg: [0.18, 0.25, 1100, 0, 0, 0.025, 0, 2],
  stop: [0.6, 0, 160, 0, 0.01, 0.09, 0, 2.5, -2],
  card: [0.35, 0.3, 2400, 0, 0, 0.04, 4, 0, 0, 0, 0, 0, 0, 0.6],
  gem: [0.5, 0, 1046, 0.01, 0.05, 0.18, 0, 1.8, 0, 0, 523, 0.05],
  win: [0.6, 0, 523, 0.01, 0.12, 0.3, 0, 1.6, 0, 0, 262, 0.07],
  bigWin: [0.7, 0, 392, 0.02, 0.35, 0.45, 0, 1.6, 0, 0, 196, 0.06, 0.09],
  lose: [0.35, 0, 220, 0.01, 0.06, 0.22, 0, 1, -6],
  boom: [0.9, 0, 70, 0.01, 0.12, 0.6, 4, 1.4, 0, 0, 0, 0, 0, 1.2],
} satisfies Record<string, Params>;

export type SoundName = keyof typeof SOUNDS;

const KEY = "crava-sound";
const listeners = new Set<() => void>();

function readMuted() {
  try {
    return localStorage.getItem(KEY) === "off";
  } catch {
    return false;
  }
}

export function setMuted(muted: boolean) {
  try {
    localStorage.setItem(KEY, muted ? "off" : "on");
  } catch {
    // Navegador sem localStorage: vale só nesta página.
  }
  mutedNow = muted;
  listeners.forEach((l) => l());
}

let mutedNow: boolean | null = null;
const isMuted = () => (mutedNow ??= readMuted());

export function useMuted() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    isMuted,
    () => true,
  );
}

let zzfx: ((...p: Params) => unknown) | null = null;
let loading: Promise<void> | null = null;

/** Toca um efeito, se o som estiver ligado. Nunca lança erro: som é enfeite. */
export function play(name: SoundName, pitch = 1) {
  if (typeof window === "undefined" || isMuted()) return;
  const params = [...SOUNDS[name]] as Params;
  if (pitch !== 1) params[2] = (params[2] ?? 220) * pitch;
  const go = () => {
    try {
      zzfx?.(...params);
    } catch {
      // Sem áudio no aparelho: segue em silêncio.
    }
  };
  if (zzfx) return go();
  loading ??= import("zzfx")
    .then((m) => {
      zzfx = m.zzfx;
    })
    .catch(() => {});
  void loading.then(go);
}
