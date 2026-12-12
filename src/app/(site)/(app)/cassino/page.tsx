import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/catalog/empty-state";
import { PageHeading } from "@/components/catalog/page-heading";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Cassino | Crava Bet" };

const GAMES = [
  { name: "Roleta europeia", text: "Um zero só, com a chance de cada aposta à mostra." },
  { name: "Blackjack", text: "Pedir, parar ou dobrar, com as regras da mesa na tela." },
  { name: "Crash", text: "O multiplicador sobe ao vivo; saia antes de ele cair." },
  { name: "Mines", text: "Abra casas na grade; a odd cresce a cada acerto." },
];

/** Porta de entrada do cassino (fase 16c). Por enquanto só anuncia o que vem, sem jogo de mentira. */
export default function Page() {
  return (
    <main className="flex flex-col gap-8">
      <PageHeading title="Cassino">
        Jogos de mesa com os mesmos créditos fictícios e os mesmos limites de jogo responsável.
      </PageHeading>
      <EmptyState
        title="Em construção"
        action={
          <Button asChild variant="outline">
            <Link href="/esportes">Voltar aos esportes</Link>
          </Button>
        }
      >
        O cassino ainda não abriu. Estes são os primeiros jogos da fila, com sorteio no servidor e
        resultado que dá para conferir.
      </EmptyState>
      <ul className="grid gap-3 sm:grid-cols-2">
        {GAMES.map((g) => (
          <li key={g.name} className="rounded-md border border-line bg-surface p-4">
            <p className="font-medium">{g.name}</p>
            <p className="text-sm text-fg-muted">{g.text}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
