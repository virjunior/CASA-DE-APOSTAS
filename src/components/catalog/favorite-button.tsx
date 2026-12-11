"use client";

import { Star } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { cn } from "cn";
import { toggleFavorite } from "@/server/favorites/actions";

type Props = {
  entityType: "EVENT" | "COMPETITION";
  entityId: string;
  /** Nome do que se favorita, para o leitor de tela: "Favoritar Liga Nacional A". */
  name: string;
  initial: boolean;
  signedIn: boolean;
  className?: string;
};

const base =
  "inline-flex size-10 shrink-0 items-center justify-center rounded-sm text-fg-muted transition-colors hover:text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export function FavoriteButton({
  entityType,
  entityId,
  name,
  initial,
  signedIn,
  className,
}: Props) {
  const [on, setOn] = useOptimistic(initial);
  const [pending, start] = useTransition();

  if (!signedIn) {
    return (
      <Link
        href="/entrar"
        className={cn(base, className)}
        aria-label={`Entre para favoritar ${name}`}
      >
        <Star aria-hidden className="size-5" />
      </Link>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`Favoritar ${name}`}
      disabled={pending}
      onClick={() =>
        start(async () => {
          setOn(!on);
          await toggleFavorite({ entityType, entityId, on: !on });
        })
      }
      className={cn(base, on && "text-acid-ink", className)}
    >
      <Star aria-hidden className={cn("size-5", on && "fill-current")} />
    </button>
  );
}
