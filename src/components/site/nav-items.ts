import { Radio, Spade, Star, Ticket, Trophy, type LucideIcon } from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  match: (path: string) => boolean;
};

/** Itens principais: os mesmos na barra do topo (computador) e na barra de abas (celular). */
export const NAV_ITEMS: NavItem[] = [
  {
    href: "/esportes",
    label: "Esportes",
    icon: Trophy,
    match: (p) => p.startsWith("/esportes") || p.startsWith("/evento"),
  },
  { href: "/ao-vivo", label: "Ao vivo", icon: Radio, match: (p) => p.startsWith("/ao-vivo") },
  { href: "/cassino", label: "Cassino", icon: Spade, match: (p) => p.startsWith("/cassino") },
  { href: "/favoritos", label: "Favoritos", icon: Star, match: (p) => p.startsWith("/favoritos") },
  {
    href: "/apostas",
    label: "Apostas",
    icon: Ticket,
    match: (p) => p.startsWith("/apostas") || p.startsWith("/extrato"),
  },
];
