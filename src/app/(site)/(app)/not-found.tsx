import Link from "next/link";
import { EmptyState } from "@/components/catalog/empty-state";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main>
      <h1 className="sr-only">Página não encontrada</h1>
      <EmptyState
        title="Bola fora"
        action={
          <Button asChild>
            <Link href="/esportes">Voltar aos esportes</Link>
          </Button>
        }
      >
        Este jogo ou página não foi encontrado. Pode ter saído do calendário.
      </EmptyState>
    </main>
  );
}
