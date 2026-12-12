"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { RadioChips } from "@/components/ui/radio-chips";
import { formatCredits } from "@/lib/format";
import { play } from "@/lib/sound";
import { spinRouletteAction } from "@/server/casino/actions";
import type { FairState } from "@/server/casino/casino";
import {
  betKey,
  multiplier,
  pocketColor,
  rouletteBetLabel,
  type PocketColor,
  type RouletteBet,
  type RouletteChip,
} from "@/server/domain/casino/roulette";
import { FairPanel } from "./fair-panel";
import { RouletteWheel, wheelAngle } from "./roulette-wheel";
import { SessionClock } from "./session-clock";
import { SoundToggle } from "./sound-toggle";

const CHIP_VALUES = ["100", "500", "1000", "5000", "10000"] as const;
const SPIN_MS = 3000;
const COLOR_NAME: Record<PocketColor, string> = { red: "vermelho", black: "preto", green: "verde" };

type Result = { pocket: number; stakeCents: number; payoutCents: number; nonce: number };

/** Mesa da roleta: fichas na mesa, giro no servidor, roda que para no número sorteado. */
export function RouletteGame({
  fair: initialFair,
  recent: initialRecent,
  sessionStartedAt,
}: {
  fair: FairState;
  recent: number[];
  sessionStartedAt: string | null;
}) {
  const router = useRouter();
  const [chipValue, setChipValue] = useState<(typeof CHIP_VALUES)[number]>("500");
  const [chips, setChips] = useState<RouletteChip[]>([]);
  const [undo, setUndo] = useState<RouletteChip[][]>([]);
  const [fair, setFair] = useState(initialFair);
  const [recent, setRecent] = useState(initialRecent);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [message, setMessage] = useState<{ text: string; limit?: boolean } | null>(null);
  const [started, setStarted] = useState(sessionStartedAt);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const total = chips.reduce((a, c) => a + c.stakeCents, 0);
  const stakeOn = (bet: RouletteBet) =>
    chips.find((c) => betKey(c.bet) === betKey(bet))?.stakeCents ?? 0;
  const busy = pending || spinning;

  const place = (bet: RouletteBet) => {
    if (busy) return;
    const value = Number(chipValue);
    setUndo((u) => [...u, chips]);
    setChips((cur) => {
      const k = betKey(bet);
      const found = cur.find((c) => betKey(c.bet) === k);
      return found
        ? cur.map((c) => (c === found ? { ...c, stakeCents: c.stakeCents + value } : c))
        : [...cur, { bet, stakeCents: value }];
    });
    setMessage(null);
    play("chip");
  };

  const spin = () => {
    if (!chips.length || busy) return;
    setMessage(null);
    startTransition(async () => {
      const r = await spinRouletteAction({ requestId: crypto.randomUUID(), chips });
      if (!r.ok) {
        setMessage(
          r.code === "INSUFFICIENT_FUNDS"
            ? { text: "Saldo insuficiente para este giro." }
            : r.code === "LIMIT"
              ? { text: r.block.message, limit: true }
              : r.code === "RATE"
                ? { text: "Muitos giros seguidos. Espere um pouco." }
                : r.code === "AUTH"
                  ? { text: "Entre na sua conta para jogar." }
                  : { text: "message" in r ? r.message : "Não deu para girar agora." },
        );
        return;
      }
      const pocket = r.outcome.pocket;
      // Sempre para a frente: soma 5 voltas e acerta o ângulo da casa sorteada.
      setRotation((cur) => {
        const target = wheelAngle(pocket);
        const base = cur - (((cur % 360) + 360) % 360);
        return base - 5 * 360 + (((target % 360) + 360) % 360) - 360;
      });
      setSpinning(true);
      play("tick");
      setResult(null);
      setStarted((s) => s ?? new Date().toISOString());
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      timer.current = setTimeout(
        () => {
          setSpinning(false);
          setResult({
            pocket,
            stakeCents: r.stakeCents,
            payoutCents: r.payoutCents,
            nonce: r.nonce,
          });
          play(r.payoutCents > r.stakeCents ? "win" : r.payoutCents > 0 ? "stop" : "lose");
          setRecent((list) => [pocket, ...list].slice(0, 12));
          setFair((f) => ({ ...f, nonce: r.nonce + 1 }));
          router.refresh();
        },
        reduce ? 0 : SPIN_MS,
      );
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="grid items-center gap-6 sm:grid-cols-[minmax(0,16rem)_1fr]">
        <RouletteWheel rotation={rotation} spinning={spinning} />
        <div className="flex flex-col gap-3">
          <div role="status" aria-live="polite" className="min-h-16" data-testid="spin-result">
            {spinning ? (
              <p className="text-fg-muted">Girando…</p>
            ) : result ? (
              <ResultText result={result} />
            ) : (
              <p className="text-fg-muted">Ponha fichas na mesa e gire.</p>
            )}
          </div>
          <RecentPockets pockets={recent} />
          <SessionClock startedAt={started} />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <RadioChips
          label="Valor da ficha"
          options={CHIP_VALUES.map((v) => ({ value: v, label: formatCredits(Number(v)) }))}
          value={chipValue}
          onChange={setChipValue}
        />
        <p className="text-sm">
          Na mesa:{" "}
          <span className="tabular font-mono font-semibold" data-testid="table-total">
            {formatCredits(total)}
          </span>{" "}
          créditos
        </p>
      </div>

      <Board
        stakeOn={stakeOn}
        onPlace={place}
        highlight={spinning ? null : (result?.pocket ?? null)}
        disabled={busy}
      />

      <div className="flex flex-wrap gap-2">
        <Button onClick={spin} disabled={!chips.length || busy} data-testid="spin">
          {busy ? "Girando…" : "Girar"}
        </Button>
        <Button
          variant="outline"
          disabled={!undo.length || busy}
          onClick={() => {
            setChips(undo.at(-1) ?? []);
            setUndo((u) => u.slice(0, -1));
          }}
        >
          Desfazer
        </Button>
        <Button
          variant="ghost"
          disabled={!chips.length || busy}
          onClick={() => {
            setUndo((u) => [...u, chips]);
            setChips([]);
          }}
        >
          Limpar mesa
        </Button>
        <SoundToggle />
      </div>
      <p role="alert" className="text-sm text-down empty:hidden" data-testid="spin-error">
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

      {chips.length ? (
        <section aria-label="Suas fichas" className="text-sm">
          <ul className="flex flex-wrap gap-2">
            {chips.map((c) => (
              <li key={betKey(c.bet)} className="rounded-md border border-line px-2.5 py-1">
                {rouletteBetLabel(c.bet)}:{" "}
                <span className="tabular font-mono">{formatCredits(c.stakeCents)}</span>{" "}
                <span className="text-fg-muted">(paga {multiplier(c.bet)}×)</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <FairPanel state={fair} onChange={setFair} />
      <Rules />
    </div>
  );
}

function ResultText({ result }: { result: Result }) {
  const color = pocketColor(result.pocket);
  const won = result.payoutCents > 0;
  return (
    <>
      <p className="font-display text-3xl font-semibold">
        <span className="tabular font-mono">{result.pocket}</span>{" "}
        <span className={cn(color === "red" && "text-down", color === "green" && "text-acid-ink")}>
          {COLOR_NAME[color]}
        </span>
      </p>
      <p className={cn("text-sm", won && "font-medium text-up")}>
        {won
          ? `Você ganhou ${formatCredits(result.payoutCents)} créditos (apostou ${formatCredits(result.stakeCents)}).`
          : `Não foi desta vez: ${formatCredits(result.stakeCents)} créditos apostados.`}{" "}
        <span className="text-fg-muted">Rodada {result.nonce}.</span>
      </p>
    </>
  );
}

function RecentPockets({ pockets }: { pockets: number[] }) {
  if (!pockets.length) return null;
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs text-fg-muted">Seus últimos números (mais novo primeiro)</p>
      <ol className="flex flex-wrap gap-1" aria-label="Seus últimos números">
        {pockets.map((n, i) => {
          const c = pocketColor(n);
          return (
            <li
              key={i}
              className={cn(
                "flex size-8 items-center justify-center rounded-sm border border-line-strong tabular font-mono text-sm font-semibold",
                c === "red" && "text-down",
                c === "green" && "text-acid-ink",
              )}
            >
              {n}
              <span className="sr-only"> {COLOR_NAME[c]}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Posição de cada casa: em pé (celular, 3 colunas) e deitada (mesa larga, 14 colunas). */
function place(n: number) {
  const col = ((n - 1) % 3) + 1; // coluna da mesa (1, 2, 3)
  const row = Math.ceil(n / 3); // 1 a 12
  return { "--r": row + 1, "--c": col, "--hr": 4 - col, "--hc": row + 1 } as React.CSSProperties;
}

function Board({
  stakeOn,
  onPlace,
  highlight,
  disabled,
}: {
  stakeOn: (b: RouletteBet) => number;
  onPlace: (b: RouletteBet) => void;
  highlight: number | null;
  disabled: boolean;
}) {
  const numbers = Array.from({ length: 36 }, (_, i) => i + 1);
  const outside: RouletteBet[] = [
    { kind: "low" },
    { kind: "even" },
    { kind: "red" },
    { kind: "black" },
    { kind: "odd" },
    { kind: "high" },
  ];
  return (
    <section aria-label="Mesa" className="@container flex flex-col gap-1.5">
      <div className="grid grid-cols-3 gap-1 @2xl:grid-cols-14">
        <Cell
          bet={{ kind: "straight", n: 0 }}
          style={
            {
              "--r": "1",
              "--c": "1 / span 3",
              "--hr": "1 / span 3",
              "--hc": "1",
            } as React.CSSProperties
          }
          stake={stakeOn({ kind: "straight", n: 0 })}
          onPlace={onPlace}
          win={highlight === 0}
          disabled={disabled}
        />
        {numbers.map((n) => (
          <Cell
            key={n}
            bet={{ kind: "straight", n }}
            style={place(n)}
            stake={stakeOn({ kind: "straight", n })}
            onPlace={onPlace}
            win={highlight === n}
            disabled={disabled}
          />
        ))}
        {([1, 2, 3] as const).map((k) => (
          <Cell
            key={`col${k}`}
            bet={{ kind: "column", n: k }}
            style={{ "--r": 14, "--c": k, "--hr": 4 - k, "--hc": 14 } as React.CSSProperties}
            stake={stakeOn({ kind: "column", n: k })}
            onPlace={onPlace}
            disabled={disabled}
          />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1">
        {([1, 2, 3] as const).map((k) => (
          <Cell
            key={`dz${k}`}
            bet={{ kind: "dozen", n: k }}
            stake={stakeOn({ kind: "dozen", n: k })}
            onPlace={onPlace}
            disabled={disabled}
          />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1 @2xl:grid-cols-6">
        {outside.map((b) => (
          <Cell key={b.kind} bet={b} stake={stakeOn(b)} onPlace={onPlace} disabled={disabled} />
        ))}
      </div>
    </section>
  );
}

const SHORT: Partial<Record<RouletteBet["kind"], string>> = {
  low: "1–18",
  high: "19–36",
  even: "Par",
  odd: "Ímpar",
  red: "Vermelho",
  black: "Preto",
};

function cellText(bet: RouletteBet) {
  if (bet.kind === "straight") return String(bet.n);
  if (bet.kind === "column") return "2 : 1";
  if (bet.kind === "dozen") return `${bet.n * 12 - 11}–${bet.n * 12}`;
  return SHORT[bet.kind]!;
}

function Cell({
  bet,
  style,
  stake,
  onPlace,
  win = false,
  disabled,
}: {
  bet: RouletteBet;
  style?: React.CSSProperties;
  stake: number;
  onPlace: (b: RouletteBet) => void;
  win?: boolean;
  disabled: boolean;
}) {
  const color = bet.kind === "straight" ? pocketColor(bet.n) : null;
  const full = `${rouletteBetLabel(bet)}${color && bet.kind === "straight" && bet.n ? `, ${COLOR_NAME[color]}` : ""}, paga ${multiplier(bet)} vezes${stake ? `. Na mesa: ${formatCredits(stake)} créditos` : ""}`;
  // O nome acessível contém o texto visível (WCAG 2.5.3): quem usa comando de voz fala o que lê.
  const text = cellText(bet);
  const label = full.toLowerCase().includes(text.toLowerCase()) ? full : `${text}: ${full}`;
  // O selo com o valor fica fora do botão: dentro, mesmo escondido, ele entra no "texto visível" que o nome
  // acessível precisa conter, e o nome já diz quanto há na mesa.
  return (
    <div
      style={style}
      className={cn(
        "relative flex min-w-0",
        style && "col-(--c) row-(--r) @2xl:col-(--hc) @2xl:row-(--hr)",
      )}
    >
      <button
        type="button"
        aria-label={label}
        aria-disabled={disabled || undefined}
        onClick={() => onPlace(bet)}
        data-testid={`bet-${betKey(bet)}`}
        className={cn(
          "flex h-11 min-w-0 flex-1 items-center justify-center rounded-sm border border-line-strong bg-surface-2 text-sm font-semibold transition-colors duration-(--duration-fast) outline-none hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          bet.kind === "straight" && "tabular font-mono",
          color === "red" && "border-b-4 border-b-down text-down",
          color === "green" && "text-acid-ink",
          bet.kind === "red" && "text-down",
          bet.kind === "straight" && bet.n === 0 && "@2xl:h-auto",
          win && "ring-2 ring-acid-ink",
          disabled && "cursor-not-allowed",
        )}
      >
        {text}
      </button>
      {stake ? (
        <span
          aria-hidden
          className="pointer-events-none absolute -top-1.5 right-0.5 rounded-full bg-primary px-1.5 tabular font-mono text-[0.65rem] leading-4 text-primary-foreground"
        >
          {formatCredits(stake)}
        </span>
      ) : null}
    </div>
  );
}

function Rules() {
  return (
    <details className="rounded-md border border-line p-4 text-sm">
      <summary className="cursor-pointer font-medium">Regras e chances</summary>
      <div className="mt-3 flex flex-col gap-2 text-fg-muted">
        <p>
          Roleta europeia, com um zero só: 37 casas. Os valores abaixo são o retorno total, com a
          aposta incluída.
        </p>
        <ul className="list-disc pl-5">
          <li>Número: 36× (chance de 1 em 37).</li>
          <li>Dúzia ou coluna: 3× (12 em 37).</li>
          <li>Vermelho, preto, par, ímpar, 1–18, 19–36: 2× (18 em 37).</li>
        </ul>
        <p>
          No zero, todas as apostas de fora perdem. Em qualquer aposta, a casa fica com 1/37 do que
          entra no longo prazo (2,7%); o retorno ao jogador é 97,3%. Nenhum giro depende do
          anterior.
        </p>
      </div>
    </details>
  );
}
