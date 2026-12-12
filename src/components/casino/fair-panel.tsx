"use client";

import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { rotateSeedAction } from "@/server/casino/actions";
import type { FairState } from "@/server/casino/casino";

const SEED_RE = /^[\x21-\x39\x3b-\x7e]{1,64}$/;

function Mono({ children }: { children: React.ReactNode }) {
  return <code className="font-mono text-xs break-all text-fg">{children}</code>;
}

/** Sorteio verificável: mostra o hash da semente em uso, deixa trocar o par e revela a semente antiga. */
export function FairPanel({
  state,
  onChange,
  formula,
}: {
  state: FairState;
  onChange: (s: FairState) => void;
  /** Como o número vira resultado neste jogo; sem ele, o texto da roleta. */
  formula?: React.ReactNode;
}) {
  const [seed, setSeed] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const id = useId();

  const rotate = () => {
    const clientSeed = seed.trim() || crypto.randomUUID().replaceAll("-", "").slice(0, 16);
    if (!SEED_RE.test(clientSeed)) {
      setError("Use de 1 a 64 letras, números ou símbolos, sem espaço e sem dois-pontos.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const r = await rotateSeedAction({ clientSeed });
      if (r.ok) {
        onChange(r.state);
        setSeed("");
      } else
        setError(
          r.code === "RATE"
            ? "Muitas trocas seguidas. Espere um minuto."
            : r.code === "OPEN_ROUND"
              ? "Termine a rodada em jogo antes de trocar: a semente revelada mostraria as próximas cartas."
              : "Não deu para trocar agora.",
        );
    });
  };

  return (
    <details className="rounded-md border border-line p-4 text-sm" data-testid="fair-panel">
      <summary className="cursor-pointer font-medium">Sorteio verificável</summary>
      <div className="mt-3 flex flex-col gap-3">
        <p className="text-fg-muted">
          Cada rodada sai de HMAC-SHA256 com a semente do servidor como chave e a mensagem
          <Mono> semente-do-jogador:nonce:bloco</Mono>; cada 4 bytes, divididos por 2³², dão um
          número entre 0 e 1.{" "}
          {formula ?? "Na roleta, o primeiro número vezes 37 dá a casa (arredondando para baixo)."}{" "}
          A semente do servidor fica secreta até você trocar o par; antes disso, você vê só o hash
          dela.
        </p>
        <dl className="flex flex-wrap gap-x-6 gap-y-2">
          <div className="basis-full">
            <dt className="text-fg-muted">Hash da semente do servidor (em uso)</dt>
            <dd data-testid="server-hash">
              <Mono>{state.serverSeedHash}</Mono>
            </dd>
          </div>
          <div>
            <dt className="text-fg-muted">Sua semente</dt>
            <dd>
              <Mono>{state.clientSeed}</Mono>
            </dd>
          </div>
          <div>
            <dt className="text-fg-muted">Próximo nonce</dt>
            <dd>
              <Mono>{state.nonce}</Mono>
            </dd>
          </div>
        </dl>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-seed`}>Nova semente sua (opcional)</Label>
          <div className="flex flex-wrap gap-2">
            <Input
              id={`${id}-seed`}
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
              maxLength={64}
              placeholder="em branco: sorteia uma"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-err` : undefined}
              className="max-w-72 flex-1"
            />
            <Button variant="outline" onClick={rotate} disabled={pending}>
              Trocar sementes
            </Button>
          </div>
          <p id={`${id}-err`} role="status" className="text-down">
            {error}
          </p>
        </div>
        {state.previous ? (
          <section aria-label="Semente anterior, revelada" data-testid="previous-seed">
            <p className="font-medium">Par anterior, para conferir</p>
            <dl className="flex flex-wrap gap-x-6 gap-y-2">
              <div className="basis-full">
                <dt className="text-fg-muted">Semente do servidor (revelada)</dt>
                <dd>
                  <Mono>{state.previous.serverSeed}</Mono>
                </dd>
              </div>
              <div className="basis-full">
                <dt className="text-fg-muted">Hash que você viu antes</dt>
                <dd>
                  <Mono>{state.previous.serverSeedHash}</Mono>
                </dd>
              </div>
              <div>
                <dt className="text-fg-muted">Sua semente</dt>
                <dd>
                  <Mono>{state.previous.clientSeed}</Mono>
                </dd>
              </div>
              <div>
                <dt className="text-fg-muted">Rodadas</dt>
                <dd>
                  <Mono>{state.previous.nonce}</Mono>
                  {state.previous.nonce ? ` (nonce 0 a ${state.previous.nonce - 1})` : null}
                </dd>
              </div>
            </dl>
          </section>
        ) : null}
      </div>
    </details>
  );
}
