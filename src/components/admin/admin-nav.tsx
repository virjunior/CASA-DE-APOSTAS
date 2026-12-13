"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";

const ITEMS = [
  { href: "/admin", label: "Painel" },
  { href: "/admin/eventos", label: "Eventos" },
  { href: "/admin/usuarios", label: "Usuários" },
  { href: "/admin/risco", label: "Risco" },
  { href: "/admin/pagamentos", label: "Pagamentos" },
  { href: "/admin/auditoria", label: "Auditoria" },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className="overflow-x-auto">
      <ul className="flex gap-1 border-b border-line">
        {ITEMS.map((i) => {
          const active = i.href === "/admin" ? path === "/admin" : path.startsWith(i.href);
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px block border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
                  active
                    ? "border-acid-ink text-fg"
                    : "border-transparent text-fg-muted hover:text-fg",
                )}
              >
                {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
