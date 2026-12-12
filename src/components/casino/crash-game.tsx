"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioChips } from "@/components/ui/radio-chips";
import { formatCredits } from "@/lib/format";
import { play } from "@/lib/sound";
import {
  cashOutCrashAction,
  startCrashAction,
  type CrashActionResult,
} from "@/server/casino/actions";
import type { FairState } from "@/server/casino/casino";
import type { CrashRound, CrashResult } from "@/server/casino/crash";
import {
  CRASH_MAX_X100,
  CRASH_MIN_TARGET_X100,
  crashPayoutCents,
  formatX100,
  msToReach,
  multiplierAtMs,
  type CrashView,
} from "@/server/domain/casino/crash";
import { CrashChart, type CrashChartHandle } from "./crash-chart";
import { FairPanel } from "./fair-panel";
import { SessionClock } from "./session-clock";
import { SoundToggle } from "./sound-toggle";

const STAKES = ["100", "500", "1000", "5000", "10000"] as const;

/** "2,5" ou "2.50" → 250 centésimos; vazio → null (só manual); inválido → NaN. */
function parseTarget(text: string): number | null {
  const t = text.trim().replace(",", ".").replace(/[x×]$/i, "");
  if (!t) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return Number.NaN;
  return Math.round(Number(t) * 100);
}

function errorText(r: Exclude<CrashActionResult, { ok: true }>) {
  switch (r.code) {
    case "INSUFFICIENT_FUNDS":
      return "Saldo insuficiente para esta aposta.";
    case "LIMIT":
      return r.block.message;
    case "RATE":
      return "Muitas jogadas seguidas. Espere um pouco.";
    case "AUTH":
      return "Entre na sua conta para jogar.";
    case "OPEN_ROUND":
      return "Há uma rodada em voo. Recarregue a página para continuar.";
    case "NOT_FOUND":
      return "Essa rodada não existe mais. Recarregue a página.";
    default:
      return r.message;
  }
}

/**
 * Crash individual (D37): a curva sobe no relógio do navegador, acertado pelo do servidor a cada resposta. Quem
 * decide o saque e a queda é o servidor; a tela espera o fim pela rota `/api/casino/crash` e saca por server action.
 */
export function CrashGame({
  fair: initialFair,
  open,
  sessionStartedAt,
}: {
  fair: FairState;
  open: CrashRound | null;
  sessionStartedAt: string | null;
}) {
  const router = useRouter();
  const id = useId();
  const [stake, setStake] = useState<(typeof STAKES)[number]>("500");
  const [target, setTarget] = useState("");
  const [round, setRound] = useState(open);
  const [fair, setFair] = useState(initialFair);
  const [message, setMessage] = useState<{ text: string; limit?: boolean } | null>(null);
  const [started, setStarted] = useState(sessionStartedAt);
  const [history, setHistory] = useState<number[]>([]);
  const [pending, startTransition] = useTransition();
  // O saque segura a transição até o saldo atualizar: o rótulo "decolando" é só da aposta.
  const [betting, setBetting] = useState(false);
  const chart = useRef<CrashChartHandle>(null);
  const ticker = useRef<HTMLParagraphElement>(null);
  const cashLabel = useRef<HTMLSpanElement>(null);

  const view = round?.view ?? null;
  const flying = view?.status === "flying";
  const targetX100 = parseTarget(target);
  const targetError =
    targetX100 !== null &&
    (Number.isNaN(targetX100) || targetX100 < CRASH_MIN_TARGET_X100 || targetX100 > CRASH_MAX_X100);

  const finish = (r: CrashRound) => {
    setRound(r);
    play(r.view.status === "cashed" ? "win" : "boom");
    setHistory((h) => [r.view.crashX100!, ...h].slice(0, 12));
    setFair((f) => ({ ...f, nonce: Math.max(f.nonce, r.nonce + 1) }));
    // Saldo do cabeçalho só depois do fim: antes, ele entregaria o resultado.
    router.refresh();
  };

  const handle = (r: CrashActionResult | CrashResult) => {
    if (!r.ok) {
      setMessage({ text: errorText(r), limit: r.code === "LIMIT" });
      return;
    }
    setStarted((s) => s ?? new Date().toISOString());
    if (r.view.status === "flying") {
      play("chip");
      setRound(r);
    } else finish(r);
  };

  // Voo: anima a curva e espera o fim no servidor.
  const flyingId = flying ? round!.roundId : null;
  const elapsedAtResponse = view?.elapsedMs ?? 0;
  useEffect(() => {
    if (!flyingId) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let origin = performance.now() - elapsedAtResponse;
    let raf = 0;
    let last = 0;
    const frame = (t: number) => {
      // Com movimento reduzido, 5 quadros por segundo: o número continua legível, sem a curva deslizando.
      if (!reduced || t - last > 200) {
        last = t;
        const ms = t - origin;
        const x = multiplierAtMs(ms);
        chart.current?.draw(ms, x, "flying");
        if (ticker.current) ticker.current.textContent = formatX100(x);
        if (cashLabel.current)
          cashLabel.current.textContent = formatCredits(
            crashPayoutCents(round!.view.stakeCents, x),
          );
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    const ctrl = new AbortController();
    const wait = async () => {
      while (!ctrl.signal.aborted) {
        try {
          const res = await fetch(`/api/casino/crash?round=${encodeURIComponent(flyingId)}`, {
            signal: ctrl.signal,
            cache: "no-store",
          });
          if (!res.ok) throw new Error(String(res.status));
          const r = (await res.json()) as CrashResult;
          if (ctrl.signal.aborted) return;
          if (!r.ok) return handle(r);
          if (r.view.status !== "flying") return finish(r);
          origin = performance.now() - r.view.elapsedMs; // acerta o relógio pelo do servidor
        } catch {
          if (ctrl.signal.aborted) return;
          await new Promise((ok) => setTimeout(ok, 1500));
        }
      }
    };
    void wait();
    return () => {
      ctrl.abort();
      cancelAnimationFrame(raf);
    };
    // `round` muda só junto com `flyingId`; `handle`/`finish` não dependem de estado lido aqui.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyingId]);

  // Fim (ou rodada antiga): desenha a curva parada até a queda (no saque, o resto da curva fica apagado).
  useEffect(() => {
    if (!view || view.status === "flying") return;
    const crashX100 = view.crashX100 ?? 100;
    chart.current?.draw(msToReach(crashX100), crashX100, view.status, view.cashX100);
  }, [view]);

  const bet = () => {
    if (pending || flying || targetError) return;
    setMessage(null);
    setBetting(true);
    startTransition(async () => {
      handle(
        await startCrashAction({
          requestId: crypto.randomUUID(),
          stakeCents: Number(stake),
          autoX100: targetX100,
        }),
      );
    });
  };

  const cashOut = () => {
    if (!round || !flying) return;
    setBetting(false);
    startTransition(async () => {
      handle(await cashOutCrashAction({ roundId: round.roundId }));
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <section
        aria-label="Gráfico do multiplicador"
        className="relative overflow-hidden rounded-md border border-line bg-surface"
      >
        <CrashChart ref={chart} />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1">
          <p
            ref={ticker}
            className={cn(
              "tabular font-mono text-5xl font-semibold sm:text-6xl",
              view?.status === "crashed" && "text-down",
              view?.status === "cashed" && "text-up",
            )}
            data-testid="crash-multiplier"
            aria-hidden={flying || undefined}
          >
            {view && !flying
              ? formatX100(view.status === "cashed" ? view.cashX100! : view.crashX100!)
              : formatX100(100)}
          </p>
          {view && !flying ? (
            <p className="text-sm font-medium text-fg-muted">
              {view.status === "crashed"
                ? "Caiu"
                : `Sacou · caiu em ${formatX100(view.crashX100!)}`}
            </p>
          ) : null}
        </div>
      </section>

      <div role="status" aria-live="polite" className="min-h-12" data-testid="crash-status">
        <StatusText view={view} />
      </div>

      {flying ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" onClick={cashOut} disabled={pending} data-testid="crash-cashout">
            Sacar{" "}
            <span ref={cashLabel} className="tabular font-mono">
              {formatCredits(view.stakeCents)}
            </span>
          </Button>
          {view.autoX100 ? (
            <p className="text-sm text-fg-muted">
              Saque automático em{" "}
              <span className="tabular font-mono text-fg">{formatX100(view.autoX100)}</span>
            </p>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <RadioChips
            label="Aposta"
            options={STAKES.map((v) => ({ value: v, label: formatCredits(Number(v)) }))}
            value={stake}
            onChange={setStake}
            className="flex-wrap"
          />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-auto`}>Saque automático (opcional)</Label>
            <Input
              id={`${id}-auto`}
              inputMode="decimal"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="ex.: 2,00"
              className="w-32 tabular font-mono"
              aria-invalid={targetError || undefined}
              aria-describedby={`${id}-auto-hint`}
              data-testid="crash-auto"
            />
          </div>
          <Button onClick={bet} disabled={pending || targetError} data-testid="crash-bet">
            {pending && betting ? "Decolando…" : "Apostar"}
          </Button>
          <SoundToggle />
          <p
            id={`${id}-auto-hint`}
            className={cn("basis-full text-xs", targetError ? "text-down" : "text-fg-muted")}
          >
            {targetError
              ? "Use um multiplicador de 1,01 a 1.000, com até duas casas."
              : "Em branco: você saca na mão. Com alvo, o servidor saca sozinho quando chegar nele."}
          </p>
        </div>
      )}

      <p role="alert" className="text-sm text-down empty:hidden" data-testid="crash-error">
        {message?.text}
        {message?.limit ? (
          <>
            {" "}
            <Link href="/jogo-responsavel" className="font-medium text-fg underline">
              Ver meus limites
            </Link>
          </>
        ) : null}
      </p>

      {history.length ? (
        <section aria-labelledby={`${id}-hist`} className="flex flex-col gap-2">
          <h2 id={`${id}-hist`} className="text-sm font-medium text-fg-muted">
            Suas últimas quedas
          </h2>
          <ul className="flex flex-wrap gap-2">
            {history.map((x, i) => (
              <li
                key={`${i}-${x}`}
                className={cn(
                  "rounded-sm border px-2 py-0.5 tabular font-mono text-sm",
                  x >= 200 ? "border-up/60 text-up" : "border-line text-fg-muted",
                )}
              >
                {formatX100(x)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <SessionClock startedAt={started} />
      <FairPanel
        state={fair}
        onChange={setFair}
        formula="No crash, o primeiro número r dá a queda: 0,99 ÷ (1 − r), em centésimos arredondados para baixo, de 1,00× a 1.000×."
      />
      <Rules />
    </div>
  );
}

function StatusText({ view }: { view: CrashView | null }) {
  if (!view) return <p className="text-fg-muted">Escolha a aposta e decole.</p>;
  if (view.status === "flying") return <p>Subindo. Saque antes de cair.</p>;
  if (view.status === "cashed")
    return (
      <p className="font-medium text-up" data-testid="crash-outcome">
        Você sacou em {formatX100(view.cashX100!)} e recebeu {formatCredits(view.payoutCents)}{" "}
        créditos (apostou {formatCredits(view.stakeCents)}).
      </p>
    );
  return (
    <p data-testid="crash-outcome">
      Caiu em {formatX100(view.crashX100!)}. Não foi desta vez: {formatCredits(view.stakeCents)}{" "}
      créditos apostados.
    </p>
  );
}

function Rules() {
  return (
    <details className="rounded-md border border-line p-4 text-sm">
      <summary className="cursor-pointer font-medium">Regras e chances</summary>
      <div className="mt-3 flex flex-col gap-2 text-fg-muted">
        <ul className="list-disc pl-5">
          <li>
            O multiplicador começa em 1,00× e sobe com o tempo (2× em uns 12 segundos, 10× em uns
            38). Em algum ponto ele cai.
          </li>
          <li>
            Sacando antes da queda, você recebe a aposta vezes o multiplicador daquele instante. Se
            cair antes, perde a aposta.
          </li>
          <li>
            Vale o relógio do servidor: o saque conta no momento em que o pedido chega lá. O saque
            automático vale sempre que o alvo for menor ou igual ao ponto de queda.
          </li>
          <li>Cerca de 2 em cada 100 rodadas caem em 1,00×, sem chance de sacar.</li>
        </ul>
        <p>
          A chance de a rodada passar de um multiplicador m é 0,99 ÷ m (de 2× é 49,5%; de 10×,
          9,9%). Por isso, em qualquer alvo, o retorno médio é 99% do apostado.
        </p>
      </div>
    </details>
  );
}
