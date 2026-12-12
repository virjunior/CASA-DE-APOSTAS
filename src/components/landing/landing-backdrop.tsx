"use client";

import { Pause, Play } from "lucide-react";
import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";

const PitchField = dynamic(() => import("./pitch-field"), { ssr: false });

/** 3D só onde vale a pena: tela larga, mouse, sem reduced-motion e com WebGL. */
function canRun3D() {
  if (!window.matchMedia("(min-width: 768px) and (pointer: fine)").matches) return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    // Sem GPU de verdade (SwiftShader, llvmpipe) o campo roda na CPU e trava a página: fica o SVG.
    const gl = document
      .createElement("canvas")
      .getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    if (!gl) return false;
    const renderer = String(gl.getParameter(gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return !/swiftshader|llvmpipe|software/i.test(renderer);
  } catch {
    return false;
  }
}

/**
 * Fundo do herói. Sempre há o campo em SVG (é o que o celular e quem pede menos movimento veem); por cima, quando
 * cabe, o gramado de partículas entra depois que a página já pintou, para não pesar no primeiro carregamento.
 */
export function LandingBackdrop() {
  const { resolvedTheme } = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(true);
  // WCAG 2.2.2: o gramado se move sem parar; quem quiser pode congelar.
  const [stopped, setStopped] = useState(false);

  useEffect(() => {
    if (!canRun3D()) return;
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 400));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const id = idle(() => setEnabled(true));
    return () => cancel(id);
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(Boolean(e?.isIntersecting)));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <>
      <div ref={box} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {enabled ? null : <StaticPitch />}
        {enabled ? (
          <div className="absolute inset-0 animate-in duration-1000 fade-in">
            <PitchField theme={resolvedTheme} paused={!visible || stopped} />
          </div>
        ) : null}
        {/* Escurece embaixo para o texto do herói ler bem sobre qualquer ponto aceso. */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_55%,var(--crava-bg)_0%,transparent_65%)]" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-background to-transparent" />
      </div>
      {enabled ? (
        <button
          type="button"
          onClick={() => setStopped((s) => !s)}
          className="absolute right-4 bottom-4 z-10 inline-flex h-9 items-center gap-1.5 rounded-sm border border-line-strong bg-background/80 px-2.5 text-xs font-medium text-fg-muted hover:text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {stopped ? (
            <Play aria-hidden className="size-3.5" />
          ) : (
            <Pause aria-hidden className="size-3.5" />
          )}
          {stopped ? "Animar o fundo" : "Parar o fundo"}
        </button>
      ) : null}
    </>
  );
}

/** Campo visto de cima, em linhas, para quando o 3D não roda. */
function StaticPitch() {
  return (
    <svg
      viewBox="0 0 1050 680"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 size-full [mask-image:radial-gradient(ellipse_at_70%_50%,black_20%,transparent_75%)] text-line-strong opacity-30"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
    >
      <rect x="20" y="20" width="1010" height="640" />
      <line x1="525" y1="20" x2="525" y2="660" />
      <circle cx="525" cy="340" r="91.5" />
      <rect x="20" y="138.5" width="165" height="403" />
      <rect x="865" y="138.5" width="165" height="403" />
      <rect x="20" y="248.5" width="55" height="183" />
      <rect x="975" y="248.5" width="55" height="183" />
      <path
        d="M380 340H470L490 290L520 400L550 250L570 340H670"
        className="text-acid-ink"
        stroke="currentColor"
        strokeWidth={4}
      />
    </svg>
  );
}
