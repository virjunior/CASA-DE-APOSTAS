import { Bomb, Cherry, Disc3, Spade, Triangle, TrendingUp, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { cn } from "cn";
import { PageHeading } from "@/components/catalog/page-heading";
import { casinoEdgeBps } from "@/server/casino/casino";
import { prisma } from "@/server/db/prisma";
import { BLACKJACK_RTP_BPS } from "@/server/domain/casino/blackjack";
import { PLINKO_RTP_BPS } from "@/server/domain/casino/plinko";
import { ROULETTE_RTP_BPS } from "@/server/domain/casino/roulette";
import { SLOT_RTP_BPS } from "@/server/domain/casino/slot";

export const metadata: Metadata = { title: "Cassino | Crava Bet" };

type Game = {
  name: string;
  text: string;
  href: string;
  Icon: LucideIcon;
  /** Retorno ao jogador em pontos-base; "edge" = segue a margem do admin (crash e mines, D37). */
  rtp: number | "edge";
  /** Cor do ícone e do brilho da capa (tokens do tema). */
  tone: "acid" | "up" | "down" | "fg";
};

const GAMES: Game[] = [
  {
    name: "Plinko",
    text: "A bola desce pelos pinos; as pontas pagam até 1000×.",
    href: "/cassino/plinko",
    Icon: Triangle,
    rtp: PLINKO_RTP_BPS,
    tone: "acid",
  },
  {
    name: "Caça-níquel",
    text: "Três rolos e uma linha, com a tabela de prêmios à mostra.",
    href: "/cassino/caca-niquel",
    Icon: Cherry,
    rtp: SLOT_RTP_BPS,
    tone: "down",
  },
  {
    name: "Crash",
    text: "O multiplicador sobe ao vivo; saque antes de ele cair.",
    href: "/cassino/crash",
    Icon: TrendingUp,
    rtp: "edge",
    tone: "up",
  },
  {
    name: "Mines",
    text: "Abra casas na grade; o prêmio cresce a cada acerto.",
    href: "/cassino/mines",
    Icon: Bomb,
    rtp: "edge",
    tone: "fg",
  },
  {
    name: "Roleta europeia",
    text: "Um zero só, com a chance de cada aposta à mostra.",
    href: "/cassino/roleta",
    Icon: Disc3,
    rtp: ROULETTE_RTP_BPS,
    tone: "down",
  },
  {
    name: "Blackjack",
    text: "Pedir, parar, dobrar ou dividir, com as regras da mesa na tela.",
    href: "/cassino/blackjack",
    Icon: Spade,
    rtp: BLACKJACK_RTP_BPS,
    tone: "fg",
  },
];

const TONE = {
  acid: { icon: "text-acid-ink", glow: "from-acid-ink/25" },
  up: { icon: "text-up", glow: "from-up/25" },
  down: { icon: "text-down", glow: "from-down/25" },
  fg: { icon: "text-fg", glow: "from-fg/15" },
} as const;

/** Vitrine do cassino: capa desenhada com ícone e cor do tema, nome, descrição e o retorno ao jogador. */
export default function Page() {
  return (
    <main className="flex flex-col gap-8">
      <PageHeading title="Cassino">
        Jogos próprios, com os mesmos créditos fictícios e os mesmos limites de jogo responsável.
        Todo sorteio é feito no servidor e dá para conferir.
      </PageHeading>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {GAMES.map((g) => {
          const t = TONE[g.tone];
          return (
            <li
              key={g.name}
              className="group relative flex flex-col overflow-hidden rounded-lg border border-line bg-surface transition-colors has-[a:hover]:border-line-strong"
            >
              <div
                aria-hidden
                className={cn(
                  "relative flex aspect-[16/9] items-center justify-center bg-radial-[at_50%_60%] to-transparent to-70%",
                  t.glow,
                )}
              >
                {/* Grade de pontos ao fundo: textura própria, sem imagem. */}
                <div className="absolute inset-0 bg-[radial-gradient(var(--color-line)_1px,transparent_1px)] [background-size:14px_14px] opacity-60" />
                <g.Icon
                  className={cn(
                    "relative size-16 transition-transform duration-300 motion-safe:group-has-[a:hover]:scale-110",
                    t.icon,
                  )}
                  strokeWidth={1.5}
                />
              </div>
              <div className="flex flex-1 flex-col gap-1 border-t border-line p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <Link
                    href={g.href}
                    className="font-display text-lg font-semibold outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring"
                  >
                    {g.name}
                  </Link>
                  <span className="shrink-0 tabular font-mono text-xs text-fg-muted">
                    RTP{" "}
                    {g.rtp === "edge" ? (
                      <Suspense fallback="…">
                        <EdgeRtp />
                      </Suspense>
                    ) : (
                      pct(g.rtp)
                    )}
                  </span>
                </div>
                <p className="text-sm text-fg-muted">{g.text}</p>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-fg-muted">
        RTP é o retorno ao jogador: quanto do que se aposta volta em prêmios, em média, no longo
        prazo. A diferença é a margem da casa.
      </p>
    </main>
  );
}

const pct = (bps: number) =>
  `${(bps / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;

/** Crash e mines: o retorno é 100% menos a margem atual do admin. */
async function EdgeRtp() {
  await connection();
  return pct(10_000 - (await casinoEdgeBps(prisma)));
}
