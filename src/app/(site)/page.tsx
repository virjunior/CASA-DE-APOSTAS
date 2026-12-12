import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LandingBackdrop } from "@/components/landing/landing-backdrop";
import { INTRO_SCRIPT, LandingIntro } from "@/components/landing/landing-intro";
import { InlineScript } from "@/components/site/inline-script";
import { CursorRing, Magnetic, SmoothScroll } from "@/components/landing/landing-motion";
import { LiveBoard } from "@/components/landing/live-board";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Crava Bet: casa de apostas de demonstração",
  description:
    "Odds ao vivo, múltiplas, sistema, criar aposta, cash out e turfe, com créditos fictícios. Um projeto de portfólio.",
};

const FEATURES: { href: string; title: string; text: string }[] = [
  {
    href: "/ao-vivo",
    title: "Ao vivo",
    text: "Placar, relógio e lances em tempo real. A odd sobe ou desce a cada gol, com seta para mostrar o lado.",
  },
  {
    href: "/esportes/futebol",
    title: "Simples, múltipla e sistema",
    text: "Monte o bilhete do seu jeito. O retorno possível aparece antes de você apostar, centavo por centavo.",
  },
  {
    href: "/esportes/futebol",
    title: "Criar aposta",
    text: "Junte resultado, gols, escanteios e quem marca do mesmo jogo numa aposta só, com odd calculada na hora.",
  },
  {
    href: "/apostas",
    title: "Cash out",
    text: "Encerre a aposta antes do fim pelo valor do momento, inteiro ou só uma parte.",
  },
  {
    href: "/esportes/turfe",
    title: "Turfe",
    text: "Vencedor, placê, exata e trifeta, com a corrida desenhada na tela enquanto acontece.",
  },
  {
    href: "/jogo-responsavel",
    title: "Limites de verdade",
    text: "Limite de perda, de valor apostado e de tempo, e autoexclusão. Funcionam como numa casa real.",
  },
];

export default function Home() {
  return (
    <main className="flex flex-col">
      <InlineScript html={INTRO_SCRIPT} />
      <LandingIntro />
      <SmoothScroll />
      <CursorRing />

      <section
        aria-labelledby="hero-title"
        className="relative isolate flex min-h-[calc(100svh-6rem)] flex-col justify-end overflow-hidden px-4 pt-24 pb-14 sm:px-8 lg:px-12"
      >
        <LandingBackdrop />
        <div className="relative mx-auto w-full max-w-7xl">
          <h1
            id="hero-title"
            data-hero-title
            className="font-display text-[clamp(3.25rem,10.5vw,10rem)] leading-[0.86] font-semibold tracking-[-0.02em] uppercase"
          >
            <span className="block">Cada lance</span> <span className="block">mexe na odd</span>
          </h1>
          <div className="mt-8 flex flex-col gap-8 sm:flex-row sm:items-end sm:justify-between">
            <p
              data-hero-rest
              className="max-w-md text-lg leading-relaxed text-pretty text-fg-muted"
            >
              A Crava Bet é uma casa de apostas de demonstração: jogos ao vivo, múltiplas, cash out
              e turfe. Os créditos são fictícios, então dá para testar tudo sem gastar nada.
            </p>
            <div data-hero-rest className="flex flex-wrap gap-3">
              <Magnetic>
                <Button asChild size="lg">
                  <Link href="/esportes" prefetch={false}>
                    Ver os jogos
                  </Link>
                </Button>
              </Magnetic>
              <Magnetic>
                <Button asChild size="lg" variant="outline">
                  <Link href="/cadastro" prefetch={false}>
                    Criar conta com 1.000 créditos
                  </Link>
                </Button>
              </Magnetic>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="agora" className="px-4 py-20 sm:px-8 lg:px-12">
        <div className="mx-auto grid w-full max-w-7xl gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="flex flex-col gap-4">
            <h2 id="agora" className="font-display text-4xl font-semibold uppercase sm:text-5xl">
              Agora na Crava Bet
            </h2>
            <p className="max-w-sm text-fg-muted">
              Jogos de verdade e simulados, com odds que andam com o relógio. Toque num jogo para
              ver todos os mercados.
            </p>
          </div>
          <Suspense fallback={<Skeleton className="h-96 w-full" />}>
            <LiveBoard />
          </Suspense>
        </div>
      </section>

      <section aria-labelledby="recursos" className="px-4 py-20 sm:px-8 lg:px-12">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-10">
          <h2 id="recursos" className="font-display text-4xl font-semibold uppercase sm:text-5xl">
            O que dá para fazer
          </h2>
          <ul className="grid border-t border-line md:grid-cols-2">
            {FEATURES.map((f) => (
              <li
                key={f.title}
                className="border-b border-line md:odd:border-r md:odd:pr-8 md:even:pl-8"
              >
                <Link
                  prefetch={false}
                  href={f.href}
                  className="group flex h-full flex-col gap-2 py-8 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span className="font-display text-2xl font-semibold uppercase decoration-acid-ink decoration-2 underline-offset-8 group-hover:underline sm:text-3xl">
                    {f.title}
                  </span>
                  <span className="max-w-md text-fg-muted">{f.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="comecar" className="px-4 pt-10 pb-24 sm:px-8 lg:px-12">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-start gap-6 rounded-xl border border-line bg-surface bg-field-grid p-8 sm:p-12">
          <h2
            id="comecar"
            className="max-w-2xl font-display text-4xl font-semibold uppercase sm:text-6xl"
          >
            1.000 créditos para começar
          </h2>
          <p className="max-w-lg text-fg-muted">
            Nenhum real entra ou sai. Se quiser entender o preço antes de apostar, veja{" "}
            <Link
              prefetch={false}
              href="/como-funcionam-as-odds"
              className="text-foreground underline underline-offset-4"
            >
              como funcionam as odds
            </Link>
            .
          </p>
          <Magnetic>
            <Button asChild size="lg">
              <Link href="/cadastro" prefetch={false}>
                Criar conta
              </Link>
            </Button>
          </Magnetic>
        </div>
      </section>
    </main>
  );
}
