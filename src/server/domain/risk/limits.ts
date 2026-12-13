/**
 * Limites da casa (fase 18, D45): quanto cada apostador pode pôr num mercado, quanto a casa aceita pagar numa
 * seleção, e o "perfil" que corta o limite de quem ganha demais. Não é jogo responsável (isso é a fase 12, que
 * protege o apostador): aqui é a casa se protegendo.
 */
import { formatCredits } from "@/lib/format";
import type { RiskRules } from "./rules";

export type ProfileTier = "NORMAL" | "WATCH" | "SHARP";

export type ProfileStats = {
  /** Apostas liquidadas na janela. */
  settledBets: number;
  stakedCents: number;
  /** Retornos + cash outs − apostado, na janela. */
  netCents: number;
};

export type RiskProfile = { tier: ProfileTier; factorBps: number; roiBps: number };

export const TIER_LABEL: Record<ProfileTier, string> = {
  NORMAL: "Normal",
  WATCH: "Vigiado",
  SHARP: "Limitado",
};

/** Lucro sobre o apostado, em pontos-base (2500 = ganhou 25% do que apostou). */
export function roiBps(s: ProfileStats): number {
  return s.stakedCents > 0 ? Math.floor((s.netCents * 10_000) / s.stakedCents) : 0;
}

export function riskProfile(s: ProfileStats, rules: RiskRules): RiskProfile {
  const roi = roiBps(s);
  if (s.settledBets < rules.profileMinBets)
    return { tier: "NORMAL", factorBps: 10_000, roiBps: roi };
  if (roi >= rules.sharpRoiBps)
    return { tier: "SHARP", factorBps: rules.sharpFactorBps, roiBps: roi };
  if (roi >= rules.watchRoiBps)
    return { tier: "WATCH", factorBps: rules.watchFactorBps, roiBps: roi };
  return { tier: "NORMAL", factorBps: 10_000, roiBps: roi };
}

/** Limite por mercado depois do perfil. */
export function marketLimitCents(rules: RiskRules, profile: RiskProfile): number {
  return Math.floor((rules.maxStakePerMarketCents * profile.factorBps) / 10_000);
}

export type RiskBlock = { code: "MARKET_LIMIT" | "SELECTION_LIMIT"; message: string };

/**
 * Confere um mercado: `alreadyCents` é o que o apostador já pôs nele, `newCents` o que quer pôr agora.
 * Devolve o bloqueio com o quanto ainda cabe, ou null.
 */
export function checkMarketLimit(
  alreadyCents: number,
  newCents: number,
  limitCents: number,
  marketName: string,
): RiskBlock | null {
  if (alreadyCents + newCents <= limitCents) return null;
  const left = Math.max(0, limitCents - alreadyCents);
  return {
    code: "MARKET_LIMIT",
    message:
      left > 0
        ? `Limite deste mercado (${marketName}): você ainda pode apostar até ${formatCredits(left)}.`
        : `Você já chegou ao limite deste mercado (${marketName}).`,
  };
}

/** Confere o pagamento máximo da casa numa seleção (só apostas simples; a múltipla tem o teto de retorno). */
export function checkSelectionLimit(
  openLiabilityCents: number,
  newLiabilityCents: number,
  limitCents: number,
  selectionName: string,
): RiskBlock | null {
  if (openLiabilityCents + newLiabilityCents <= limitCents) return null;
  return {
    code: "SELECTION_LIMIT",
    message: `A casa chegou ao limite de pagamento em “${selectionName}”. Tente um valor menor ou outra seleção.`,
  };
}
