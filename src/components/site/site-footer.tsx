import Link from "next/link";

const LINKS = [
  { href: "/como-funcionam-as-odds", label: "Como funcionam as odds" },
  { href: "/jogo-responsavel", label: "Jogo responsável" },
  { href: "/privacidade", label: "Privacidade" },
];

/** Rodapé curto. O espaço de baixo no celular é o da barra de abas, que fica por cima. */
export function SiteFooter() {
  return (
    <footer className="border-t border-line px-4 pt-6 pb-28 text-sm text-fg-muted sm:px-5 md:pb-8">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p>
          A Crava Bet é uma demonstração de portfólio. Créditos fictícios, sem dinheiro de verdade.
        </p>
        <nav aria-label="Rodapé">
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="inline-flex min-h-6 items-center underline-offset-4 hover:text-foreground hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
