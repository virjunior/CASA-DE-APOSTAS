"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { canRun3D } from "@/components/landing/can-run-3d";

const PitchField = dynamic(() => import("@/components/landing/pitch-field"), { ssr: false });

const arrow =
  "inline-flex size-10 items-center justify-center rounded-full border border-line-strong bg-background/80 text-fg hover:border-fg disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-line-strong focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none";

/**
 * Faixa de destaques: cards em rolagem lateral com encaixe (arraste no celular, setas no resto) e, atrás, o
 * gramado de pontos da landing reagindo ao mouse. Sem rolagem automática: nada se mexe sozinho além do fundo,
 * que tem botão para parar (WCAG 2.2.2) e não roda em celular, sem GPU ou com reduced-motion.
 */
export function FeaturedStrip({ title, children }: { title: string; children: ReactNode }) {
  const { resolvedTheme } = useTheme();
  const id = useId();
  const box = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [field, setField] = useState(false);
  const [visible, setVisible] = useState(true);
  const [stopped, setStopped] = useState(false);
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    if (!canRun3D()) return;
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 400));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const h = idle(() => setField(true));
    return () => cancel(h);
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(Boolean(e?.isIntersecting)));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const measure = useCallback(() => {
    const el = list.current;
    if (!el) return;
    setEdges({
      start: el.scrollLeft <= 4,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4,
    });
  }, []);

  useEffect(() => {
    measure();
    const el = list.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  const page = (dir: 1 | -1) => {
    const el = list.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <section
      ref={box}
      aria-labelledby={`${id}-t`}
      className="relative isolate overflow-hidden rounded-xl border border-line bg-background"
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        {field ? (
          <div className="absolute inset-0 animate-in duration-1000 fade-in">
            <PitchField
              theme={resolvedTheme}
              paused={!visible || stopped}
              scrollLinked={false}
              cameraZ={34}
            />
          </div>
        ) : (
          <div className="absolute inset-0 bg-[radial-gradient(var(--crava-line-strong)_1px,transparent_1.5px)] [mask-image:radial-gradient(ellipse_at_center,black_10%,transparent_75%)] bg-[length:14px_14px] opacity-60" />
        )}
      </div>

      <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-5">
        <h2 id={`${id}-t`} className="font-display text-xl font-semibold uppercase">
          {title}
        </h2>
        <div className="flex items-center gap-2">
          {field ? (
            <button
              type="button"
              onClick={() => setStopped((s) => !s)}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line-strong bg-background/80 px-3 text-xs font-medium text-fg-muted hover:text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
            >
              {stopped ? (
                <Play aria-hidden className="size-3.5" />
              ) : (
                <Pause aria-hidden className="size-3.5" />
              )}
              {stopped ? "Animar o fundo" : "Parar o fundo"}
            </button>
          ) : null}
          <button
            type="button"
            className={`${arrow} hidden sm:inline-flex`}
            onClick={() => page(-1)}
            disabled={edges.start}
            aria-controls={`${id}-l`}
            aria-label="Destaques anteriores"
          >
            <ChevronLeft aria-hidden className="size-5" />
          </button>
          <button
            type="button"
            className={`${arrow} hidden sm:inline-flex`}
            onClick={() => page(1)}
            disabled={edges.end}
            aria-controls={`${id}-l`}
            aria-label="Próximos destaques"
          >
            <ChevronRight aria-hidden className="size-5" />
          </button>
        </div>
      </div>

      <ul
        ref={list}
        id={`${id}-l`}
        onScroll={measure}
        className="flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-3 overflow-x-auto overscroll-x-contain px-4 pt-4 pb-5 sm:scroll-px-5 sm:px-5 [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </ul>
    </section>
  );
}
