"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { formatCredits } from "@/lib/format";
import { depositDemoAction } from "@/server/responsible/actions";

/** Adiciona créditos fictícios, respeitando o limite de créditos e a autoexclusão. */
export function DepositDemo({ options }: { options: readonly number[] }) {
  const [message, setMessage] = useState<{ text: string; limit: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  const add = (amountCents: number) =>
    startTransition(async () => {
      const r = await depositDemoAction({ amountCents });
      setMessage(
        r.ok
          ? { text: `${formatCredits(amountCents)} créditos adicionados.`, limit: false }
          : { text: r.message, limit: r.code.endsWith("LIMIT") || r.code === "SELF_EXCLUDED" },
      );
    });

  return (
    <section
      aria-labelledby="add-credits"
      className="flex flex-col gap-2 rounded-md border border-line p-4"
    >
      <h2 id="add-credits" className="font-medium">
        Adicionar créditos de demonstração
      </h2>
      <p className="text-sm text-fg-muted">
        Fictícios e grátis. Contam para o seu limite de créditos adicionados.
      </p>
      <div className="flex flex-wrap gap-2">
        {options.map((c) => (
          <Button key={c} variant="outline" size="sm" disabled={pending} onClick={() => add(c)}>
            + {formatCredits(c)}
          </Button>
        ))}
      </div>
      <p role="status" className="text-sm" data-testid="deposit-status">
        {message?.text}
        {message?.limit ? (
          <>
            {" "}
            <Link href="/jogo-responsavel" className="font-medium underline">
              Ver meus limites
            </Link>
          </>
        ) : null}
      </p>
    </section>
  );
}
