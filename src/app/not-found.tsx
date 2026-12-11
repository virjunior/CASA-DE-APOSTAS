import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="font-display text-4xl font-semibold uppercase">Página não encontrada</h1>
      <p className="text-fg-muted">O endereço não existe ou saiu do ar.</p>
      <Link href="/esportes" className="font-medium text-acid-ink underline underline-offset-4">
        Ir para os esportes
      </Link>
    </main>
  );
}
