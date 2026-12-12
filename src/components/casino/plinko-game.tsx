"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { RadioChips } from "@/components/ui/radio-chips";
import { formatCredits } from "@/lib/format";
import { play } from "@/lib/sound";
import { dropPlinkoAction, type PlinkoActionResult } from "@/server/casino/actions";
import type { FairState } from "@/server/casino/casino";
import {
  PLINKO_RISKS,
  PLINKO_ROWS,
  plinkoOdds,
  plinkoRtpBps,
  plinkoTable,
  RISK_NAME,
  type PlinkoRisk,
  type PlinkoRows,
} from "@/server/domain/casino/plinko";
import { FairPanel } from "./fair-panel";
import { SessionClock } from "./session-clock";
import { SoundToggle } from "./sound-toggle";

const STAKES = ["100", "500", "1000", "5000", "10000"] as const;
/** Desenho em coordenadas próprias; o SVG escala para a largura da tela. */
const W = 400;
const TOP = 18;
const STEP_MS = 140;

/** Multiplicador curto para as casas: 1000×, 5,6×, 0,2×. */
export const shortX = (x100: number) =>
  `${(x100 / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}×`;

function geometry(rows: number) {
  const dx = W / (rows + 2);
  const dy = dx * 0.86;
  const pegR = Math.max(2.2, dx * 0.09);
  const ballR = dx * 0.24;
  const bucketY = TOP + rows * dy;
  const height = bucketY + dx * 0.9;
  return { dx, dy, pegR, ballR, bucketY, height };
}

/** Pontos por onde a bola passa: em cima de um pino a cada fileira, depois o centro da casa. */
function ballPoints(rows: number, path: number[]) {
  const g = geometry(rows);
  const pts: [number, number][] = [[W / 2, TOP - g.dy]];
  let k = 0;
  for (let i = 0; i < rows; i++) {
    pts.push([W / 2 + (k - i / 2) * g.dx, TOP + i * g.dy - g.pegR - g.ballR]);
    k += path[i]!;
  }
  pts.push([W / 2 + (k - rows / 2) * g.dx, g.bucketY + g.dx * 0.35]);
  return pts;
}

type Ball = { id: string; rows: number; path: number[]; bucket: number };
type Drop = {
  bucket: number;
  x100: number;
  stakeCents: number;
  payoutCents: number;
  nonce: number;
};

function errorText(r: Exclude<PlinkoActionResult, { ok: true }>) {
  switch (r.code) {
    case "INSUFFICIENT_FUNDS":
      return "Saldo insuficiente para esta bola.";
    case "LIMIT":
      return r.block.message;
    case "RATE":
      return "Muitas bolas seguidas. Espere um pouco.";
    case "AUTH":
      return "Entre na sua conta para jogar.";
    case "OPEN_ROUND":
      return "Há uma rodada em jogo. Recarregue a página.";
    default:
      return r.message;
  }
}

/** Plinko: o servidor sorteia o caminho; a bola só desenha o trajeto até a casa. Várias bolas podem cair juntas. */
export function PlinkoGame({
  fair: initialFair,
  sessionStartedAt,
}: {
  fair: FairState;
  sessionStartedAt: string | null;
}) {
  const router = useRouter();
  const [stake, setStake] = useState<(typeof STAKES)[number]>("500");
  const [rows, setRows] = useState<`${PlinkoRows}`>("12");
  const [risk, setRisk] = useState<PlinkoRisk>("medium");
  const [balls, setBalls] = useState<Ball[]>([]);
  const [last, setLast] = useState<Drop | null>(null);
  const [recent, setRecent] = useState<number[]>([]);
  const [lit, setLit] = useState<number | null>(null);
  const [fair, setFair] = useState(initialFair);
  const [message, setMessage] = useState<{ text: string; limit?: boolean } | null>(null);
  const [started, setStarted] = useState(sessionStartedAt);
  const [pending, startTransition] = useTransition();
  const drops = useRef(new Map<string, Drop>());
  const flying = balls.length > 0;

  const nRows = Number(rows) as PlinkoRows;
  const table = plinkoTable(nRows, risk);

  const land = useCallback(
    (id: string) => {
      const d = drops.current.get(id);
      drops.current.delete(id);
      setBalls((b) => b.filter((x) => x.id !== id));
      if (!d) return;
      setLast(d);
      setLit(d.bucket);
      setRecent((r) => [d.x100, ...r].slice(0, 10));
      play(d.x100 >= 1000 ? "bigWin" : d.x100 >= 100 ? "win" : "lose");
      // Saldo do cabeçalho só quando a última bola cai: antes, ele entregaria o resultado das outras.
      if (drops.current.size === 0) router.refresh();
    },
    [router],
  );

  const drop = () => {
    if (pending) return;
    setMessage(null);
    play("chip");
    startTransition(async () => {
      const r = await dropPlinkoAction({
        requestId: crypto.randomUUID(),
        stakeCents: Number(stake),
        rows: nRows,
        risk,
      });
      if (!r.ok) {
        setMessage({ text: errorText(r), limit: r.code === "LIMIT" });
        return;
      }
      setStarted((s) => s ?? new Date().toISOString());
      setFair((f) => ({ ...f, nonce: Math.max(f.nonce, r.nonce + 1) }));
      const id = r.roundId;
      drops.current.set(id, {
        bucket: r.outcome.bucket,
        x100: r.outcome.x100,
        stakeCents: r.stakeCents,
        payoutCents: r.payoutCents,
        nonce: r.nonce,
      });
      setBalls((b) => [
        ...b,
        { id, rows: r.outcome.rows, path: r.outcome.path, bucket: r.outcome.bucket },
      ]);
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        <Board rows={nRows} table={table} balls={balls} lit={lit} onLand={land} />

        <div className="flex flex-col gap-4 md:w-72 md:shrink-0">
          <div role="status" aria-live="polite" className="min-h-16" data-testid="plinko-result">
            {last ? (
              <DropText drop={last} />
            ) : (
              <p className="text-fg-muted">Escolha a mesa e solte a bola.</p>
            )}
          </div>
          {recent.length ? (
            <ol aria-label="Suas últimas bolas" className="flex flex-wrap gap-1">
              {recent.map((x, i) => (
                <li
                  key={i}
                  className={cn(
                    "rounded-sm border px-1.5 py-0.5 tabular font-mono text-xs",
                    x >= 100 ? "border-up/60 text-up" : "border-line text-fg-muted",
                  )}
                >
                  {shortX(x)}
                </li>
              ))}
            </ol>
          ) : null}
          <RadioChips
            label="Aposta"
            options={STAKES.map((v) => ({ value: v, label: formatCredits(Number(v)) }))}
            value={stake}
            onChange={setStake}
            className="flex-wrap"
          />
          <RadioChips
            label="Linhas"
            options={PLINKO_ROWS.map((v) => ({ value: `${v}` as const, label: `${v}` }))}
            value={rows}
            onChange={(v) => !flying && setRows(v)}
            className="flex-wrap"
          />
          <RadioChips
            label="Risco"
            options={PLINKO_RISKS.map((v) => ({ value: v, label: RISK_NAME[v] }))}
            value={risk}
            onChange={(v) => !flying && setRisk(v)}
            className="flex-wrap"
          />
          {flying ? (
            <p className="text-xs text-fg-muted">
              Linhas e risco mudam depois que as bolas caírem.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button size="lg" onClick={drop} disabled={pending} data-testid="plinko-drop">
              Soltar bola
            </Button>
            <SoundToggle />
          </div>
          <p role="alert" className="text-sm text-down empty:hidden" data-testid="plinko-error">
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

      <Odds rows={nRows} risk={risk} table={table} />
      <SessionClock startedAt={started} />
      <FairPanel
        state={fair}
        onChange={setFair}
        formula="No plinko, um número por fileira, de cima para baixo: abaixo de 0,5 a bola vai para a esquerda, senão para a direita. A casa é quantas vezes ela foi para a direita."
      />
      <Rules />
    </div>
  );
}

function Board({
  rows,
  table,
  balls,
  lit,
  onLand,
}: {
  rows: PlinkoRows;
  table: number[];
  balls: Ball[];
  lit: number | null;
  onLand: (id: string) => void;
}) {
  const g = geometry(rows);
  const bw = g.dx * 0.92;
  return (
    <div className="w-full max-w-xl self-center md:self-start" data-testid="plinko-board">
      <svg
        viewBox={`0 0 ${W} ${g.height}`}
        className="w-full rounded-lg border border-line-strong bg-surface"
        role="img"
        aria-label={`Tabuleiro com ${rows} fileiras de pinos e ${rows + 1} casas, de ${shortX(table[0]!)} nas pontas a ${shortX(table[rows / 2]!)} no meio`}
      >
        {Array.from({ length: rows }, (_, i) =>
          Array.from({ length: i + 3 }, (_, j) => (
            <circle
              key={`${i}-${j}`}
              cx={W / 2 + (j - (i + 2) / 2) * g.dx}
              cy={TOP + i * g.dy}
              r={g.pegR}
              className="fill-fg-muted"
            />
          )),
        )}
        {table.map((x, k) => {
          const cx = W / 2 + (k - rows / 2) * g.dx;
          const tier = x >= 1000 ? 3 : x >= 200 ? 2 : x >= 100 ? 1 : 0;
          return (
            <g key={k} data-testid={`plinko-bucket-${k}`} data-lit={lit === k || undefined}>
              <rect
                x={cx - bw / 2}
                y={g.bucketY}
                width={bw}
                height={g.dx * 0.7}
                rx={3}
                className={cn(
                  "transition-[stroke-width] duration-300",
                  tier === 3 && "fill-primary",
                  tier === 2 && "fill-up/25",
                  tier === 1 && "fill-surface-2",
                  tier === 0 && "fill-background",
                  lit === k ? "stroke-acid-ink" : "stroke-line-strong",
                )}
                strokeWidth={lit === k ? 3 : 1}
              />
              <text
                x={cx}
                y={g.bucketY + g.dx * 0.35}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={Math.min(12, g.dx * 0.3)}
                className={cn(
                  "font-mono font-semibold",
                  tier === 3 ? "fill-primary-foreground" : tier === 0 ? "fill-fg-muted" : "fill-fg",
                )}
              >
                {shortX(x).replace("×", "")}
              </text>
            </g>
          );
        })}
        {balls.map((b) => (
          <BallSprite key={b.id} ball={b} r={g.ballR} onLand={onLand} />
        ))}
      </svg>
    </div>
  );
}

function BallSprite({ ball, r, onLand }: { ball: Ball; r: number; onLand: (id: string) => void }) {
  const ref = useRef<SVGCircleElement>(null);
  useEffect(() => {
    const el = ref.current;
    const pts = ballPoints(ball.rows, ball.path);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!el || reduce || typeof el.animate !== "function") {
      onLand(ball.id);
      return;
    }
    // Cada trecho cai acelerando (ease-in) até o pino seguinte; o último entra na casa.
    const anim = el.animate(
      pts.map(([x, y]) => ({ transform: `translate(${x}px, ${y}px)`, easing: "ease-in" })),
      { duration: STEP_MS * (pts.length - 1), fill: "forwards" },
    );
    const ticks = pts
      .slice(1, -1)
      .map((_, i) => setTimeout(() => play("peg", 0.85 + (i % 4) * 0.08), STEP_MS * (i + 1)));
    anim.onfinish = () => onLand(ball.id);
    return () => {
      ticks.forEach(clearTimeout);
      anim.onfinish = null;
      anim.cancel();
    };
    // Uma animação por bola: só depende da própria bola.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ball.id]);
  return (
    <circle
      ref={ref}
      r={r}
      cx={0}
      cy={0}
      className="fill-acid-ink"
      style={{ transform: `translate(${W / 2}px, -20px)` }}
    />
  );
}

function DropText({ drop }: { drop: Drop }) {
  const won = drop.payoutCents > drop.stakeCents;
  return (
    <>
      <p className="tabular font-display text-3xl font-semibold">{shortX(drop.x100)}</p>
      <p className={cn("text-sm", won && "font-medium text-up")}>
        {drop.payoutCents
          ? `Você recebeu ${formatCredits(drop.payoutCents)} créditos (apostou ${formatCredits(drop.stakeCents)}).`
          : `Não foi desta vez: ${formatCredits(drop.stakeCents)} créditos apostados.`}{" "}
        <span className="text-fg-muted">
          Casa {drop.bucket + 1}. Rodada {drop.nonce}.
        </span>
      </p>
    </>
  );
}

function Odds({ rows, risk, table }: { rows: PlinkoRows; risk: PlinkoRisk; table: number[] }) {
  const { counts, total } = plinkoOdds(rows);
  const rtp = plinkoRtpBps(rows, risk) / 100;
  // Metade da tabela basta: é simétrica.
  const half = table.slice(0, rows / 2 + 1);
  return (
    <details className="rounded-md border border-line p-4 text-sm">
      <summary className="cursor-pointer font-medium">
        Chances desta mesa ({rows} linhas, risco {RISK_NAME[risk]}): retorno de{" "}
        {rtp.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%
      </summary>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full max-w-md">
          <thead className="text-left text-fg-muted">
            <tr>
              <th scope="col" className="py-1.5 pr-3 font-normal">
                Casa (das pontas ao meio)
              </th>
              <th scope="col" className="px-3 py-1.5 text-right font-normal">
                Paga
              </th>
              <th scope="col" className="py-1.5 pl-3 text-right font-normal">
                Chance de cada lado
              </th>
            </tr>
          </thead>
          <tbody>
            {half.map((x, k) => (
              <tr key={k} className="border-t border-line">
                <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                  {k + 1}ª{k === rows / 2 ? " (meio)" : ""}
                </th>
                <td className="px-3 py-1.5 text-right tabular font-mono">{shortX(x)}</td>
                <td className="py-1.5 pl-3 text-right tabular font-mono">
                  {counts[k]!.toLocaleString("pt-BR")} em {total.toLocaleString("pt-BR")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function Rules() {
  return (
    <details className="rounded-md border border-line p-4 text-sm">
      <summary className="cursor-pointer font-medium">Regras</summary>
      <div className="mt-3 flex flex-col gap-2 text-fg-muted">
        <ul className="list-disc pl-5">
          <li>
            A bola desce batendo em uma fileira de pinos por vez e, em cada uma, vai para a esquerda
            ou para a direita com a mesma chance.
          </li>
          <li>
            Cai na casa de baixo e paga o multiplicador dela sobre a aposta. Abaixo de 1×, devolve
            só parte da aposta.
          </li>
          <li>
            Mais linhas e mais risco: pontas que pagam muito mais, e um meio que paga menos. As
            pontas são raras: com 16 linhas, 1 bola em 65.536 cai em cada uma.
          </li>
          <li>Dá para soltar várias bolas seguidas. O prêmio máximo é 1.000.000 de créditos.</li>
        </ul>
        <p>
          Todas as mesas devolvem entre 98,8% e 99% do apostado no longo prazo; a conta de cada uma
          está em &ldquo;Chances desta mesa&rdquo;.
        </p>
      </div>
    </details>
  );
}
