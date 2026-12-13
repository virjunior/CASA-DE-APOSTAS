/**
 * Regras de risco ativo (fase 18, D45). Ficam no `Setting` "riskRules" (JSON); o que faltar ou vier inválido
 * cai no padrão daqui. Dinheiro em centavos, frações em pontos-base (10000 = 100%).
 */
import { z } from "zod";

export const RISK_RULES_KEY = "riskRules";

const schema = z.object({
  /** Abaixo deste dinheiro no mercado, a odd não se move (pouco dinheiro não diz nada). */
  moveMinHandleCents: z.number().int().min(0),
  /** A partir deste dinheiro, o movimento tem força total; entre o mínimo e aqui, cresce em linha reta. */
  moveFullHandleCents: z.number().int().min(1),
  /** Força do movimento: quanto da diferença entre a fatia do dinheiro e a chance vira mudança de odd. */
  moveGainBps: z.number().int().min(0).max(10_000),
  /** Teto do movimento, para cima ou para baixo, sobre a odd do modelo. */
  moveCapBps: z.number().int().min(0).max(5_000),
  /** Quanto cada apostador pode pôr, somado, num mesmo mercado (antes do perfil). */
  maxStakePerMarketCents: z.number().int().min(100),
  /** Pagamento máximo da casa numa seleção, somando as apostas simples abertas. */
  maxLiabilityPerSelectionCents: z.number().int().min(100),
  /** Perfil: janela e mínimo de apostas liquidadas para julgar alguém. */
  profileWindowDays: z.number().int().min(1).max(365),
  profileMinBets: z.number().int().min(1),
  /** Retorno sobre o apostado (lucro ÷ apostado) a partir do qual o limite cai. */
  watchRoiBps: z.number().int().min(0),
  watchFactorBps: z.number().int().min(0).max(10_000),
  sharpRoiBps: z.number().int().min(0),
  sharpFactorBps: z.number().int().min(0).max(10_000),
  /** Espera antes de aceitar aposta com seleção ao vivo. */
  liveDelaySeconds: z.number().int().min(0).max(15),
});

export type RiskRules = z.infer<typeof schema>;

export const DEFAULT_RISK_RULES: RiskRules = {
  moveMinHandleCents: 20_000, // 200 créditos
  moveFullHandleCents: 500_000, // 5.000 créditos
  moveGainBps: 5_000, // metade da diferença
  moveCapBps: 1_000, // ±10%
  maxStakePerMarketCents: 50_000, // 500 créditos
  maxLiabilityPerSelectionCents: 2_000_000, // 20.000 créditos
  profileWindowDays: 30,
  profileMinBets: 10,
  watchRoiBps: 1_000, // lucro de 10% sobre o apostado
  watchFactorBps: 5_000, // limite cai para a metade
  sharpRoiBps: 2_500, // lucro de 25%
  sharpFactorBps: 2_000, // limite cai para 1/5
  liveDelaySeconds: 5,
};

/** Lê o JSON do `Setting`: cada campo válido substitui o padrão, o resto fica como está. */
export function parseRiskRules(value: unknown): RiskRules {
  if (!value || typeof value !== "object") return DEFAULT_RISK_RULES;
  const out: Record<string, unknown> = { ...DEFAULT_RISK_RULES };
  const shape = schema.shape as Record<string, z.ZodType>;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (k in shape && shape[k]!.safeParse(v).success) out[k] = v;
  }
  return schema.safeParse(out).success ? (out as RiskRules) : DEFAULT_RISK_RULES;
}
