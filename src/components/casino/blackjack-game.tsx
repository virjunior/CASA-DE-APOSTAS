"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { RadioChips } from "@/components/ui/radio-chips";
import { formatCredits } from "@/lib/format";
import { play } from "@/lib/sound";
import {
  blackjackMoveAction,
  startBlackjackAction,
  type BlackjackActionResult,
} from "@/server/casino/actions";
import type { BjRound } from "@/server/casino/blackjack";
import type { FairState } from "@/server/casino/casino";
import {
  cardName,
  isRed,
  rankText,
  suitSymbol,
  type BjAction,
  type BjHandResult,
  type BjView,
  type Card,
} from "@/server/domain/casino/blackjack";
import { FairPanel } from "./fair-panel";
import { SessionClock } from "./session-clock";
import { SoundToggle } from "./sound-toggle";

const STAKES = ["100", "500", "1000", "5000", "10000"] as const;

const ACTION_LABEL: Record<BjAction, string> = {
  hit: "Pedir carta",
  stand: "Parar",
  double: "Dobrar",
  split: "Dividir",
};
const ACTION_ORDER: BjAction[] = ["hit", "stand", "double", "split"];

const RESULT_TEXT: Record<BjHandResult, string> = {
  blackjack: "Blackjack!",
  win: "Ganhou",
  push: "Empate",
  lose: "Perdeu",
  bust: "Estourou",
};

/** Mesa de blackjack: aposta, cartas do sorteio verificável e uma ação por vez, sempre conferida no servidor. */
export function BlackjackGame({
  fair: initialFair,
  open,
  sessionStartedAt,
}: {
  fair: FairState;
  open: BjRound | null;
  sessionStartedAt: string | null;
}) {
  const router = useRouter();
  const [stake, setStake] = useState<(typeof STAKES)[number]>("500");
  const [round, setRound] = useState(open);
  const [fair, setFair] = useState(initialFair);
  const [message, setMessage] = useState<{ text: string; limit?: boolean } | null>(null);
  const [started, setStarted] = useState(sessionStartedAt);
  const [pending, startTransition] = useTransition();

  const view = round?.view ?? null;
  const playing = !!view && !view.done;

  const handle = (r: BlackjackActionResult) => {
    if (!r.ok) {
      setMessage(
        r.code === "INSUFFICIENT_FUNDS"
          ? { text: "Saldo insuficiente para esta jogada." }
          : r.code === "LIMIT"
            ? { text: r.block.message, limit: true }
            : r.code === "RATE"
              ? { text: "Muitas jogadas seguidas. Espere um pouco." }
              : r.code === "AUTH"
                ? { text: "Entre na sua conta para jogar." }
                : r.code === "OPEN_ROUND"
                  ? { text: "Há uma mão em jogo. Recarregue a página para continuar." }
                  : r.code === "NOT_FOUND"
                    ? { text: "Essa mão não existe mais. Recarregue a página." }
                    : { text: "message" in r ? r.message : "Não deu para jogar agora." },
      );
      return;
    }
    setRound(r);
    setStarted((s) => s ?? new Date().toISOString());
    if (r.view.done) {
      const paid = r.view.payoutCents ?? 0;
      const staked = r.view.hands.reduce((t, h) => t + h.stakeCents, 0);
      play(
        paid > staked
          ? r.view.results?.includes("blackjack")
            ? "bigWin"
            : "win"
          : paid > 0
            ? "chip"
            : "lose",
      );
    } else play("card");
    if (r.view.done) {
      setFair((f) => ({ ...f, nonce: Math.max(f.nonce, r.nonce + 1) }));
      // Saldo do cabeçalho só depois da mão acabar: antes, ele entregaria o resultado.
      router.refresh();
    }
  };

  const deal = () => {
    if (pending || playing) return;
    setMessage(null);
    startTransition(async () => {
      handle(
        await startBlackjackAction({ requestId: crypto.randomUUID(), stakeCents: Number(stake) }),
      );
    });
  };

  const move = (action: BjAction) => {
    if (pending || !round || !playing) return;
    setMessage(null);
    startTransition(async () => {
      handle(await blackjackMoveAction({ roundId: round.roundId, action, step: round.view.steps }));
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <section
        aria-label="Mesa"
        className="flex flex-col gap-6 rounded-md border border-line bg-surface p-4 sm:p-6"
      >
        <Dealer view={view} />
        <div className="flex flex-wrap gap-6">
          {view ? (
            view.hands.map((h, i) => (
              <PlayerHand
                key={i}
                index={i}
                view={view}
                active={playing && view.split && view.active === i}
              />
            ))
          ) : (
            <div className="flex flex-col gap-2">
              <h2 className="text-sm font-medium text-fg-muted">Você</h2>
              <div className="flex gap-2">
                <CardSlot />
                <CardSlot />
              </div>
            </div>
          )}
        </div>
      </section>

      <div role="status" aria-live="polite" className="min-h-12" data-testid="bj-status">
        <StatusText view={view} pending={pending} />
      </div>

      {playing ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Sua jogada">
          {ACTION_ORDER.map((a) => (
            <Button
              key={a}
              variant={a === "hit" ? "default" : "outline"}
              disabled={pending || !view.actions.includes(a)}
              onClick={() => move(a)}
              data-testid={`bj-${a}`}
            >
              {ACTION_LABEL[a]}
              {(a === "double" || a === "split") && view.actions.includes(a) ? (
                <span className="tabular font-mono text-xs opacity-80">
                  +{formatCredits(view.hands[view.active]!.stakeCents)}
                </span>
              ) : null}
            </Button>
          ))}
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
          <Button onClick={deal} disabled={pending} data-testid="bj-deal">
            {pending ? "Embaralhando…" : view ? "Nova mão" : "Dar as cartas"}
          </Button>
          <SoundToggle />
        </div>
      )}

      <p role="alert" className="text-sm text-down empty:hidden" data-testid="bj-error">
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

      <SessionClock startedAt={started} />
      <FairPanel
        state={fair}
        onChange={setFair}
        formula="No blackjack, cada número vezes 52 dá uma carta, na ordem: você, banca, você, carta fechada da banca, e depois as que forem pedidas."
      />
      <Rules />
    </div>
  );
}

function StatusText({ view, pending }: { view: BjView | null; pending: boolean }) {
  if (!view) return <p className="text-fg-muted">Escolha a aposta e peça as cartas.</p>;
  if (!view.done) {
    const h = view.hands[view.active]!;
    return (
      <p className={cn(pending && "text-fg-muted")}>
        {view.split ? `Mão ${view.active + 1}: ` : "Você tem "}
        <span className="tabular font-mono font-semibold">{totalText(h.total, h.soft)}</span>. A
        banca mostra <span className="tabular font-mono font-semibold">{view.dealerTotal}</span>.
      </p>
    );
  }
  const stake = view.hands.reduce((a, h) => a + h.stakeCents, 0);
  const paid = view.payoutCents ?? 0;
  const net = paid - stake;
  return (
    <>
      <p className="font-display text-2xl font-semibold" data-testid="bj-outcome">
        {view.results!.map((r) => RESULT_TEXT[r]).join(" · ")}
      </p>
      <p className={cn("text-sm", net > 0 && "font-medium text-up")}>
        {net > 0
          ? `Você recebeu ${formatCredits(paid)} créditos (apostou ${formatCredits(stake)}).`
          : net === 0
            ? `Aposta de ${formatCredits(stake)} créditos devolvida.`
            : paid > 0
              ? `Voltaram ${formatCredits(paid)} dos ${formatCredits(stake)} créditos apostados.`
              : `Não foi desta vez: ${formatCredits(stake)} créditos apostados.`}{" "}
        {view.dealerTotal > 21 ? (
          <span className="text-fg-muted">A banca estourou com {view.dealerTotal}.</span>
        ) : null}
      </p>
    </>
  );
}

const totalText = (total: number, soft: boolean) =>
  soft && total < 21 ? `${total - 10} ou ${total}` : String(total);

function Dealer({ view }: { view: BjView | null }) {
  const cards = view?.dealer ?? [null, null];
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-sm font-medium text-fg-muted">
        Banca
        {view ? (
          <>
            {" "}
            <span className="tabular font-mono text-fg" data-testid="bj-dealer-total">
              {view.dealerTotal}
            </span>
          </>
        ) : null}
      </h2>
      <ul className="flex flex-wrap gap-2" aria-label="Cartas da banca">
        {cards.map((c, i) =>
          view ? (
            <li key={i}>{c === null ? <CardBack /> : <CardFace card={c} />}</li>
          ) : (
            <li key={i}>
              <CardSlot />
            </li>
          ),
        )}
      </ul>
    </div>
  );
}

function PlayerHand({ index, view, active }: { index: number; view: BjView; active: boolean }) {
  const h = view.hands[index]!;
  const result = view.results?.[index];
  const title = view.split ? `Mão ${index + 1}` : "Você";
  return (
    <div
      className={cn("-m-2 flex flex-col gap-2 rounded-md p-2", active && "ring-2 ring-acid-ink")}
      aria-current={active || undefined}
      data-testid={`bj-hand-${index}`}
    >
      <h2 className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium text-fg-muted">
        {title} <span className="tabular font-mono text-fg">{totalText(h.total, h.soft)}</span>
        <span className="text-xs">
          aposta <span className="tabular font-mono">{formatCredits(h.stakeCents)}</span>
          {h.doubled ? " (dobrada)" : ""}
        </span>
        {result ? (
          <span
            className={cn(
              "text-xs font-semibold",
              (result === "win" || result === "blackjack") && "text-up",
              (result === "lose" || result === "bust") && "text-down",
            )}
          >
            {RESULT_TEXT[result]}
          </span>
        ) : null}
      </h2>
      <ul className="flex flex-wrap gap-2" aria-label={`Cartas: ${title.toLowerCase()}`}>
        {h.cards.map((c, i) => (
          <li key={i}>
            <CardFace card={c} />
          </li>
        ))}
      </ul>
    </div>
  );
}

const CARD = "flex h-24 w-16 shrink-0 rounded-md border sm:h-28 sm:w-20";

/** Face branca nos dois temas, como carta de verdade; naipe vermelho em tom que passa 4,5:1 no branco. */
function CardFace({ card }: { card: Card }) {
  const red = isRed(card);
  return (
    <span
      role="img"
      aria-label={cardName(card)}
      className={cn(
        CARD,
        "flex-col justify-between border-neutral-500 bg-white p-1.5 font-semibold shadow-sm",
        red ? "text-red-700" : "text-neutral-900",
      )}
    >
      <span aria-hidden className="flex flex-col items-start leading-none">
        <span className="tabular font-mono text-base">{rankText(card)}</span>
        <span className="text-sm">{suitSymbol(card)}</span>
      </span>
      <span aria-hidden className="self-center text-3xl leading-none">
        {suitSymbol(card)}
      </span>
      <span aria-hidden className="h-4" />
    </span>
  );
}

function CardBack() {
  return (
    <span
      role="img"
      aria-label="Carta virada da banca"
      className={cn(CARD, "items-center justify-center border-line-strong bg-surface-2 p-1.5")}
    >
      <span aria-hidden className="size-full rounded-sm border-2 border-acid-ink/60" />
    </span>
  );
}

function CardSlot() {
  return <span aria-hidden className={cn(CARD, "border-dashed border-line")} />;
}

function Rules() {
  return (
    <details className="rounded-md border border-line p-4 text-sm">
      <summary className="cursor-pointer font-medium">Regras e chances</summary>
      <div className="mt-3 flex flex-col gap-2 text-fg-muted">
        <ul className="list-disc pl-5">
          <li>Faça mais pontos que a banca sem passar de 21. Figuras valem 10; o ás, 1 ou 11.</li>
          <li>Blackjack (ás e uma carta de 10 nas duas primeiras) paga 3 para 2.</li>
          <li>
            A banca confere se tem blackjack antes de você jogar, e compra até chegar a 17 (para em
            todo 17).
          </li>
          <li>Dobrar: com as duas primeiras cartas, dobra a aposta e recebe só mais uma carta.</li>
          <li>
            Dividir: com um par de mesmo valor, uma vez por mão. Ases divididos recebem uma carta
            cada, e 21 depois de dividir não é blackjack.
          </li>
          <li>Sem seguro e sem desistência. Empate devolve a aposta.</li>
        </ul>
        <p>
          Cada carta sai do sorteio verificável, como de um baralho sem fim: uma carta não muda a
          chance da próxima. Jogando a estratégia básica, o retorno ao jogador fica perto de 99,5%
          do que é apostado; jogando de outro jeito, fica abaixo.
        </p>
      </div>
    </details>
  );
}
