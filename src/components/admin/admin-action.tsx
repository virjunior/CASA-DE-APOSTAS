"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseCredits } from "@/lib/format";
import {
  adjustCreditsAction,
  cancelEventAction,
  setCasinoEdgeAction,
  setEventMarketsAction,
  setHouseMarginAction,
} from "@/server/admin/actions";
import type { OpResult } from "@/server/admin/operations";

function Status({ result }: { result: OpResult | null }) {
  return (
    <p role="status" className={`text-sm ${result && !result.ok ? "text-down" : "text-fg-muted"}`}>
      {result?.message}
    </p>
  );
}

export function EventActions({
  eventId,
  open,
  suspended,
  cancellable,
}: {
  eventId: string;
  open: number;
  suspended: number;
  cancellable: boolean;
}) {
  const id = `evento${useId()}`;
  const [result, setResult] = useState<OpResult | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<OpResult>) => start(async () => setResult(await fn()));

  function onCancel(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const reason = String(new FormData(e.currentTarget).get("reason") ?? "");
    run(() => cancelEventAction({ eventId, reason }));
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {open ? (
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => run(() => setEventMarketsAction({ eventId, status: "SUSPENDED" }))}
          >
            Suspender mercados
          </Button>
        ) : null}
        {suspended ? (
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => run(() => setEventMarketsAction({ eventId, status: "OPEN" }))}
          >
            Reabrir mercados
          </Button>
        ) : null}
        {cancellable && !cancelling ? (
          <Button
            size="sm"
            variant="destructive"
            disabled={pending}
            onClick={() => setCancelling(true)}
          >
            Cancelar evento
          </Button>
        ) : null}
      </div>
      {cancelling ? (
        <form onSubmit={onCancel} className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-reason`} className="text-sm font-medium">
              Motivo do cancelamento
            </label>
            <Input id={`${id}-reason`} name="reason" required minLength={3} className="h-9 w-64" />
          </div>
          <Button size="sm" variant="destructive" type="submit" disabled={pending}>
            Confirmar cancelamento
          </Button>
          <Button size="sm" variant="ghost" type="button" onClick={() => setCancelling(false)}>
            Voltar
          </Button>
        </form>
      ) : null}
      <Status result={result} />
    </div>
  );
}

export function AdjustCredits({ userId, name }: { userId: string; name: string }) {
  const id = `ajuste${useId()}`;
  const [openForm, setOpenForm] = useState(false);
  const [result, setResult] = useState<OpResult | null>(null);
  const [pending, start] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const cents = parseCredits(String(fd.get("amount") ?? "").replace(/^[-−]/, ""));
    if (cents === null || cents === 0) {
      setResult({ ok: false, message: "Digite um valor, como 50 ou 12,50." });
      return;
    }
    const sign = fd.get("direction") === "debit" ? -1 : 1;
    start(async () =>
      setResult(
        await adjustCreditsAction({
          userId,
          amountCents: sign * cents,
          reason: String(fd.get("reason") ?? ""),
        }),
      ),
    );
  }

  if (!openForm)
    return (
      <div className="flex flex-col gap-1">
        <Button
          size="sm"
          variant="outline"
          onClick={() => setOpenForm(true)}
          aria-label={`Ajustar créditos de ${name}`}
        >
          Ajustar créditos
        </Button>
        <Status result={result} />
      </div>
    );
  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-col gap-2"
      aria-label={`Ajustar créditos de ${name}`}
    >
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-direction`} className="text-sm font-medium">
            Tipo
          </label>
          <select
            id={`${id}-direction`}
            name="direction"
            className="h-9 rounded-md border border-input bg-surface px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <option value="credit">Crédito</option>
            <option value="debit">Débito</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-amount`} className="text-sm font-medium">
            Valor
          </label>
          <Input
            id={`${id}-amount`}
            name="amount"
            inputMode="decimal"
            className="h-9 w-28 tabular font-mono"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-reason`} className="text-sm font-medium">
            Motivo
          </label>
          <Input id={`${id}-reason`} name="reason" className="h-9 w-48" />
        </div>
      </div>
      <div className="flex gap-2">
        <Button size="sm" type="submit" disabled={pending}>
          Aplicar
        </Button>
        <Button size="sm" variant="ghost" type="button" onClick={() => setOpenForm(false)}>
          Fechar
        </Button>
      </div>
      <Status result={result} />
    </form>
  );
}

function PercentForm({
  bps,
  label,
  button,
  hint,
  example,
  save,
}: {
  bps: number;
  label: string;
  button: string;
  hint: string;
  example: string;
  save: (bps: number) => Promise<OpResult>;
}) {
  const id = `pct${useId()}`;
  const [result, setResult] = useState<OpResult | null>(null);
  const [pending, start] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const text = String(new FormData(e.currentTarget).get("pct") ?? "").replace(",", ".");
    const pct = Number(text);
    if (!text.trim() || !Number.isFinite(pct)) {
      setResult({ ok: false, message: `Digite a margem em %, como ${example}.` });
      return;
    }
    start(async () => setResult(await save(Math.round(pct * 100))));
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-pct`} className="font-medium">
            {label}
          </label>
          <Input
            id={`${id}-pct`}
            name="pct"
            inputMode="decimal"
            defaultValue={String(bps / 100).replace(".", ",")}
            aria-describedby={`${id}-hint`}
            className="w-28 tabular font-mono"
          />
        </div>
        <Button type="submit" disabled={pending}>
          {button}
        </Button>
      </div>
      <p id={`${id}-hint`} className="text-sm text-fg-muted">
        {hint}
      </p>
      <Status result={result} />
    </form>
  );
}

export function MarginForm({ bps }: { bps: number }) {
  return (
    <PercentForm
      bps={bps}
      label="Margem padrão (%)"
      button="Salvar margem"
      example="6 ou 6,5"
      hint="Entre 2% e 15%. Vale para mercados novos vindos dos providers; os já publicados não mudam."
      save={(v) => setHouseMarginAction({ bps: v })}
    />
  );
}

export function CasinoEdgeForm({ bps }: { bps: number }) {
  return (
    <PercentForm
      bps={bps}
      label="Margem do crash e do mines (%)"
      button="Salvar margem do cassino"
      example="1 ou 1,5"
      hint="Entre 0% e 5% (RTP de 100% a 95%). Vale para rodadas novas; cada rodada guarda a margem dela, e a conferência usa essa."
      save={(v) => setCasinoEdgeAction({ bps: v })}
    />
  );
}
