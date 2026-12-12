"use client";

import { Bomb, Gem } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { RadioChips } from "@/components/ui/radio-chips";
import { formatCredits } from "@/lib/format";
import { play } from "@/lib/sound";
import { minesMoveAction, startMinesAction, type MinesActionResult } from "@/server/casino/actions";
import type { FairState } from "@/server/casino/casino";
import type { MinesMove, MinesRound } from "@/server/casino/mines";
import { formatX100 } from "@/server/domain/casino/crash";
import { MINES_CELLS, minesPayoutCents, type MinesView } from "@/server/domain/casino/mines";
import { FairPanel } from "./fair-panel";
import { SessionClock } from "./session-clock";
import { SoundToggle } from "./sound-toggle";

const STAKES = ["100", "500", "1000", "5000", "10000"] as const;
const COUNTS = ["1", "3", "5", "10", "20", "24"] as const;
const SIDE = 5;

function errorText(r: Exclude<MinesActionResult, { ok: true }>) {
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
      return "Há uma rodada em jogo. Recarregue a página para continuar.";
    case "NOT_FOUND":
      return "Essa rodada não existe mais. Recarregue a página.";
    default:
      return r.message;
  }
}

/** Mines: grade 5×5, minas sorteadas no servidor; cada casa aberta é conferida lá antes de aparecer. */
export function MinesGame({
  fair: initialFair,
  open,
  sessionStartedAt,
}: {
  fair: FairState;
  open: MinesRound | null;
  sessionStartedAt: string | null;
}) {
  const router = useRouter();
  const [stake, setStake] = useState<(typeof STAKES)[number]>("500");
  const [count, setCount] = useState<(typeof COUNTS)[number]>("3");
  const [round, setRound] = useState(open);
  const [fair, setFair] = useState(initialFair);
  const [message, setMessage] = useState<{ text: string; limit?: boolean } | null>(null);
  const [started, setStarted] = useState(sessionStartedAt);
  const [pending, startTransition] = useTransition();
  // O fim da rodada segura a transição até o saldo atualizar: o rótulo "escondendo" é só da abertura.
  const [starting, setStarting] = useState(false);

  const view = round?.view ?? null;
  const playing = view?.status === "playing";

  const handle = (r: MinesActionResult) => {
    if (!r.ok) {
      setMessage({ text: errorText(r), limit: r.code === "LIMIT" });
      return;
    }
    setRound(r);
    setStarted((s) => s ?? new Date().toISOString());
    play(
      r.view.status === "playing"
        ? r.view.revealed.length
          ? "gem"
          : "chip"
        : r.view.status === "cashed"
          ? "win"
          : "boom",
      r.view.status === "playing" ? 1 + r.view.revealed.length * 0.04 : 1,
    );
    if (r.view.status !== "playing") {
      setFair((f) => ({ ...f, nonce: Math.max(f.nonce, r.nonce + 1) }));
      router.refresh();
    }
  };

  const start = () => {
    if (pending || playing) return;
    setMessage(null);
    setStarting(true);
    startTransition(async () => {
      handle(
        await startMinesAction({
          requestId: crypto.randomUUID(),
          stakeCents: Number(stake),
          mineCount: Number(count),
        }),
      );
    });
  };

  const move = (m: MinesMove) => {
    if (pending || !round || !playing) return;
    setMessage(null);
    setStarting(false);
    startTransition(async () => {
      handle(await minesMoveAction({ roundId: round.roundId, move: m, step: round.view.steps }));
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        <Grid view={view} pending={pending} onReveal={(cell) => move({ kind: "reveal", cell })} />
        <div className="flex flex-1 flex-col gap-4">
          <div role="status" aria-live="polite" className="min-h-12" data-testid="mines-status">
            <StatusText view={view} />
          </div>
          {playing ? (
            <Button
              size="lg"
              className="self-start"
              disabled={pending || view.revealed.length === 0}
              onClick={() => move({ kind: "cashout" })}
              data-testid="mines-cashout"
            >
              {view.revealed.length
                ? `Sair com ${formatCredits(minesPayoutCents(view.stakeCents, view.mineCount, view.revealed.length, view.edgeBps))}`
                : "Abra uma casa para poder sair"}
            </Button>
          ) : (
            <div className="flex flex-col gap-3">
              <RadioChips
                label="Aposta"
                options={STAKES.map((v) => ({ value: v, label: formatCredits(Number(v)) }))}
                value={stake}
                onChange={setStake}
                className="flex-wrap"
              />
              <RadioChips
                label="Minas"
                options={COUNTS.map((v) => ({ value: v, label: v }))}
                value={count}
                onChange={setCount}
                className="flex-wrap"
              />
              <Button
                className="self-start"
                onClick={start}
                disabled={pending}
                data-testid="mines-start"
              >
                {pending && starting ? "Escondendo as minas…" : "Começar"}
              </Button>
              <SoundToggle />
            </div>
          )}
          <p role="alert" className="text-sm text-down empty:hidden" data-testid="mines-error">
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
        </div>
      </div>

      <SessionClock startedAt={started} />
      <FairPanel
        state={fair}
        onChange={setFair}
        formula="No mines, para a i-ésima mina um número vezes (25 − i) escolhe uma das casas que sobraram, contadas da esquerda para a direita e de cima para baixo."
      />
      <Rules />
    </div>
  );
}

function cellLabel(cell: number) {
  return `linha ${Math.floor(cell / SIDE) + 1}, coluna ${(cell % SIDE) + 1}`;
}

function Grid({
  view,
  pending,
  onReveal,
}: {
  view: MinesView | null;
  pending: boolean;
  onReveal: (cell: number) => void;
}) {
  const playing = view?.status === "playing";
  return (
    <div
      role="group"
      aria-label="Grade de casas"
      className="grid w-full max-w-sm shrink-0 grid-cols-5 gap-2 self-center md:self-start"
      data-testid="mines-grid"
    >
      {Array.from({ length: MINES_CELLS }, (_, cell) => {
        const safe = view?.revealed.includes(cell) ?? false;
        const mine = view?.mines?.includes(cell) ?? false;
        const hit = view?.hit === cell;
        const done = view && !playing;
        const state = safe ? "sem mina" : mine ? (hit ? "mina, explodiu" : "mina") : "fechada";
        return (
          <button
            key={cell}
            type="button"
            // Casa aberta e espera do servidor só com aria-disabled: `disabled` tiraria o foco de quem joga pelo
            // teclado a cada jogada.
            disabled={!playing}
            aria-disabled={safe || pending || undefined}
            onClick={() => {
              if (!safe && !pending) onReveal(cell);
            }}
            aria-label={`Casa ${cellLabel(cell)}: ${state}`}
            data-testid={`mines-cell-${cell}`}
            data-state={safe ? "safe" : mine ? "mine" : "closed"}
            className={cn(
              "flex aspect-square w-full items-center justify-center rounded-md border transition-colors",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
              !safe && !mine && "border-line-strong bg-surface-2",
              playing && !safe && "hover:border-acid-ink",
              safe && "border-up/70 bg-up/10 text-up",
              mine && !hit && "border-line bg-surface text-fg-muted",
              hit && "border-down bg-down/15 text-down",
              done && !safe && !mine && "opacity-60",
            )}
          >
            {safe ? (
              <Gem aria-hidden className="size-1/2" />
            ) : mine ? (
              <Bomb aria-hidden className="size-1/2" />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function StatusText({ view }: { view: MinesView | null }) {
  if (!view)
    return (
      <p className="text-fg-muted">
        Escolha a aposta e quantas minas esconder; mais minas, prêmio maior.
      </p>
    );
  if (view.status === "playing")
    return (
      <p>
        {view.revealed.length ? (
          <>
            Agora em{" "}
            <span className="tabular font-mono font-semibold">{formatX100(view.x100)}</span>.{" "}
          </>
        ) : null}
        {view.nextX100 ? (
          <>
            A próxima casa leva a{" "}
            <span className="tabular font-mono font-semibold">{formatX100(view.nextX100)}</span>.
          </>
        ) : null}{" "}
        <span className="text-fg-muted">
          {view.mineCount} {view.mineCount === 1 ? "mina" : "minas"} na grade.
        </span>
      </p>
    );
  if (view.status === "cashed")
    return (
      <p className="font-medium text-up" data-testid="mines-outcome">
        Você saiu em {formatX100(view.x100)} e recebeu {formatCredits(view.payoutCents)} créditos
        (apostou {formatCredits(view.stakeCents)}).
      </p>
    );
  return (
    <p data-testid="mines-outcome">
      Mina na casa {cellLabel(view.hit!)}. Não foi desta vez: {formatCredits(view.stakeCents)}{" "}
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
            A grade tem {MINES_CELLS} casas. Você escolhe de 1 a 24 minas, que o servidor esconde
            antes da primeira jogada.
          </li>
          <li>Cada casa aberta sem mina aumenta o prêmio. Uma mina acaba a rodada sem prêmio.</li>
          <li>Depois da primeira casa, dá para sair a qualquer momento com o prêmio da vez.</li>
          <li>O prêmio máximo é 1.000.000 de créditos; ao chegar nele, a rodada sai sozinha.</li>
        </ul>
        <p>
          O prêmio é o inverso da chance de ter chegado até ali, menos 1%: com 3 minas, a primeira
          casa tem 22 em 25 de chance e paga 0,99 × 25 ÷ 22 = 1,12×. Por isso, jogando de qualquer
          jeito, o retorno médio é 99% do apostado.
        </p>
      </div>
    </details>
  );
}
