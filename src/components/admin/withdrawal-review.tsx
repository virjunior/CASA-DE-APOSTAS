"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { reviewWithdrawalAction } from "@/server/payments/actions";
import type { OpResult } from "@/server/payments/payments";

/** Aprovar ou recusar um saque da fila. Recusar pede motivo: o jogador vê o motivo na carteira. */
export function WithdrawalReview({ withdrawalId, who }: { withdrawalId: string; who: string }) {
  const id = `saque${useId()}`;
  const [rejecting, setRejecting] = useState(false);
  const [result, setResult] = useState<OpResult | null>(null);
  const [pending, start] = useTransition();
  const done = result?.ok === true;

  function onReject(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const reason = String(new FormData(e.currentTarget).get("reason") ?? "");
    start(async () =>
      setResult(await reviewWithdrawalAction({ withdrawalId, decision: "REJECTED", reason })),
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {!done && !rejecting ? (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            disabled={pending}
            aria-label={`Aprovar saque de ${who}`}
            onClick={() =>
              start(async () =>
                setResult(await reviewWithdrawalAction({ withdrawalId, decision: "APPROVED" })),
              )
            }
          >
            Aprovar
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            aria-label={`Recusar saque de ${who}`}
            onClick={() => setRejecting(true)}
          >
            Recusar
          </Button>
        </div>
      ) : null}
      {!done && rejecting ? (
        <form onSubmit={onReject} className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-reason`} className="text-sm font-medium">
              Motivo da recusa
            </label>
            <Input id={`${id}-reason`} name="reason" required minLength={3} className="h-9 w-64" />
          </div>
          <Button size="sm" variant="destructive" type="submit" disabled={pending}>
            Confirmar recusa
          </Button>
          <Button size="sm" variant="ghost" type="button" onClick={() => setRejecting(false)}>
            Voltar
          </Button>
        </form>
      ) : null}
      <p
        role="status"
        className={`text-sm ${result && !result.ok ? "text-down" : "text-fg-muted"}`}
      >
        {result?.message}
      </p>
    </div>
  );
}
