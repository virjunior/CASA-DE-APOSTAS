"use client";

import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { formatCredits, formatTime } from "@/lib/format";
import { createPixAction, simulatePixAction, type PixChargeView } from "@/server/payments/actions";
import { QrCode } from "@/components/ui/qr-code";

type Message = { text: string; error: boolean } | null;

/** Depósito por Pix FICTÍCIO: gera a cobrança, mostra QR e copia-e-cola de mentira, e simula o pagamento. */
export function PixDeposit({ options }: { options: readonly number[] }) {
  const codeId = useId();
  const [amount, setAmount] = useState<number>(options[1] ?? options[0]!);
  const [charge, setCharge] = useState<PixChargeView | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  const generate = () =>
    start(async () => {
      setCopied(false);
      const r = await createPixAction({ amountCents: amount });
      if (r.ok) {
        setCharge(r.charge);
        setMessage(null);
      } else setMessage({ text: r.message, error: true });
    });

  const pay = (chargeId: string) =>
    start(async () => {
      const r = await simulatePixAction({ chargeId });
      setMessage({ text: r.message, error: !r.ok });
      if (r.ok) setCharge(null);
    });

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      aria-labelledby="pix-title"
      className="flex flex-col gap-4 rounded-md border border-line p-4 sm:p-5"
      data-testid="pix-deposit"
    >
      <div className="flex flex-col gap-1">
        <h2 id="pix-title" className="font-display text-xl font-semibold uppercase">
          Depositar por Pix
        </h2>
        <p className="text-sm text-fg-muted">
          <strong className="font-semibold text-fg">Demonstração:</strong> este Pix é de mentira.
          Nenhum banco reconhece o código e nada é cobrado. O pagamento é simulado por um botão.
        </p>
      </div>

      {charge ? (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <QrCode
            testId="pix-qr"
            value={charge.copyPaste}
            label={`QR code do Pix fictício de ${formatCredits(charge.amountCents)} créditos`}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <p className="tabular font-mono text-2xl font-semibold">
              {formatCredits(charge.amountCents)}{" "}
              <span className="text-base font-normal text-fg-muted">créditos</span>
            </p>
            <div className="flex flex-col gap-1">
              <label htmlFor={codeId} className="text-sm text-fg-muted">
                Pix copia e cola (fictício)
              </label>
              <div className="flex gap-2">
                <input
                  id={codeId}
                  readOnly
                  value={charge.copyPaste}
                  className="h-10 min-w-0 flex-1 rounded-sm border border-line-strong bg-surface px-3 font-mono text-xs"
                  onFocus={(e) => e.currentTarget.select()}
                  data-testid="pix-copy-paste"
                />
                <Button variant="outline" onClick={() => copy(charge.copyPaste)}>
                  {copied ? "Copiado" : "Copiar"}
                </Button>
              </div>
            </div>
            <p className="text-sm text-fg-muted">
              Vence às{" "}
              <time dateTime={charge.expiresAt}>{formatTime(new Date(charge.expiresAt))}</time>.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={pending} onClick={() => pay(charge.id)}>
                Simular pagamento (demo)
              </Button>
              <Button variant="outline" disabled={pending} onClick={() => setCharge(null)}>
                Outro valor
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div role="group" aria-label="Valor do Pix" className="flex flex-wrap gap-2">
            {options.map((c) => (
              <Button
                key={c}
                aria-pressed={amount === c}
                variant={amount === c ? "default" : "outline"}
                size="sm"
                onClick={() => setAmount(c)}
              >
                {formatCredits(c)}
              </Button>
            ))}
          </div>
          <div>
            <Button disabled={pending} onClick={generate}>
              Gerar Pix de {formatCredits(amount)}
            </Button>
          </div>
        </div>
      )}

      <p
        role="status"
        className={`text-sm empty:hidden ${message?.error ? "text-down" : ""}`}
        data-testid="pix-status"
      >
        {message?.text}
      </p>
    </section>
  );
}

/** Pagar uma cobrança em aberto pela lista (depois de recarregar a página, por exemplo). */
export function SimulatePayButton({ chargeId }: { chargeId: string }) {
  const [message, setMessage] = useState<Message>(null);
  const [pending, start] = useTransition();
  return (
    <span className="flex flex-col items-end gap-1">
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await simulatePixAction({ chargeId });
            setMessage({ text: r.message, error: !r.ok });
          })
        }
      >
        Simular pagamento
      </Button>
      <span role="status" className={`text-xs empty:hidden ${message?.error ? "text-down" : ""}`}>
        {message?.text}
      </span>
    </span>
  );
}
