"use client";

import { Bell, Cherry, Clover, Gem, Star, Zap, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { RadioChips } from "@/components/ui/radio-chips";
import { formatCredits } from "@/lib/format";
import { play } from "@/lib/sound";
import { spinSlotAction, type SlotActionResult } from "@/server/casino/actions";
import type { FairState } from "@/server/casino/casino";
import {
  SLOT_NAMES,
  SLOT_PAYTABLE,
  SLOT_STOPS,
  SLOT_STRIP,
  SLOT_SYMBOLS,
  slotLineText,
  symbolAt,
  type SlotLine,
  type SlotSymbol,
} from "@/server/domain/casino/slot";
import { FairPanel } from "./fair-panel";
import { SessionClock } from "./session-clock";
import { SoundToggle } from "./sound-toggle";

const STAKES = ["100", "500", "1000", "5000", "10000"] as const;
/** Altura de cada símbolo no rolo; o rolo mostra três (o do meio é a linha). */
const CELL = "4.5rem";
/** Cada rolo para depois do anterior; o resultado aparece quando o último para. */
const REEL_MS = [1200, 1650, 2100] as const;

const ICON: Record<SlotSymbol, { Icon: LucideIcon; className: string }> = {
  cherry: { Icon: Cherry, className: "text-down" },
  clover: { Icon: Clover, className: "text-up" },
  bell: { Icon: Bell, className: "text-fg" },
  star: { Icon: Star, className: "text-fg" },
  gem: { Icon: Gem, className: "text-up" },
  bolt: { Icon: Zap, className: "text-acid-ink" },
};

type Result = {
  symbols: SlotSymbol[];
  line: SlotLine;
  stakeCents: number;
  payoutCents: number;
  nonce: number;
};
type Spin = { from: number[]; to: number[]; go: boolean };

function errorText(r: Exclude<SlotActionResult, { ok: true }>) {
  switch (r.code) {
    case "INSUFFICIENT_FUNDS":
      return "Saldo insuficiente para este giro.";
    case "LIMIT":
      return r.block.message;
    case "RATE":
      return "Muitos giros seguidos. Espere um pouco.";
    case "AUTH":
      return "Entre na sua conta para jogar.";
    case "OPEN_ROUND":
      return "Há uma rodada em jogo. Recarregue a página.";
    default:
      return r.message;
  }
}

/** Caça-níquel: o servidor sorteia as paradas; os rolos só mostram o caminho até elas. */
export function SlotGame({
  fair: initialFair,
  lastStops,
  sessionStartedAt,
}: {
  fair: FairState;
  lastStops: number[] | null;
  sessionStartedAt: string | null;
}) {
  const router = useRouter();
  const [stake, setStake] = useState<(typeof STAKES)[number]>("500");
  const [stops, setStops] = useState(lastStops ?? [0, 11, 22]);
  const [spin, setSpin] = useState<Spin | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [fair, setFair] = useState(initialFair);
  const [message, setMessage] = useState<{ text: string; limit?: boolean } | null>(null);
  const [started, setStarted] = useState(sessionStartedAt);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const frame = useRef(0);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      cancelAnimationFrame(frame.current);
    },
    [],
  );

  const busy = pending || spin !== null;

  const spinReels = () => {
    if (busy) return;
    setMessage(null);
    play("chip");
    startTransition(async () => {
      const r = await spinSlotAction({ requestId: crypto.randomUUID(), stakeCents: Number(stake) });
      if (!r.ok) {
        setMessage({ text: errorText(r), limit: r.code === "LIMIT" });
        return;
      }
      setStarted((s) => s ?? new Date().toISOString());
      const to = r.outcome.stops;
      const finish = () => {
        setSpin(null);
        setStops(to);
        setResult({
          symbols: r.outcome.symbols,
          line: r.outcome.line,
          stakeCents: r.stakeCents,
          payoutCents: r.payoutCents,
          nonce: r.nonce,
        });
        setFair((f) => ({ ...f, nonce: r.nonce + 1 }));
        const m = r.outcome.line?.multiplier ?? 0;
        play(m >= 40 ? "bigWin" : m > 1 ? "win" : m === 1 ? "gem" : "lose");
        // Saldo só depois dos rolos pararem: antes, o cabeçalho entregaria o resultado.
        router.refresh();
      };
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return finish();
      setResult(null);
      setSpin({ from: stops, to, go: false });
      // Dois quadros: o primeiro desenha a fita na posição de partida, o segundo liga a transição.
      frame.current = requestAnimationFrame(() => {
        frame.current = requestAnimationFrame(() => setSpin((s) => s && { ...s, go: true }));
      });
      timer.current = setTimeout(finish, REEL_MS[2] + 100);
      // Um baque a cada rolo que para (os timers somem com a página: duram no máximo 2 s).
      REEL_MS.forEach((ms, i) => setTimeout(() => play("stop", 1 + i * 0.12), ms - 60));
    });
  };

  const shown = spin ? null : stops.map(symbolAt);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        <div
          role="img"
          aria-label={
            shown ? `Linha: ${shown.map((s) => SLOT_NAMES[s].one).join(", ")}` : "Rolos girando"
          }
          className="relative mx-auto grid w-full max-w-sm shrink-0 grid-cols-3 gap-2 rounded-lg border border-line-strong bg-surface p-2 md:mx-0"
          data-testid="slot-reels"
        >
          {[0, 1, 2].map((i) => (
            <Reel
              key={i}
              index={i}
              stop={stops[i]!}
              spin={spin}
              hit={!spin && !!result?.line && i < result.line.count}
            />
          ))}
          {/* A linha que paga: faixa no meio, com marcadores nas pontas além da cor. */}
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-x-1 top-1/2 h-(--cell) -translate-y-1/2 rounded-md border-2 border-acid-ink",
              !spin &&
                result?.line &&
                "border-4 motion-safe:animate-pulse motion-safe:[animation-iteration-count:3]",
            )}
            style={{ "--cell": CELL } as React.CSSProperties}
          />
        </div>

        <div className="flex flex-1 flex-col gap-4">
          <div role="status" aria-live="polite" className="min-h-16" data-testid="slot-result">
            {spin || pending ? (
              <p className="text-fg-muted">Girando…</p>
            ) : result ? (
              <ResultText result={result} />
            ) : (
              <p className="text-fg-muted">Escolha a aposta e gire.</p>
            )}
          </div>
          <RadioChips
            label="Aposta"
            options={STAKES.map((v) => ({ value: v, label: formatCredits(Number(v)) }))}
            value={stake}
            onChange={setStake}
            className="flex-wrap"
          />
          <div className="flex flex-wrap gap-2">
            <Button size="lg" onClick={spinReels} disabled={busy} data-testid="slot-spin">
              {busy ? "Girando…" : "Girar"}
            </Button>
            <SoundToggle />
          </div>
          <p role="alert" className="text-sm text-down empty:hidden" data-testid="slot-error">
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

      <Paytable />
      <SessionClock startedAt={started} />
      <FairPanel
        state={fair}
        onChange={setFair}
        formula="No caça-níquel, três números vezes 32 dão a parada de cada rolo, da esquerda para a direita. A ordem da fita está nas regras."
      />
      <Rules />
    </div>
  );
}

const mod = (n: number) => ((n % SLOT_STOPS) + SLOT_STOPS) % SLOT_STOPS;

function Reel({
  index,
  stop,
  spin,
  hit,
}: {
  index: number;
  stop: number;
  spin: Spin | null;
  hit: boolean;
}) {
  // Parado: só o símbolo da linha e os vizinhos. Girando: a fita inteira, da parada antiga até a nova, algumas
  // voltas a mais em cada rolo, e o rolo sobe até a nova ficar no meio.
  const from = spin ? spin.from[index]! : stop;
  const travel = spin ? (index + 2) * SLOT_STOPS + mod(spin.to[index]! - from) : 0;
  const cells = Array.from({ length: travel + 3 }, (_, k) => symbolAt(from - 1 + k));
  const ms = REEL_MS[index as 0 | 1 | 2];
  return (
    <div
      aria-hidden
      className="relative h-[calc(var(--cell)*3)] overflow-hidden rounded-md bg-surface-2"
      style={{ "--cell": CELL } as React.CSSProperties}
    >
      <div
        className="flex flex-col"
        style={{
          transform: `translateY(calc(var(--cell) * ${spin?.go ? -travel : 0}))`,
          transition: spin?.go ? `transform ${ms}ms cubic-bezier(0.12, 0.8, 0.22, 1)` : "none",
        }}
      >
        {cells.map((s, k) => (
          <SymbolCell key={k} symbol={s} dim={!spin && k !== 1} hit={hit && k === 1} />
        ))}
      </div>
    </div>
  );
}

function SymbolCell({ symbol, dim, hit }: { symbol: SlotSymbol; dim: boolean; hit: boolean }) {
  const { Icon, className } = ICON[symbol];
  return (
    <div
      className={cn(
        "flex h-(--cell) shrink-0 items-center justify-center",
        dim && "opacity-40",
        hit && "bg-acid-ink/15",
      )}
    >
      <Icon
        className={cn(
          "size-10",
          className,
          hit && "motion-safe:animate-bounce motion-safe:[animation-iteration-count:3]",
        )}
        strokeWidth={1.75}
      />
    </div>
  );
}

function ResultText({ result }: { result: Result }) {
  const won = result.payoutCents > 0;
  return (
    <>
      <p className="font-display text-2xl font-semibold">
        {slotLineText(result.line)}
        {result.line ? (
          <span className="tabular font-mono"> · {result.line.multiplier}×</span>
        ) : null}
      </p>
      <p className={cn("text-sm", won && "font-medium text-up")}>
        {won
          ? result.payoutCents === result.stakeCents
            ? `Aposta de volta: ${formatCredits(result.payoutCents)} créditos.`
            : `Você ganhou ${formatCredits(result.payoutCents)} créditos (apostou ${formatCredits(result.stakeCents)}).`
          : `Não foi desta vez: ${formatCredits(result.stakeCents)} créditos apostados.`}{" "}
        <span className="text-fg-muted">
          Linha: {result.symbols.map((s) => SLOT_NAMES[s].one).join(", ")}. Rodada {result.nonce}.
        </span>
      </p>
    </>
  );
}

function Paytable() {
  const order = [...SLOT_SYMBOLS].reverse();
  const count = (s: SlotSymbol) => SLOT_STRIP.filter((x) => x === s).length;
  return (
    <section aria-labelledby="slot-paytable" className="flex flex-col gap-2">
      <h2 id="slot-paytable" className="font-medium">
        Tabela de prêmios
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full max-w-lg text-sm">
          <thead className="text-left text-fg-muted">
            <tr>
              <th scope="col" className="py-1.5 pr-3 font-normal">
                Símbolo
              </th>
              <th scope="col" className="px-3 py-1.5 text-right font-normal">
                Três
              </th>
              <th scope="col" className="px-3 py-1.5 text-right font-normal">
                Dois no começo
              </th>
              <th scope="col" className="py-1.5 pl-3 text-right font-normal">
                Na fita
              </th>
            </tr>
          </thead>
          <tbody>
            {order.map((s) => {
              const { Icon, className } = ICON[s];
              return (
                <tr key={s} className="border-t border-line">
                  <th scope="row" className="py-1.5 pr-3 text-left font-normal capitalize">
                    <span className="flex items-center gap-2">
                      <Icon aria-hidden className={cn("size-5", className)} />
                      {SLOT_NAMES[s].one}
                    </span>
                  </th>
                  <td className="px-3 py-1.5 text-right tabular font-mono">
                    {SLOT_PAYTABLE[s].three}×
                  </td>
                  <td className="px-3 py-1.5 text-right tabular font-mono">
                    {SLOT_PAYTABLE[s].two}×
                  </td>
                  <td className="py-1.5 pl-3 text-right tabular font-mono">
                    {count(s)} de {SLOT_STOPS}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Rules() {
  return (
    <details className="rounded-md border border-line p-4 text-sm">
      <summary className="cursor-pointer font-medium">Regras e chances</summary>
      <div className="mt-3 flex flex-col gap-2 text-fg-muted">
        <ul className="list-disc pl-5">
          <li>
            Três rolos e uma linha, a do meio. Paga quem forma a linha da esquerda para a direita:
            três símbolos iguais, ou os dois primeiros iguais.
          </li>
          <li>
            Os valores da tabela são o retorno total, com a aposta incluída: 1× devolve a aposta.
          </li>
          <li>O prêmio máximo é 1.000.000 de créditos.</li>
        </ul>
        <p>
          Cada rolo é uma fita de {SLOT_STOPS} posições, igual nos três, e cada posição tem a mesma
          chance. A chance de um símbolo num rolo é quantas vezes ele aparece na fita, dividido por{" "}
          {SLOT_STOPS}: três raios saem 1 vez em 32.768 giros. Somando todas as 32.768 combinações,
          o retorno ao jogador é 97,65%; 26,6% dos giros pagam algo.
        </p>
        <p className="font-mono text-xs break-words">
          Fita: {SLOT_STRIP.map((s) => SLOT_NAMES[s].one).join(", ")}.
        </p>
      </div>
    </details>
  );
}
