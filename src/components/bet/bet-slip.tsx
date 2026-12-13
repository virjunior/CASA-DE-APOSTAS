"use client";

import { Check, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { RadioChips } from "@/components/ui/radio-chips";
import { formatCredits, formatOdd, parseCredits } from "@/lib/format";
import {
  assertStake,
  binomial,
  combinedOddMilli,
  comboReturnCents,
  MAX_RETURN_CENTS,
  MAX_SYSTEM_SELECTIONS,
  MIN_STAKE_CENTS,
  quoteMultiple,
  quoteSingle,
  quoteSystem,
  SlipError,
  systemName,
  type Leg,
  type OddsPolicy,
  type Quote,
} from "@/server/domain/betting/slip";
import { placeBetAction, type PlaceBetResult } from "@/server/betting/actions";
import { BUILDER_ERRORS } from "@/server/domain/betting/builder";
import { clearSlip, removeSelection, updateOdds, useSlip, type SlipSelection } from "./slip-store";
import { useBuilderQuote } from "./use-builder-quote";
import { useLiveOdds } from "./use-live-odds";

type Mode = "single" | "multiple" | "system" | "builder";

const POLICY_KEY = "crava:odds-policy";
const policyListeners = new Set<() => void>();

/** Preferência "se a odd mudar", guardada no navegador. */
function useOddsPolicy(): [OddsPolicy, (p: OddsPolicy) => void] {
  const value = useSyncExternalStore(
    (cb) => {
      policyListeners.add(cb);
      return () => policyListeners.delete(cb);
    },
    () => {
      const v = window.localStorage.getItem(POLICY_KEY);
      return v === "higher" || v === "any" ? v : "none";
    },
    () => "none" as const,
  );
  const set = (p: OddsPolicy) => {
    window.localStorage.setItem(POLICY_KEY, p);
    policyListeners.forEach((l) => l());
  };
  return [value, set];
}
const QUICK = [1000, 2000, 5000, 10_000];

const ERRORS: Record<string, string> = {
  AUTH: "Entre na sua conta para apostar.",
  RATE: "Muitos pedidos seguidos. Espere um minuto e tente de novo.",
  INVALID: "Algo no bilhete não confere. Revise e tente de novo.",
  INSUFFICIENT_FUNDS: "Saldo insuficiente para este valor.",
  CLOSED: "Uma ou mais seleções fecharam. Remova-as para continuar.",
  BLOCKED: "Apostas bloqueadas pelos seus limites de jogo responsável.",
  STAKE_TOO_LOW: `O valor mínimo é ${formatCredits(MIN_STAKE_CENTS)}.`,
  STAKE_TOO_HIGH: "Valor acima do máximo por aposta (10.000,00).",
  STAKE_INVALID: "Digite um valor válido, como 10 ou 10,50.",
  SAME_EVENT: "Duas seleções do mesmo jogo não entram juntas na múltipla.",
  TOO_FEW: "Seleções de menos para este tipo de aposta.",
  TOO_MANY: "Seleções demais para este tipo de aposta.",
  SYSTEM_INVALID: "Escolha o tamanho das combinações.",
  RETURN_TOO_HIGH: "O retorno passou do limite de 1.000.000,00. Diminua o valor.",
  ODD_INVALID: "Odd inválida.",
  BUILDER: "Essa combinação não entra no criar aposta.",
  EMPTY: "Digite o valor de pelo menos uma aposta.",
};

export function BetSlip({
  signedIn,
  balanceCents,
  onPlaced,
}: {
  signedIn: boolean;
  balanceCents: number | null;
  onPlaced?: () => void;
}) {
  const slip = useSlip();
  const live = useLiveOdds(slip.map((s) => s.selectionId));
  const [mode, setMode] = useState<Mode>("single");
  const [stakes, setStakes] = useState<Record<string, string>>({});
  const [comboStake, setComboStake] = useState("10");
  const [k, setK] = useState(2);
  const [policy, setPolicy] = useOddsPolicy();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bloqueio do jogo responsável: além do texto, um caminho para ver e mudar os limites.
  const [limitHit, setLimitHit] = useState(false);
  const [receipt, setReceipt] = useState<{ stake: number; ret: number; count: number } | null>(
    null,
  );
  const requestId = useRef<string | null>(null);
  const ids = useId();
  // Foco depois que um item some (remover, limpar, apostar): sem isso ele cai no <body>.
  const root = useRef<HTMLDivElement>(null);
  // `count`: quantas seleções o bilhete terá quando o pedido valer. Um efeito de uma renderização anterior (odd ao
  // vivo, por exemplo) pode rodar no começo do clique seguinte, antes da remoção: sem a conferência, ele gastava o
  // pedido focando o próprio botão clicado, e quando o bilhete esvaziava o foco caía no <body> (~1 em 24 no E2E).
  const focusNext = useRef<{ at: number | "top"; count: number } | null>(null);
  useEffect(() => {
    const want = focusNext.current;
    if (want === null || !root.current || slip.length > want.count) return;
    focusNext.current = null;
    // Menor que o esperado: outra aba mexeu no bilhete ao mesmo tempo; o pedido perde o sentido e sai.
    if (slip.length < want.count) return;
    const removes = root.current.querySelectorAll<HTMLElement>("[data-remove]");
    const target =
      typeof want.at === "number" && removes.length
        ? removes[Math.min(want.at, removes.length - 1)]
        : root.current.querySelector<HTMLElement>("[data-slip-top]");
    target?.focus();
  });
  const remove = (selectionId: string) => {
    focusNext.current = {
      at: Math.max(
        0,
        slip.findIndex((s) => s.selectionId === selectionId),
      ),
      count: slip.length - 1,
    };
    removeSelection(selectionId);
  };

  // Uma seleção nova some com o recibo e o erro antigos (ajuste durante a renderização, sem efeito).
  const count = slip.length;
  const [prevCount, setPrevCount] = useState(count);
  if (count !== prevCount) {
    setPrevCount(count);
    if (count > 0) setReceipt(null);
    setError(null);
    setLimitHit(false);
  }

  const n = slip.length;
  const sameEvent = new Set(slip.map((s) => s.eventId)).size !== n;
  const canMultiple = n >= 2 && !sameEvent;
  const canSystem = n >= 3 && n <= MAX_SYSTEM_SELECTIONS && !sameEvent;
  // Todas do mesmo jogo: no lugar de múltipla/sistema, o "criar aposta" (odd conjunta, D19).
  const oneEvent = n >= 2 && new Set(slip.map((s) => s.eventId)).size === 1;
  const effectiveMode: Mode =
    (mode === "multiple" && !canMultiple) ||
    (mode === "system" && !canSystem) ||
    (mode === "builder" && !oneEvent)
      ? "single"
      : mode;
  const builder = useBuilderQuote(
    slip.map((s) => s.selectionId),
    effectiveMode === "builder",
  );
  const kk = Math.min(Math.max(k, 2), Math.max(2, n - 1));

  // Odds: o que o apostador viu (store) contra o que está valendo (servidor).
  const changed = slip.filter(
    (s) => live[s.selectionId]?.open && live[s.selectionId]!.oddMilli !== s.oddMilli,
  );
  const closed = slip.filter((s) => live[s.selectionId] && !live[s.selectionId]!.open);
  // Ao vivo, a casa espera alguns segundos antes de aceitar (fase 18): o botão avisa.
  const anyLive = slip.some((s) => live[s.selectionId]?.live);

  const legs: Leg[] = slip.map((s) => ({
    selectionId: s.selectionId,
    eventId: s.eventId,
    oddMilli: s.oddMilli,
  }));

  const quote = ((): { q: Quote | null; err: string | null } => {
    try {
      if (effectiveMode === "single") {
        let stake = 0;
        let ret = 0;
        let lines = 0;
        for (const l of legs) {
          const raw = stakes[l.selectionId];
          if (!raw) continue;
          const c = parseCredits(raw);
          if (c === null) throw new SlipError("STAKE_INVALID", "");
          const q = quoteSingle(l, c);
          stake += q.stakeCents;
          ret += q.potentialReturnCents;
          lines++;
        }
        return lines
          ? {
              q: { stakeCents: stake, potentialReturnCents: ret, oddMilli: null, lines },
              err: null,
            }
          : { q: null, err: null };
      }
      const c = parseCredits(comboStake);
      if (c === null) throw new SlipError("STAKE_INVALID", "");
      if (effectiveMode === "builder") {
        const bq = builder.quote;
        if (!bq) return { q: null, err: null };
        if (!bq.ok) return { q: null, err: BUILDER_ERRORS[bq.code] };
        assertStake(c);
        const ret = comboReturnCents(c, [bq.oddMilli]);
        return {
          q: { stakeCents: c, potentialReturnCents: ret, oddMilli: bq.oddMilli, lines: 1 },
          err: ret > MAX_RETURN_CENTS ? ERRORS.RETURN_TOO_HIGH! : null,
        };
      }
      return {
        q: effectiveMode === "multiple" ? quoteMultiple(legs, c) : quoteSystem(legs, kk, c),
        err: null,
      };
    } catch (e) {
      return {
        q: null,
        err: e instanceof SlipError ? (ERRORS[e.code] ?? e.message) : "Valor inválido.",
      };
    }
  })();

  const hintId = `${ids}-hint`;
  const overBalance = quote.q && balanceCents !== null && quote.q.stakeCents > balanceCents;

  const submit = async () => {
    if (!quote.q || busy) return;
    setBusy(true);
    setError(null);
    setLimitHit(false);
    requestId.current ??= crypto.randomUUID();
    const selections = slip.map((s) => ({ selectionId: s.selectionId, oddMilli: s.oddMilli }));
    const bet =
      effectiveMode === "single"
        ? {
            mode: "single" as const,
            stakes: Object.fromEntries(
              slip
                .map((s) => [s.selectionId, parseCredits(stakes[s.selectionId] ?? "")] as const)
                .filter((e): e is readonly [string, number] => e[1] !== null),
            ),
          }
        : effectiveMode === "multiple"
          ? { mode: "multiple" as const, stakeCents: parseCredits(comboStake)! }
          : effectiveMode === "builder"
            ? {
                mode: "builder" as const,
                stakeCents: parseCredits(comboStake)!,
                oddMilli: quote.q.oddMilli!,
              }
            : { mode: "system" as const, k: kk, stakePerLineCents: parseCredits(comboStake)! };
    let res: PlaceBetResult;
    try {
      res = await placeBetAction({ requestId: requestId.current, policy, selections, bet });
    } catch {
      setBusy(false);
      setError("Sem conexão com o servidor. Tente de novo.");
      return;
    }
    setBusy(false);
    if (res.ok) {
      requestId.current = null;
      setReceipt({
        stake: res.stakeCents,
        ret: res.potentialReturnCents,
        count: res.betIds.length,
      });
      focusNext.current = { at: "top", count: 0 };
      clearSlip();
      setStakes({});
      onPlaced?.();
      return;
    }
    // Recusa definitiva: o próximo envio é outro pedido.
    requestId.current = null;
    if (res.code === "ODDS_CHANGED" && effectiveMode === "builder") {
      builder.reload();
      setError("A odd mudou. Confira a nova e confirme de novo.");
    } else if (res.code === "ODDS_CHANGED") {
      updateOdds(res.changes);
      setError("As odds mudaram. Confira os valores novos e confirme de novo.");
    } else if (res.code === "BUILDER") {
      builder.reload();
      setError(res.message);
    } else if (res.code === "RISK") {
      setError(res.message);
    } else if (res.code === "LIMIT") {
      setError(res.block.message);
      setLimitHit(true);
    } else {
      setError(ERRORS[res.code] ?? "Não deu para registrar a aposta.");
    }
  };

  if (receipt && n === 0) {
    return (
      <div ref={root} className="flex flex-col items-center gap-3 p-6 text-center" role="status">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check aria-hidden className="size-6" />
        </span>
        <p
          className="font-display text-xl font-semibold uppercase focus:outline-none"
          tabIndex={-1}
          data-slip-top
        >
          {receipt.count > 1 ? `${receipt.count} apostas feitas` : "Aposta feita"}
        </p>
        <dl className="grid w-full grid-cols-2 gap-1 text-sm">
          <dt className="text-left text-fg-muted">Valor</dt>
          <dd className="text-right tabular font-mono">{formatCredits(receipt.stake)}</dd>
          <dt className="text-left text-fg-muted">Retorno potencial</dt>
          <dd className="text-right tabular font-mono font-semibold">
            {formatCredits(receipt.ret)}
          </dd>
        </dl>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setReceipt(null)}>
            Nova aposta
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/apostas">Minhas apostas</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (n === 0) {
    return (
      <div ref={root} className="flex flex-col items-center gap-2 p-6 text-center">
        <p className="font-semibold focus:outline-none" tabIndex={-1} data-slip-top>
          Bilhete vazio
        </p>
        <p className="text-sm text-fg-muted">
          Toque numa odd para começar. Com duas ou mais, dá para fazer múltipla.
        </p>
      </div>
    );
  }

  return (
    <div ref={root} className="flex min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2">
        <RadioChips<Mode>
          label="Tipo de aposta"
          value={effectiveMode}
          onChange={setMode}
          options={
            oneEvent
              ? [
                  { value: "single", label: "Simples" },
                  { value: "builder", label: "Criar aposta" },
                ]
              : [
                  { value: "single", label: "Simples" },
                  { value: "multiple", label: "Múltipla", disabled: !canMultiple },
                  { value: "system", label: "Sistema", disabled: !canSystem },
                ]
          }
        />
        <button
          type="button"
          onClick={() => {
            focusNext.current = { at: "top", count: 0 };
            clearSlip();
          }}
          aria-label="Limpar o bilhete"
          title="Limpar o bilhete"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-sm text-sm text-fg-muted hover:text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Trash2 aria-hidden className="size-4" />
        </button>
      </div>

      {oneEvent && effectiveMode !== "builder" ? (
        <p className="border-b border-line px-4 py-2 text-xs text-fg-muted">
          Seleções do mesmo jogo: junte em <strong className="font-semibold">Criar aposta</strong>{" "}
          para uma odd só.
        </p>
      ) : sameEvent && !oneEvent ? (
        <p className="border-b border-line px-4 py-2 text-xs text-fg-muted">
          Há duas seleções do mesmo jogo: só dá para apostar em simples.
        </p>
      ) : null}

      <ul className="min-h-0 flex-1 overflow-y-auto" aria-label="Seleções">
        {slip.map((s) => (
          <SelectionItem
            key={s.selectionId}
            sel={s}
            current={live[s.selectionId]}
            onRemove={() => remove(s.selectionId)}
            stakeInput={
              effectiveMode === "single" ? (
                <StakeField
                  id={`${ids}-${s.selectionId}`}
                  label={`Valor em ${s.label}`}
                  value={stakes[s.selectionId] ?? ""}
                  onChange={(v) => setStakes((p) => ({ ...p, [s.selectionId]: v }))}
                  invalid={
                    Boolean(stakes[s.selectionId]) && parseCredits(stakes[s.selectionId]!) === null
                  }
                  describedBy={hintId}
                />
              ) : null
            }
          />
        ))}
      </ul>

      <div className="flex flex-col gap-3 border-t border-line p-4">
        {effectiveMode === "system" ? (
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Combinações</span>
            <select
              value={kk}
              onChange={(e) => setK(Number(e.target.value))}
              className="h-10 rounded-sm border border-line-strong bg-surface px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {Array.from({ length: n - 2 }, (_, i) => i + 2).map((size) => (
                <option key={size} value={size}>
                  {systemName(size)} · {size}/{n} ({binomial(n, size)} linhas)
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {effectiveMode !== "single" ? (
          <div className="flex flex-col gap-2">
            {effectiveMode === "multiple" ? (
              <p className="flex justify-between text-sm">
                <span className="text-fg-muted">Odd total</span>
                <span className="tabular font-mono font-semibold">
                  {formatOdd(combinedOddMilli(legs.map((l) => l.oddMilli)))}
                </span>
              </p>
            ) : null}
            {effectiveMode === "builder" ? (
              <div className="flex flex-col gap-0.5 text-sm">
                <p className="flex justify-between">
                  <span className="text-fg-muted">Odd do criar aposta</span>
                  <span className="tabular font-mono font-semibold" data-testid="builder-odd">
                    {builder.quote?.ok ? formatOdd(builder.quote.oddMilli) : "—"}
                  </span>
                </p>
                <p className="text-xs text-fg-muted">
                  Calculada para as seleções juntas, não é o produto das odds.
                </p>
              </div>
            ) : null}
            <StakeField
              id={`${ids}-combo`}
              label={effectiveMode === "system" ? "Valor por linha" : "Valor"}
              value={comboStake}
              onChange={setComboStake}
              invalid={quote.err !== null}
              describedBy={hintId}
              visibleLabel
            />
            <div className="flex gap-1" aria-label="Valores rápidos" role="group">
              {QUICK.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setComboStake(formatCredits(q).replace(/,00$/, ""))}
                  className="h-9 flex-1 rounded-sm border border-line-strong tabular text-xs font-medium hover:border-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {formatCredits(q).replace(/,00$/, "")}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <dl className="grid grid-cols-2 gap-y-1 text-sm">
          <dt className="text-fg-muted">Total apostado</dt>
          <dd className="text-right tabular font-mono" data-testid="slip-stake">
            {quote.q ? formatCredits(quote.q.stakeCents) : "—"}
          </dd>
          <dt className="text-fg-muted">Retorno potencial</dt>
          <dd
            className="text-right tabular font-mono text-base font-semibold"
            data-testid="slip-return"
          >
            {quote.q ? formatCredits(quote.q.potentialReturnCents) : "—"}
          </dd>
        </dl>

        <label className="flex items-center justify-between gap-2 text-xs text-fg-muted">
          <span>Se a odd mudar</span>
          <select
            value={policy}
            onChange={(e) => setPolicy(e.target.value as OddsPolicy)}
            className="h-9 rounded-sm border border-line-strong bg-surface px-2 text-xs text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <option value="none">Perguntar antes</option>
            <option value="higher">Aceitar se subir</option>
            <option value="any">Aceitar qualquer</option>
          </select>
        </label>

        {/* Erro do envio: região sempre montada, anunciada uma vez. A dica do valor muda a cada tecla: fica fora
            de região viva e chega ao leitor pelo aria-describedby do campo. */}
        <div role="alert" aria-atomic="true" className="text-sm empty:hidden">
          {error ? (
            <p className="text-fg">
              {error}
              {limitHit ? (
                <>
                  {" "}
                  <Link href="/jogo-responsavel" className="font-medium underline">
                    Ver meus limites
                  </Link>
                </>
              ) : null}
            </p>
          ) : null}
        </div>
        <p id={hintId} className="text-sm text-fg-muted empty:hidden">
          {error
            ? null
            : quote.err
              ? quote.err
              : overBalance
                ? "Saldo insuficiente para este valor."
                : null}
        </p>
        <p aria-live="polite" className="sr-only">
          {changed.length
            ? changed
                .map(
                  (c) => `${c.label}: a odd mudou para ${formatOdd(live[c.selectionId]!.oddMilli)}`,
                )
                .join(". ")
            : ""}
        </p>

        {!signedIn ? (
          <Button asChild size="lg">
            <Link href="/entrar">Entrar para apostar</Link>
          </Button>
        ) : changed.length && policy === "none" && effectiveMode !== "builder" ? (
          <Button
            size="lg"
            onClick={() =>
              updateOdds(
                Object.fromEntries(
                  changed.map((s) => [s.selectionId, live[s.selectionId]!.oddMilli]),
                ),
              )
            }
          >
            Aceitar odds novas
          </Button>
        ) : (
          <Button
            size="lg"
            disabled={
              !quote.q || Boolean(quote.err) || busy || closed.length > 0 || Boolean(overBalance)
            }
            onClick={submit}
          >
            {busy
              ? anyLive
                ? "Confirmando aposta ao vivo…"
                : "Registrando…"
              : quote.q
                ? `Apostar ${formatCredits(quote.q.stakeCents)}`
                : "Apostar"}
          </Button>
        )}
      </div>
    </div>
  );
}

function SelectionItem({
  sel,
  current,
  onRemove,
  stakeInput,
}: {
  sel: SlipSelection;
  current?: { oddMilli: number; open: boolean };
  onRemove: () => void;
  stakeInput: React.ReactNode;
}) {
  const isClosed = current && !current.open;
  const moved = current?.open && current.oddMilli !== sel.oddMilli ? current.oddMilli : null;
  return (
    <li
      className="flex flex-col gap-2 border-b border-line px-4 py-3 last:border-b-0"
      data-testid="slip-item"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-medium">{sel.label}</p>
          <p className="truncate text-xs text-fg-muted">
            {sel.marketTitle} · {sel.eventName}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isClosed ? (
            <span className="rounded-xs border border-dashed border-line-strong px-1.5 py-0.5 text-xs">
              Fechado
            </span>
          ) : (
            <span className="flex flex-col items-end">
              <span className="tabular font-mono font-semibold">{formatOdd(sel.oddMilli)}</span>
              {moved !== null ? (
                <span
                  className={cn(
                    "tabular font-mono text-xs",
                    moved > sel.oddMilli ? "text-up" : "text-down",
                  )}
                >
                  <span aria-hidden>{moved > sel.oddMilli ? "▲" : "▼"}</span> agora{" "}
                  {formatOdd(moved)}
                  <span className="sr-only">, a odd {moved > sel.oddMilli ? "subiu" : "caiu"}</span>
                </span>
              ) : null}
            </span>
          )}
          <button
            type="button"
            onClick={onRemove}
            data-remove
            aria-label={`Remover ${sel.label} do bilhete`}
            className="inline-flex size-9 items-center justify-center rounded-sm text-fg-muted hover:text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
      </div>
      {stakeInput}
    </li>
  );
}

function StakeField({
  id,
  label,
  value,
  onChange,
  invalid = false,
  describedBy,
  visibleLabel = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  describedBy?: string;
  visibleLabel?: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className={visibleLabel ? "shrink-0 text-sm text-fg-muted" : "sr-only"}>
        {label}
      </label>
      <div className="relative flex-1">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? describedBy : undefined}
          className="h-10 w-full rounded-sm border border-line-strong bg-background pr-16 pl-3 text-right tabular font-mono focus-visible:border-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-fg-muted">
          créditos
        </span>
      </div>
    </div>
  );
}
