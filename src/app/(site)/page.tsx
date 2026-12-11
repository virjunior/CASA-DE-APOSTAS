import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <LogoMark animated title={null} className="size-16 text-fg" />
      <h1 className="font-display text-7xl font-semibold uppercase">PULSO</h1>
      <p className="max-w-md text-fg-muted">
        Casa de apostas de demonstração. Crie uma conta e receba 1.000 créditos para testar.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/cadastro">Criar conta</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/design-system">Ver o design system</Link>
        </Button>
      </div>
    </main>
  );
}
