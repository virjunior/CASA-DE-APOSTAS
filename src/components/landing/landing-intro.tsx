"use client";

import { useEffect, useRef } from "react";
import { PULSE_PATH } from "@/components/brand/logo";

export const INTRO_KEY = "crava-intro";

/**
 * Decide antes da primeira pintura se a abertura roda: só na primeira visita da sessão, em tela larga com mouse e
 * sem reduced-motion. No celular o herói aparece direto (o LCP do Lighthouse no celular caía de 1,x para 5 s com a
 * abertura). Roda inline, antes do conteúdo, para o preloader cobrir a tela desde o começo, sem piscar o herói.
 */
export const INTRO_SCRIPT = `try{if(!sessionStorage.getItem("${INTRO_KEY}")&&matchMedia("(min-width: 768px) and (pointer: fine)").matches&&!matchMedia("(prefers-reduced-motion: reduce)").matches){document.documentElement.dataset.intro="1"}}catch(e){}`;

/**
 * A abertura (D08): o batimento da marca desenha a tela de um lado ao outro, a cortina sobe e o título entra linha
 * a linha. Menos de 2 s, e qualquer clique ou tecla pula. O herói já está pintado por baixo (é o LCP), e o GSAP só
 * é baixado quando a abertura vai rodar.
 */
export function LandingIntro() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    if (!html.dataset.intro) return;
    const done = () => {
      delete html.dataset.intro;
      try {
        sessionStorage.setItem(INTRO_KEY, "1");
      } catch {}
    };
    let cleanup = () => {};
    let cancelled = false;

    void Promise.all([import("gsap"), import("gsap/SplitText")]).then(
      ([{ default: gsap }, { SplitText }]) => {
        if (cancelled || !root.current) return;
        gsap.registerPlugin(SplitText);
        const title = document.querySelector<HTMLElement>("[data-hero-title]");
        const rest = document.querySelectorAll<HTMLElement>("[data-hero-rest]");
        const split = title
          ? SplitText.create(title, { type: "lines", mask: "lines", aria: "auto" })
          : null;
        const tl = gsap.timeline({ defaults: { ease: "expo.out" }, onComplete: done });
        tl.fromTo(
          root.current.querySelector("[data-intro-pulse]"),
          { strokeDashoffset: 1 },
          { strokeDashoffset: 0, duration: 0.85, ease: "power2.inOut" },
        )
          .to(
            root.current.querySelector("[data-intro-count]"),
            { opacity: 0, duration: 0.2 },
            ">-0.1",
          )
          .to(root.current, { yPercent: -100, duration: 0.7, ease: "expo.inOut" }, ">")
          .from(split?.lines ?? [], { yPercent: 110, duration: 0.9, stagger: 0.08 }, "<0.35")
          // Só movimento, sem opacidade: o texto continua contando como pintado.
          .from(rest, { y: 24, duration: 0.7, stagger: 0.06 }, "<0.3");

        const skip = () => tl.progress(1);
        window.addEventListener("pointerdown", skip, { once: true });
        window.addEventListener("keydown", skip, { once: true });
        cleanup = () => {
          window.removeEventListener("pointerdown", skip);
          window.removeEventListener("keydown", skip);
          tl.kill();
          split?.revert();
        };
      },
      done, // falhou o download: tira a abertura
    );
    return () => {
      cancelled = true;
      cleanup();
      done();
    };
  }, []);

  return (
    <div
      ref={root}
      aria-hidden
      className="intro-overlay fixed inset-0 z-[60] hidden flex-col items-center justify-center gap-6 bg-background"
    >
      <svg viewBox="0 0 32 32" className="h-24 w-[min(80vw,56rem)]" preserveAspectRatio="none">
        <path
          data-intro-pulse
          d={PULSE_PATH}
          pathLength={1}
          fill="none"
          stroke="currentColor"
          strokeWidth={0.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          className="text-acid-ink [stroke-dasharray:1] [stroke-dashoffset:1]"
          style={{ strokeWidth: 3 }}
        />
      </svg>
      <p
        data-intro-count
        className="font-display text-sm font-medium tracking-[0.3em] text-fg-muted"
      >
        CRAVA BET
      </p>
    </div>
  );
}
