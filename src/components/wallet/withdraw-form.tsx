"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCredits, parseCredits } from "@/lib/format";
import { requestWithdrawalAction } from "@/server/payments/actions";

/** Pedido de saque fictício: o valor sai do saldo agora e espera a aprovação da equipe. */
export function WithdrawForm({ minCents, maxCents }: { minCents: number; maxCents: number }) {
  const inputId = useId();
  const hintId = useId();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const cents = parseCredits(String(new FormData(form).get("amount") ?? ""));
    if (cents === null || cents <= 0) {
      setMessage({ text: "Digite um valor, por exemplo 50 ou 50,00.", error: true });
      return;
    }
    start(async () => {
      const r = await requestWithdrawalAction({ amountCents: cents });
      setMessage({ text: r.message, error: !r.ok });
      if (r.ok) form.reset();
    });
  }

  return (
    <section
      aria-labelledby="withdraw-title"
      className="flex flex-col gap-3 rounded-md border border-line p-4 sm:p-5"
      data-testid="withdraw"
    >
      <h2 id="withdraw-title" className="font-display text-xl font-semibold uppercase">
        Sacar
      </h2>
      <p id={hintId} className="text-sm text-fg-muted">
        Entre {formatCredits(minCents)} e {formatCredits(maxCents)} créditos. O valor sai do saldo
        na hora e a equipe aprova; se recusar, ele volta. Demonstração: nenhum dinheiro é enviado.
      </p>
      <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor={inputId} className="text-sm text-fg-muted">
            Valor do saque
          </label>
          <Input
            id={inputId}
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            aria-describedby={hintId}
            className="w-36"
          />
        </div>
        <Button type="submit" disabled={pending}>
          Pedir saque
        </Button>
      </form>
      <p
        role="status"
        className={`text-sm empty:hidden ${message?.error ? "text-down" : ""}`}
        data-testid="withdraw-status"
      >
        {message?.text}
      </p>
    </section>
  );
}
