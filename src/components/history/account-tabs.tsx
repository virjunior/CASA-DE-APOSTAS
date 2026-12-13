import Link from "next/link";
import { cn } from "cn";

/** Alterna entre "Minhas apostas", "Extrato", a carteira (Pix e saque) e os limites de jogo responsável. */
export function AccountTabs({ active }: { active: "apostas" | "extrato" | "carteira" | "limites" }) {
  const tabs = [
    { key: "apostas", href: "/apostas", label: "Apostas" },
    { key: "extrato", href: "/extrato", label: "Extrato" },
    { key: "carteira", href: "/carteira", label: "Carteira" },
    { key: "limites", href: "/jogo-responsavel", label: "Limites" },
  ] as const;
  return (
    <nav aria-label="Sua conta" className="flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={active === t.key ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            active === t.key
              ? "border-acid-ink text-fg"
              : "border-transparent text-fg-muted hover:text-fg",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
