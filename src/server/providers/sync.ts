/**
 * Atualização dos providers: pelo cron (`/api/cron/sync`) e sob demanda depois de uma página ser enviada
 * (`after`). Cada recurso tem TTL e a cota é conferida antes de gastar (D05, D20).
 */
import "server-only";
import { after } from "next/server";
import type { PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/server/db/prisma";
import { applyResults } from "./api-football";
import { anyProviderConfigured, providerConfig } from "./config";
import { claimSync, quotaRemaining, recordSync } from "./sync-state";
import { fetchSportOdds, importOddsEvents, ODDS_API } from "./the-odds-api";

export type SyncReport = {
  odds: {
    sport: string;
    status: "off" | "fresh" | "no-quota" | "error" | "ok";
    created?: number;
    updated?: number;
  }[];
  results: { finished: number; voided: number; requests: number };
};

/** Margem padrão (6%) quando o `Setting` não existe. */
const DEFAULT_MARGIN_BPS = 600;

async function houseMargin(db: PrismaClient): Promise<number> {
  const s = await db.setting.findUnique({ where: { key: "houseMarginBps" } });
  const v = Number(s?.value);
  return Number.isInteger(v) && v > 0 && v < 5000 ? v : DEFAULT_MARGIN_BPS;
}

export async function syncProviders(
  db: PrismaClient,
  now: Date,
  fetchImpl?: typeof fetch,
): Promise<SyncReport> {
  const cfg = providerConfig();
  const report: SyncReport = { odds: [], results: { finished: 0, voided: 0, requests: 0 } };

  for (const sport of cfg.oddsApi.sports) {
    if (!cfg.oddsApi.key) {
      report.odds.push({ sport, status: "off" });
      continue;
    }
    const left = await quotaRemaining(db, ODDS_API);
    if (left !== null && left <= cfg.oddsApi.reserve) {
      report.odds.push({ sport, status: "no-quota" });
      continue;
    }
    if (!(await claimSync(db, ODDS_API, `odds:${sport}`, cfg.oddsApi.ttlSeconds, now))) {
      report.odds.push({ sport, status: "fresh" });
      continue;
    }
    const r = await fetchSportOdds(cfg.oddsApi.key, sport, fetchImpl);
    await recordSync(db, ODDS_API, `odds:${sport}`, {
      quotaUsed: r.used,
      quotaRemaining: r.remaining,
      error: r.ok ? null : r.error,
    });
    if (!r.ok) {
      report.odds.push({ sport, status: "error" });
      continue;
    }
    const n = await importOddsEvents(db, sport, r.data, await houseMargin(db), now);
    report.odds.push({ sport, status: "ok", ...n });
  }

  report.results = await applyResults(db, cfg.apiFootball, now, fetchImpl);
  return report;
}

/** Agenda a atualização para depois da resposta. Sem chave nenhuma, não faz nem consulta ao banco. */
export function syncProvidersSoon() {
  if (!anyProviderConfigured()) return;
  after(async () => {
    try {
      await syncProviders(prisma, new Date());
    } catch (e) {
      // Só nome e mensagem: o objeto inteiro pode trazer a URL com a chave da Odds API ou dados da query.
      console.error(
        "[providers] falha ao atualizar:",
        e instanceof Error ? e.name + ": " + e.message : "erro",
      );
    }
  });
}
