import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <LogoMark animated title={null} className="size-16 text-fg" />
      <h1 className="font-display text-7xl font-semibold uppercase">PULSO</h1>
      <p className="max-w-md text-fg-muted">
        Demo de portfólio — créditos fictícios, sem valor real.
      </p>
      <Button asChild variant="outline">
        <Link href="/design-system">Ver o design system</Link>
      </Button>
    </main>
  );
}
