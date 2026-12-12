"use client";

import { useEffect, useRef, type ReactNode } from "react";

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = () => window.matchMedia("(pointer: fine)").matches;

type Gsap = typeof import("gsap").default;

/** Baixa o GSAP só quando o efeito vai rodar (mouse, sem reduced-motion) e devolve a limpeza do efeito. */
function withGsap(setup: (gsap: Gsap) => () => void): () => void {
  let cleanup: (() => void) | null = null;
  let alive = true;
  void import("gsap").then(({ default: gsap }) => {
    if (alive) cleanup = setup(gsap);
  });
  return () => {
    alive = false;
    cleanup?.();
  };
}

/** Scroll suave só na landing e só com mouse (D08). Sai ao trocar de página; reduced-motion fica com o nativo. */
export function SmoothScroll() {
  useEffect(() => {
    // No toque o scroll nativo já é suave: o Lenis só serve para roda do mouse.
    if (reduced() || !finePointer()) return;
    let lenis: { destroy(): void } | null = null;
    let alive = true;
    void import("lenis").then(({ default: Lenis }) => {
      if (alive) lenis = new Lenis({ autoRaf: true, lerp: 0.12 });
    });
    return () => {
      alive = false;
      lenis?.destroy();
    };
  }, []);
  return null;
}

/**
 * Anel que segue o ponteiro e cresce sobre o que é clicável. O cursor do sistema continua lá: o anel é enfeite,
 * nunca o único sinal de onde está o ponteiro.
 */
export function CursorRing() {
  const ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ring.current;
    if (!el || reduced() || !finePointer()) return;
    return withGsap((gsap) => {
      const x = gsap.quickTo(el, "x", { duration: 0.35, ease: "power3.out" });
      const y = gsap.quickTo(el, "y", { duration: 0.35, ease: "power3.out" });
      const move = (e: PointerEvent) => {
        x(e.clientX);
        y(e.clientY);
        el.style.opacity = "1";
        const hot =
          e.target instanceof Element &&
          e.target.closest("a, button, [role=button], input, select");
        gsap.to(el, { scale: hot ? 1.9 : 1, duration: 0.3, ease: "power3.out", overwrite: "auto" });
      };
      const leave = () => (el.style.opacity = "0");
      window.addEventListener("pointermove", move);
      document.documentElement.addEventListener("pointerleave", leave);
      return () => {
        window.removeEventListener("pointermove", move);
        document.documentElement.removeEventListener("pointerleave", leave);
      };
    });
  }, []);
  return (
    <div
      ref={ring}
      aria-hidden
      className="pointer-events-none fixed top-0 left-0 z-[70] -mt-4 -ml-4 size-8 rounded-full border border-acid-ink opacity-0 transition-opacity duration-300"
    />
  );
}

/** Puxa o filho na direção do ponteiro quando ele chega perto (botões do herói). */
export function Magnetic({
  children,
  strength = 0.35,
}: {
  children: ReactNode;
  strength?: number;
}) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || reduced() || !finePointer()) return;
    return withGsap((gsap) => {
      const x = gsap.quickTo(el, "x", { duration: 0.5, ease: "elastic.out(1, 0.4)" });
      const y = gsap.quickTo(el, "y", { duration: 0.5, ease: "elastic.out(1, 0.4)" });
      const move = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        x((e.clientX - (r.left + r.width / 2)) * strength);
        y((e.clientY - (r.top + r.height / 2)) * strength);
      };
      const reset = () => {
        x(0);
        y(0);
      };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerleave", reset);
      return () => {
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerleave", reset);
      };
    });
  }, [strength]);
  return (
    <span ref={box} className="-m-2 inline-block p-2">
      {children}
    </span>
  );
}
