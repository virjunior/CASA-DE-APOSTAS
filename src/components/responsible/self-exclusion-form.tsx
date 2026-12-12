"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { DEMO_LOCKED_MESSAGE } from "@/lib/demo";
import { selfExcludeAction } from "@/server/responsible/actions";

const OPTIONS = [
  { days: 1, label: "24 horas" },
  { days: 7, label: "7 dias" },
  { days: 30, label: "30 dias" },
  { days: 180, label: "6 meses" },
] as const;

export function SelfExclusionForm() {
  const id = `autoexclusao${useId()}`;
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (fd.get("confirm") !== "on") {
      setError("Marque a confirmação para continuar.");
      document.getElementById(`${id}-confirm`)?.focus();
      return;
    }
    setError(null);
    startTransition(async () => {
      const r = await selfExcludeAction({ days: Number(fd.get("days")), confirm: true });
      if (!r.ok)
        setError(
          r.code === "AUTH"
            ? "Entre na sua conta."
            : r.code === "DEMO"
              ? DEMO_LOCKED_MESSAGE
              : "Escolha um prazo.",
        );
    });
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="flex flex-col gap-4"
      aria-labelledby={`${id}-title`}
    >
      <h2 id={`${id}-title`} className="font-display text-xl font-semibold uppercase">
        Autoexclusão
      </h2>
      <p className="text-fg-muted">
        Bloqueia apostas, créditos e a área de apostas pelo prazo escolhido.{" "}
        <strong className="font-medium text-fg">Não dá para desfazer antes do fim</strong>; pedir de
        novo só estende.
      </p>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-medium">Prazo</legend>
        <div className="flex flex-wrap gap-2">
          {OPTIONS.map((o) => (
            <label
              key={o.days}
              className="flex h-11 cursor-pointer items-center gap-2 rounded-md border border-line-strong px-4 has-checked:border-acid-ink has-checked:bg-surface-2 has-focus-visible:ring-2 has-focus-visible:ring-ring"
            >
              <input
                type="radio"
                name="days"
                value={o.days}
                defaultChecked={o.days === 7}
                className="accent-acid-ink"
              />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor={`${id}-confirm`} className="flex items-start gap-3">
        <input
          id={`${id}-confirm`}
          type="checkbox"
          name="confirm"
          className="mt-1 size-5 accent-acid-ink"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
        />
        <span>Entendo que a autoexclusão não pode ser cancelada antes do fim do prazo.</span>
      </label>
      {error ? (
        <p id={`${id}-err`} role="alert" className="text-sm font-medium text-down">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="destructive" className="self-start" disabled={pending}>
        {pending ? "Ativando…" : "Ativar autoexclusão"}
      </Button>
    </form>
  );
}
