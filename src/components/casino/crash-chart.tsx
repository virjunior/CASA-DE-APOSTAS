"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { msToReach, multiplierAtMs, type CrashStatus } from "@/server/domain/casino/crash";

export type CrashChartHandle = {
  /** Desenha a curva até `ms` de voo. Em "cashed", marca o ponto do saque. */
  draw: (ms: number, x100: number, status: CrashStatus, cashX100?: number | null) => void;
};

const HEIGHT = 280;
/** Janela mínima dos eixos: 10 s e 2×, para a curva não começar colada no canto. */
const MIN_MS = 10_000;
const MIN_X100 = 200;
const PAD = { l: 8, r: 16, t: 16, b: 8 };

/**
 * Gráfico do crash em canvas 2D (D37). Desenho decorativo: o número e o status em texto ficam na tela do jogo.
 * Ideia do canvas com `requestAnimationFrame` e densidade de pixels vista no crashdle (MIT, ryanpolasky/crashdle);
 * o código é daqui. As cores vêm dos tokens do tema (`--color-*`), então os dois temas funcionam.
 */
export function CrashChart({ ref }: { ref?: Ref<CrashChartHandle> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const lastArgs = useRef<Parameters<CrashChartHandle["draw"]>>([0, 100, "flying"]);

  const draw: CrashChartHandle["draw"] = (ms, x100, status, cashX100) => {
    lastArgs.current = [ms, x100, status, cashX100];
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = el.clientWidth;
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(HEIGHT * dpr)) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(HEIGHT * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, HEIGHT);

    const css = getComputedStyle(el);
    const color = (name: string) => css.getPropertyValue(name).trim() || "#888";
    const spanMs = Math.max(MIN_MS, ms * 1.15);
    const spanX = Math.max(MIN_X100, x100 * 1.15);
    const px = (t: number) => PAD.l + (t / spanMs) * (w - PAD.l - PAD.r);
    const py = (x: number) =>
      HEIGHT - PAD.b - ((x - 100) / (spanX - 100)) * (HEIGHT - PAD.t - PAD.b);

    // Grade horizontal em 2×, 5×, 10×... só as que cabem.
    ctx.strokeStyle = color("--color-line");
    ctx.lineWidth = 1;
    for (const g of [200, 500, 1000, 2000, 5000, 10_000, 50_000]) {
      if (g >= spanX) break;
      ctx.beginPath();
      ctx.moveTo(PAD.l, py(g));
      ctx.lineTo(w - PAD.r, py(g));
      ctx.stroke();
    }

    const stroke =
      status === "crashed"
        ? color("--color-down")
        : status === "cashed"
          ? color("--color-up")
          : color("--color-acid-ink");
    // Curva de 0 até `toMs`, terminando exatamente em `endX`.
    const curve = (toMs: number, endX: number) => {
      const steps = 80;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const t = (toMs * i) / steps;
        const x = i === steps ? endX : multiplierAtMs(t);
        if (i === 0) ctx.moveTo(px(t), py(x));
        else ctx.lineTo(px(t), py(x));
      }
    };
    // No saque, o trecho até o saque fica em destaque e o resto (até a queda) apagado.
    const cashMs = status === "cashed" && cashX100 ? Math.min(msToReach(cashX100), ms) : null;
    const lit = cashMs ?? ms;
    const litX = cashMs === null ? x100 : cashX100!;

    curve(lit, litX);
    ctx.lineTo(px(lit), py(100));
    ctx.lineTo(px(0), py(100));
    ctx.closePath();
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = stroke;
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.lineJoin = "round";
    if (cashMs !== null) {
      curve(ms, x100);
      ctx.strokeStyle = color("--color-fg-muted");
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    curve(lit, litX);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Ponta da curva; no saque, um ponto onde ele aconteceu.
    const dot = (t: number, x: number, r: number) => {
      ctx.beginPath();
      ctx.arc(px(t), py(x), r, 0, Math.PI * 2);
      ctx.fillStyle = stroke;
      ctx.fill();
    };
    if (cashMs === null) dot(ms, x100, 5);
    else dot(cashMs, litX, 7);
  };

  useImperativeHandle(ref, () => ({ draw }));

  // Redesenha ao mudar a largura (giro do celular, janela redimensionada) e na primeira pintura.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ro = new ResizeObserver(() => draw(...lastArgs.current));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return <canvas ref={canvas} aria-hidden className="block w-full" style={{ height: HEIGHT }} />;
}
