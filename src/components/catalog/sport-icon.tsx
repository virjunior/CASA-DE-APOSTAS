import {
  Basketball,
  BoxingGlove,
  Football,
  Gamepad2,
  Medal,
  TennisBall,
  Trophy,
  Volleyball,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";

const ICONS: Record<string, LucideIcon> = {
  futebol: Football,
  basquete: Basketball,
  tenis: TennisBall,
  mma: BoxingGlove,
  volei: Volleyball,
  esports: Gamepad2,
  turfe: Medal,
};

/** Ícone do esporte (decorativo: o nome sempre aparece ao lado). */
export function SportIcon({ slug, className }: { slug: string; className?: string }) {
  const Icon = ICONS[slug] ?? Trophy;
  return <Icon aria-hidden className={cn("size-4 shrink-0", className)} />;
}
