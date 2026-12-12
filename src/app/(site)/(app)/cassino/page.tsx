import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/catalog/page-heading";

export const metadata: Metadata = { title: "Cassino | Crava Bet" };

const GAMES = [
  {
    name: "Roleta europeia",
    text: "Um zero só, com a chance de cada aposta à mostra.",
    href: "/cassino/roleta",
  },
  {
    name: "Blackjack",
    text: "Pedir, parar, dobrar ou dividir, com as regras da mesa na tela.",
    href: "/cassino/blackjack",
  },
  {
    name: "Crash",
    text: "O multiplicador sobe ao vivo; saque antes de ele cair.",
    href: "/cassino/crash",
  },
  {
    name: "Mines",
    text: "Abra casas na grade; o prêmio cresce a cada acerto.",
    href: "/cassino/mines",
  },
  {
    name: "Caça-níquel",
    text: "Três rolos e uma linha, com a tabela de prêmios à mostra.",
    href: "/cassino/caca-niquel",
  },
];

/** Entrada do cassino (fase 16c): os jogos abertos levam à mesa; os outros dizem que ainda vêm. */
export default function Page() {
  return (
    <main className="flex flex-col gap-8">
      <PageHeading title="Cassino">
        Jogos de mesa com os mesmos créditos fictícios e os mesmos limites de jogo responsável. Todo
        sorteio é feito no servidor e dá para conferir.
      </PageHeading>
      <ul className="grid gap-3 sm:grid-cols-2">
        {GAMES.map((g) => (
          <li
            key={g.name}
            className="relative flex flex-col gap-1 rounded-md border border-line bg-surface p-4 has-[a:hover]:border-line-strong"
          >
            {g.href ? (
              <Link
                href={g.href}
                className="font-medium outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-ring"
              >
                {g.name}
              </Link>
            ) : (
              <p className="font-medium">
                {g.name} <span className="text-sm font-normal text-fg-muted">· em breve</span>
              </p>
            )}
            <p className="text-sm text-fg-muted">{g.text}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
