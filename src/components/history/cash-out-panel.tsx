"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { cn } from "cn";
import { useLiveEvents } from "@/components/live/live-store";
import { formatCredits } from "@/lib/format";
import { cashOutAction } from "@/server/betting/actions";
import type { CashOutLegView } from "@/server/betting/cashout";
import {
  CASHOUT_FRACTIONS_BPS,
  cashOutValueCents,
  partialCashOut,
  type CashOutBet,
} from "@/server/domain/betting/cashout";
import { usePageAnnounce } from "./page-announcer";

type Props = {
  betId: string;
  bet: Omit<CashOutBet, "legs">;
  legs: CashOutLegView[];
};

const FRACTION_LABEL: Record<number, string> = {
  2500: "25%",
  5000: "50%",
  7500: "75%",
  10000: "Tudo",
};

/** Cash out da aposta: o valor acompanha as odds (pelo SSE nos jogos ao vivo) e o encerramento pode ser parcial. */
export function CashOutPanel({ betId, bet, legs }: Props) {
  const liveIds = [...new Set(legs.filter((l) => l.live).map((l) => l.eventId))];
  const read = useLiveEvents(liveIds);
  const current: CashOutBet = {
    ...bet,
    legs: legs.map((l) => {
      const m = l.live ? read(l.eventId)?.markets[l.marketId] : undefined;
      const currentOddMilli =
        l.result !== "PENDING"
          ? null
          : m
            ? m.open
              ? (m.odds[l.selectionId] ?? null)
              : null
            : l.currentOddMilli;
      return { oddMilli: l.oddMilli, result: l.result, currentOddMilli, marginBps: l.marginBps };
    }),
  };
  const value = cashOutValueCents(current);

  const [open, setOpen] = useState(false);
  const [fraction, setFraction] = useState<number>(10_000);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const announce = usePageAnnounce();
  // Abrir e fechar troca o que está na tela: o foco vai junto, senão cai no <body>.
  const openBtn = useRef<HTMLButtonElement>(null);
  const fieldset = useRef<HTMLFieldSetElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const focusTo = useRef<"open" | "choices" | "status" | null>(null);
  useEffect(() => {
    const want = focusTo.current;
    if (!want) return;
    focusTo.current = null;
    if (want === "open") openBtn.current?.focus();
    else if (want === "status") status.current?.focus();
    else fieldset.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
  });
  const amount = value === null ? null : (partialCashOut(current, fraction)?.amountCents ?? null);

  if (value === null) {
    return (
      <p className="border-t border-line px-4 py-3 text-sm text-fg-muted" data-testid="cashout-off">
        {bet.kind === "BUILDER"
          ? "Criar aposta não tem encerramento antecipado."
          : "Encerrar aposta indisponível agora (mercado suspenso ou fechado)."}
      </p>
    );
  }

  const confirm = () =>
    start(async () => {
      setMessage(null);
      const r = await cashOutAction({ betId, fractionBps: fraction, seenValueCents: value });
      if (r.ok) {
        const text = `Encerrado: ${formatCredits(r.amountCents)} créditos voltaram para o saldo.`;
        setOpen(false);
        // Encerrar tudo tira o cartão de "Em aberto": a mensagem vai para o topo da página, que continua lá.
        if (fraction === 10_000 && announce) return announce(text);
        focusTo.current = "status";
        setMessage(text);
      } else if (r.code === "VALUE_CHANGED") {
        setMessage(
          r.valueCents === null
            ? "O encerramento ficou indisponível. Tente de novo em instantes."
            : `O valor mudou para ${formatCredits(r.valueCents)} créditos. Confira e confirme de novo.`,
        );
      } else if (r.code === "AUTH") {
        setMessage("Sua sessão expirou. Entre de novo.");
      } else if (r.code === "RATE") {
        setMessage("Muitos pedidos seguidos. Espere um minuto e tente de novo.");
      } else {
        setMessage("Não deu para encerrar agora. Atualize a página e tente de novo.");
      }
    });

  return (
    <div className="flex flex-col gap-3 border-t border-line px-4 py-3" data-testid="cashout">
      {!open ? (
        <button
          ref={openBtn}
          type="button"
          onClick={() => {
            setMessage(null);
            focusTo.current = "choices";
            setOpen(true);
          }}
          className="flex h-11 items-center justify-between rounded-sm border border-line-strong px-3 text-sm font-medium hover:border-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span>Encerrar aposta</span>
          <span className="tabular font-mono font-semibold" data-testid="cashout-value">
            {formatCredits(value)}
          </span>
        </button>
      ) : (
        <fieldset ref={fieldset} className="flex flex-col gap-3">
          <legend className="mb-2 text-sm font-medium">Quanto encerrar?</legend>
          <div className="grid grid-cols-4 gap-2">
            {CASHOUT_FRACTIONS_BPS.map((f) => (
              <label
                key={f}
                className={cn(
                  "flex h-10 cursor-pointer items-center justify-center rounded-sm border text-sm font-medium has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background",
                  fraction === f
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-line-strong",
                )}
              >
                <input
                  type="radio"
                  name={`cashout-${betId}`}
                  value={f}
                  checked={fraction === f}
                  onChange={() => setFraction(f)}
                  className="sr-only"
                />
                {FRACTION_LABEL[f]}
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                focusTo.current = "open";
                setOpen(false);
              }}
              className="h-11 rounded-sm border border-line-strong px-4 text-sm font-medium hover:border-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              Voltar
            </button>
            <button
              type="button"
              onClick={confirm}
              disabled={pending || amount === null}
              className="h-11 flex-1 rounded-sm bg-primary px-4 text-sm font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none disabled:opacity-60"
            >
              {pending
                ? "Encerrando…"
                : amount === null
                  ? "Valor muito baixo"
                  : `Encerrar por ${formatCredits(amount)}`}
            </button>
          </div>
        </fieldset>
      )}
      <p
        ref={status}
        role="status"
        tabIndex={-1}
        className="text-sm empty:hidden focus:outline-none"
      >
        {message}
      </p>
    </div>
  );
}
