import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeading } from "@/components/catalog/page-heading";
import { AccountTabs } from "@/components/history/account-tabs";
import { SignInNeeded } from "@/components/history/sign-in-needed";
import { LimitsForm } from "@/components/responsible/limits-form";
import { SelfExclusionForm } from "@/components/responsible/self-exclusion-form";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCredits, formatDateTime } from "@/lib/format";
import { getSession } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import type { Limits } from "@/server/domain/responsible/limits";
import { getResponsible } from "@/server/responsible/responsible";

export const metadata: Metadata = { title: "Jogo responsável | Crava Bet" };

/**
 * Fica fora da área de apostas de propósito: quem está em autoexclusão é mandado para cá e precisa conseguir abrir.
 */
export default function Page() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pt-6 pb-16 sm:px-5">
      <PageHeading title="Jogo responsável">
        Aposta é entretenimento, não fonte de renda. Aqui os créditos são fictícios, mas os
        controles funcionam como numa casa de verdade.
      </PageHeading>
      <AccountTabs active="limites" />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Content />
      </Suspense>
      <Advice />
    </main>
  );
}

async function Content() {
  await connection();
  const session = await getSession();
  if (!session) {
    return (
      <SignInNeeded title="Entre para definir seus limites">
        Limite de perda, de valor apostado, de créditos e de tempo de sessão, além da autoexclusão.
      </SignInNeeded>
    );
  }
  const now = new Date();
  const s = await getResponsible(prisma, session.user.id, now);
  const excluded = s.selfExcludedUntil && s.selfExcludedUntil > now ? s.selfExcludedUntil : null;

  return (
    <>
      {excluded ? (
        <section
          role="status"
          className="flex flex-col gap-2 rounded-md border border-acid-ink p-4 sm:p-5"
          data-testid="exclusion-active"
        >
          <h2 className="font-display text-xl font-semibold uppercase">Autoexclusão ativa</h2>
          <p>
            Apostas, créditos e a área de apostas estão bloqueados até{" "}
            <strong className="tabular font-mono">{formatDateTime(excluded)}</strong>.
          </p>
          <p className="text-fg-muted">
            Se quiser conversar sobre isso, veja onde buscar ajuda logo abaixo.
          </p>
        </section>
      ) : null}

      <Usage limits={s.limits} usage={s.usage} />

      {s.pending && s.pendingFrom ? (
        <PendingNotice pending={s.pending} from={s.pendingFrom} />
      ) : null}

      <section className="rounded-md border border-line p-4 sm:p-5">
        <LimitsForm limits={s.limits} />
      </section>

      {excluded ? null : (
        <section className="rounded-md border border-line p-4 sm:p-5">
          <SelfExclusionForm />
        </section>
      )}
    </>
  );
}

function Usage({
  limits,
  usage,
}: {
  limits: Limits;
  usage: Awaited<ReturnType<typeof getResponsible>>["usage"];
}) {
  const period = limits.periodDays === 1 ? "últimas 24 horas" : `últimos ${limits.periodDays} dias`;
  const rows = [
    { label: "Perda líquida", used: Math.max(0, usage.netLossCents), limit: limits.lossLimitCents },
    { label: "Valor apostado", used: usage.stakedCents, limit: limits.stakeLimitCents },
    { label: "Créditos adicionados", used: usage.depositedCents, limit: limits.depositLimitCents },
  ];
  return (
    <section aria-labelledby="uso" className="flex flex-col gap-3">
      <h2 id="uso" className="font-display text-xl font-semibold uppercase">
        Seu uso nos {period}
      </h2>
      <dl className="grid gap-3 sm:grid-cols-3">
        {rows.map((r) => {
          const pct = r.limit ? Math.min(100, Math.round((r.used / r.limit) * 100)) : null;
          return (
            <div key={r.label} className="flex flex-col gap-1 rounded-md border border-line p-3">
              <dt className="text-sm text-fg-muted">{r.label}</dt>
              <dd className="tabular font-mono text-lg font-semibold">
                {formatCredits(r.used)}
                <span className="text-sm font-normal text-fg-muted">
                  {r.limit === null ? " · sem limite" : ` de ${formatCredits(r.limit)}`}
                </span>
              </dd>
              {pct !== null ? (
                <dd>
                  <div
                    role="meter"
                    aria-label={`${r.label}: ${pct}% do limite`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={pct}
                    className="h-1.5 overflow-hidden rounded-full bg-surface-2"
                  >
                    <div className="h-full bg-acid-ink" style={{ width: `${pct}%` }} />
                  </div>
                </dd>
              ) : null}
            </div>
          );
        })}
      </dl>
    </section>
  );
}

const PENDING_LABEL: Record<keyof Limits, string> = {
  periodDays: "período",
  depositLimitCents: "créditos adicionados",
  lossLimitCents: "perda",
  stakeLimitCents: "valor apostado",
  sessionLimitMin: "sessão",
};

function pendingValue(k: keyof Limits, v: number | null) {
  if (v === null) return "sem limite";
  if (k === "periodDays") return v === 1 ? "24 horas" : `${v} dias`;
  if (k === "sessionLimitMin") return `${v} min`;
  return `${formatCredits(v)} créditos`;
}

function PendingNotice({ pending, from }: { pending: Partial<Limits>; from: Date }) {
  const items = (Object.keys(pending) as (keyof Limits)[]).map(
    (k) => `${PENDING_LABEL[k]}: ${pendingValue(k, pending[k] ?? null)}`,
  );
  return (
    <p
      className="rounded-md border border-line bg-surface-2 p-4 text-sm"
      data-testid="limits-pending"
    >
      Mudanças que afrouxam, valendo a partir de{" "}
      <strong className="tabular font-mono">{formatDateTime(from)}</strong>: {items.join(" · ")}.
    </p>
  );
}

function Advice() {
  return (
    <section aria-labelledby="ajuda" className="flex flex-col gap-3 border-t border-line pt-6">
      <h2 id="ajuda" className="font-display text-xl font-semibold uppercase">
        Sinais de alerta e ajuda
      </h2>
      <ul className="list-disc space-y-1 pl-5 text-fg-muted">
        <li>Apostar para recuperar o que perdeu.</li>
        <li>Esconder de quem convive com você quanto tempo ou dinheiro vai para apostas.</li>
        <li>Deixar de lado trabalho, estudo, sono ou contas para apostar.</li>
      </ul>
      <p className="text-fg-muted">
        Se algo disso soa familiar, converse com alguém de confiança ou procure apoio profissional.
        O CAPS da sua cidade atende pelo SUS, e o CVV ouve 24 horas pelo telefone 188, de graça.
      </p>
      <p className="text-sm text-fg-muted">
        <Link href="/esportes" className="underline">
          Voltar para os esportes
        </Link>
      </p>
    </section>
  );
}
