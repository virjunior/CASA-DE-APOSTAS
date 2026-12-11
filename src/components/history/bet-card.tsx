import { Check, CircleDot, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { formatCredits, formatKickoff, formatOdd } from "@/lib/format";
import { marketTitle } from "@/lib/markets";
import type { BetView } from "@/server/betting/history";
import { remainingReturnCents } from "@/server/domain/betting/cashout";
import { parseSystem, systemName } from "@/server/domain/betting/slip";
import { CashOutPanel } from "./cash-out-panel";

const STATUS: Record<BetView["status"], { label: string; className: string }> = {
  OPEN: { label: "Em aberto", className: "border-line-strong text-fg" },
  WON: { label: "Ganhou", className: "border-up text-up" },
  LOST: { label: "Perdeu", className: "border-line-strong text-fg-muted" },
  VOID: { label: "Devolvida", className: "border-line-strong text-fg" },
  CASHED_OUT: { label: "Encerrada", className: "border-acid-ink text-acid-ink" },
  PARTIAL_CASHED: { label: "Encerrada em parte", className: "border-acid-ink text-acid-ink" },
};

const LEG: Record<BetView["legs"][number]["result"], { label: string; Icon: typeof Check }> = {
  PENDING: { label: "Pendente", Icon: CircleDot },
  WIN: { label: "Ganhou", Icon: Check },
  LOSE: { label: "Perdeu", Icon: X },
  VOID: { label: "Devolvida", Icon: RotateCcw },
  HALF_WIN: { label: "Meia vitória", Icon: Check },
  HALF_LOSE: { label: "Meia derrota", Icon: X },
};

export function betKindLabel(b: Pick<BetView, "kind" | "systemSpec" | "legs">): string {
  if (b.kind === "SINGLE") return "Simples";
  if (b.kind === "BUILDER") return `Criar aposta · ${b.legs.length} seleções`;
  if (b.kind === "SYSTEM" && b.systemSpec) {
    const { k } = parseSystem(b.systemSpec);
    return `Sistema ${systemName(k)} · ${b.systemSpec}`;
  }
  return `Múltipla · ${b.legs.length} seleções`;
}

export function BetCard({ bet: b, now }: { bet: BetView; now: Date }) {
  const open = b.status === "OPEN" || b.status === "PARTIAL_CASHED";
  const partial = open && b.cashedOutBps > 0;
  const status = STATUS[partial ? "PARTIAL_CASHED" : b.status];
  return (
    <li
      className="flex flex-col rounded-md border border-line bg-surface"
      data-testid="bet-card"
      aria-label={`${betKindLabel(b)}, ${status.label}`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <p className="truncate font-medium">{betKindLabel(b)}</p>
          <p className="text-xs text-fg-muted">
            <time dateTime={b.placedAt.toISOString()}>{formatKickoff(b.placedAt, now)}</time>
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-xs border px-2 py-0.5 text-xs font-semibold uppercase",
            status.className,
          )}
          data-testid="bet-status"
        >
          {status.label}
        </span>
      </div>

      <ul className="flex flex-col" aria-label="Seleções">
        {b.legs.map((l) => {
          const r = LEG[l.result];
          return (
            <li
              key={l.id}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 border-b border-line px-4 py-3 last:border-b-0"
            >
              <span
                className={cn(
                  "mt-0.5 inline-flex size-5 items-center justify-center rounded-full border",
                  l.result === "WIN" || l.result === "HALF_WIN"
                    ? "border-up text-up"
                    : l.result === "PENDING"
                      ? "border-line-strong text-fg-muted"
                      : "border-line-strong text-fg-muted",
                )}
              >
                <r.Icon aria-hidden className="size-3" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-medium">{l.label}</p>
                <p className="truncate text-xs text-fg-muted">
                  {marketTitle(l.marketType, l.lineX100)} ·{" "}
                  <Link
                    href={`/evento/${l.event.id}`}
                    className="rounded-xs hover:text-fg hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {l.event.title}
                  </Link>
                  {l.event.score ? <span className="tabular"> · {l.event.score}</span> : null}
                </p>
                <p className="text-xs">{r.label}</p>
              </div>
              <span className="tabular font-mono font-semibold">{formatOdd(l.oddMilli)}</span>
            </li>
          );
        })}
      </ul>

      <dl className="grid grid-cols-2 gap-y-1 border-t border-line px-4 py-3 text-sm">
        {b.kind === "BUILDER" && b.combinedOddMilli ? (
          <>
            <dt className="text-fg-muted">Odd do criar aposta</dt>
            <dd
              className="text-right tabular font-mono font-semibold"
              data-testid="bet-builder-odd"
            >
              {formatOdd(b.combinedOddMilli)}
            </dd>
          </>
        ) : null}
        <dt className="text-fg-muted">Valor apostado</dt>
        <dd className="text-right tabular font-mono">{formatCredits(b.stakeCents)}</dd>
        {b.cashedOutCents > 0 && b.status !== "CASHED_OUT" ? (
          <>
            <dt className="text-fg-muted">
              {!open ? "Encerrado antes" : `Já encerrado (${Math.round(b.cashedOutBps / 100)}%)`}
            </dt>
            <dd className="text-right tabular font-mono" data-testid="bet-cashed">
              {formatCredits(b.cashedOutCents)}
            </dd>
          </>
        ) : null}
        <dt className="text-fg-muted">{open ? "Retorno potencial" : "Retorno"}</dt>
        <dd
          className={cn(
            "text-right tabular font-mono font-semibold",
            b.status === "WON" && "text-up",
          )}
          data-testid="bet-return"
        >
          {formatCredits(
            open
              ? remainingReturnCents(b.potentialReturnCents, b.cashedOutBps)
              : (b.returnCents ?? 0),
          )}
        </dd>
      </dl>
      {b.cashOutLegs ? (
        <CashOutPanel
          betId={b.id}
          bet={{
            kind: b.kind,
            systemSpec: b.systemSpec,
            stakeCents: b.stakeCents,
            cashedOutBps: b.cashedOutBps,
          }}
          legs={b.cashOutLegs}
        />
      ) : null}
    </li>
  );
}
