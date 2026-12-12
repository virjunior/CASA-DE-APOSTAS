"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { DEMO_LOCKED_MESSAGE } from "@/lib/demo";
import { Input } from "@/components/ui/input";
import { formatCredits, formatDateTime, parseCredits } from "@/lib/format";
import type { Limits } from "@/server/domain/responsible/limits";
import { saveLimitsAction } from "@/server/responsible/actions";

type AmountField = "depositLimitCents" | "lossLimitCents" | "stakeLimitCents";

const AMOUNT_FIELDS: { key: AmountField; label: string; hint: string }[] = [
  {
    key: "lossLimitCents",
    label: "Limite de perda",
    hint: "Quanto você aceita perder no período, já descontando o que ganhou.",
  },
  {
    key: "stakeLimitCents",
    label: "Limite de valor apostado",
    hint: "A soma de todas as apostas feitas no período.",
  },
  {
    key: "depositLimitCents",
    label: "Limite de créditos adicionados",
    hint: "Quantos créditos de demonstração você pode adicionar no período.",
  },
];

const PERIODS = [
  { value: 1, label: "24 horas" },
  { value: 7, label: "7 dias" },
  { value: 30, label: "30 dias" },
] as const;

const toText = (cents: number | null) => (cents === null ? "" : formatCredits(cents));

export function LimitsForm({ limits }: { limits: Limits }) {
  const id = `limites${useId()}`;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus(null);
    const fd = new FormData(e.currentTarget);
    const errs: Record<string, string> = {};
    const amount = (key: string) => {
      const text = String(fd.get(key) ?? "").trim();
      if (!text) return null;
      const cents = parseCredits(text);
      if (cents === null || cents <= 0)
        errs[key] = "Digite um valor como 200 ou 150,50, ou deixe vazio.";
      return cents;
    };
    const minutesText = String(fd.get("sessionLimitMin") ?? "").trim();
    let minutes: number | null = null;
    if (minutesText) {
      minutes = Number(minutesText);
      if (!Number.isInteger(minutes) || minutes < 5 || minutes > 1440)
        errs.sessionLimitMin = "Use minutos inteiros, de 5 a 1440, ou deixe vazio.";
    }
    const requested = {
      periodDays: Number(fd.get("periodDays")) as Limits["periodDays"],
      depositLimitCents: amount("depositLimitCents"),
      lossLimitCents: amount("lossLimitCents"),
      stakeLimitCents: amount("stakeLimitCents"),
      sessionLimitMin: minutes,
    };
    setErrors(errs);
    const first = Object.keys(errs)[0];
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus();
      return;
    }
    startTransition(async () => {
      const r = await saveLimitsAction(requested);
      if (!r.ok) {
        setStatus(
          r.code === "AUTH"
            ? "Entre na sua conta para salvar."
            : r.code === "DEMO"
              ? DEMO_LOCKED_MESSAGE
              : r.code === "RATE"
                ? "Muitos pedidos seguidos. Espere um minuto e tente de novo."
                : "Algo não confere. Revise os campos.",
        );
        return;
      }
      setStatus(
        r.pending && r.pendingFrom
          ? `Salvo. O que aperta já vale; o que afrouxa passa a valer em ${formatDateTime(new Date(r.pendingFrom))}.`
          : "Salvo. Os limites já valem.",
      );
    });
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="flex flex-col gap-5"
      aria-labelledby={`${id}-title`}
    >
      <h2 id={`${id}-title`} className="font-display text-xl font-semibold uppercase">
        Seus limites
      </h2>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-medium">Período dos limites</legend>
        <div className="flex flex-wrap gap-2">
          {PERIODS.map((p) => (
            <label
              key={p.value}
              className="flex h-11 cursor-pointer items-center gap-2 rounded-md border border-line-strong px-4 has-checked:border-acid-ink has-checked:bg-surface-2 has-focus-visible:ring-2 has-focus-visible:ring-ring"
            >
              <input
                type="radio"
                name="periodDays"
                value={p.value}
                defaultChecked={limits.periodDays === p.value}
                className="accent-acid-ink"
              />
              {p.label}
            </label>
          ))}
        </div>
        <p className="text-sm text-fg-muted">
          A janela é móvel: conta sempre o período que acabou de passar.
        </p>
      </fieldset>

      {AMOUNT_FIELDS.map((f) => (
        <div key={f.key} className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-${f.key}`} className="font-medium">
            {f.label} <span className="font-normal text-fg-muted">(créditos)</span>
          </label>
          <Input
            id={`${id}-${f.key}`}
            name={f.key}
            inputMode="decimal"
            autoComplete="off"
            placeholder="Sem limite"
            defaultValue={toText(limits[f.key])}
            aria-invalid={errors[f.key] ? true : undefined}
            aria-describedby={`${id}-${f.key}-hint${errors[f.key] ? ` ${id}-${f.key}-err` : ""}`}
            className="max-w-xs tabular font-mono"
          />
          <p id={`${id}-${f.key}-hint`} className="text-sm text-fg-muted">
            {f.hint}
          </p>
          {errors[f.key] ? (
            <p id={`${id}-${f.key}-err`} className="text-sm font-medium text-down">
              {errors[f.key]}
            </p>
          ) : null}
        </div>
      ))}

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-sessionLimitMin`} className="font-medium">
          Limite de sessão <span className="font-normal text-fg-muted">(minutos)</span>
        </label>
        <Input
          id={`${id}-sessionLimitMin`}
          name="sessionLimitMin"
          inputMode="numeric"
          autoComplete="off"
          placeholder="Sem limite"
          defaultValue={limits.sessionLimitMin ?? ""}
          aria-invalid={errors.sessionLimitMin ? true : undefined}
          aria-describedby={`${id}-sessionLimitMin-hint${errors.sessionLimitMin ? ` ${id}-sessionLimitMin-err` : ""}`}
          className="max-w-xs tabular font-mono"
        />
        <p id={`${id}-sessionLimitMin-hint`} className="text-sm text-fg-muted">
          Contado desde a primeira aposta de uma sequência. Passou do tempo, as apostas param até
          você ficar 30 minutos sem apostar.
        </p>
        {errors.sessionLimitMin ? (
          <p id={`${id}-sessionLimitMin-err`} className="text-sm font-medium text-down">
            {errors.sessionLimitMin}
          </p>
        ) : null}
      </div>

      <p className="text-sm text-fg-muted">
        Apertar um limite vale na hora. Subir, tirar ou encurtar o período só vale 24 horas depois.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando…" : "Salvar limites"}
        </Button>
        <p role="status" className="text-sm" data-testid="limits-status">
          {status}
        </p>
      </div>
    </form>
  );
}
