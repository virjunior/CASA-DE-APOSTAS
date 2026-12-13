/**
 * Pix e saque FICTÍCIOS (fase 19, D46). Funções puras: assinatura do webhook, código copia-e-cola de mentira, regras
 * de valor e a conciliação entre cobranças/saques e o extrato. Nenhum banco ou gateway de verdade é chamado.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

/** Cobrança vale 30 minutos, como as de verdade costumam valer. */
export const PIX_TTL_MS = 30 * 60_000;
export const PIX_OPTIONS_CENTS = [5_000, 10_000, 50_000, 100_000] as const;
export const PIX_MIN_CENTS = 1_000;
export const PIX_MAX_CENTS = 500_000;
/** Cobranças em aberto ao mesmo tempo, por pessoa. */
export const PIX_MAX_PENDING = 3;

export const WITHDRAW_MIN_CENTS = 1_000;
export const WITHDRAW_MAX_CENTS = 500_000;
export const WITHDRAW_MAX_PENDING = 3;

/** Aviso do webhook mais velho que isto é recusado: um aviso capturado não pode ser reenviado depois. */
export const WEBHOOK_TOLERANCE_SEC = 300;
export const SIGNATURE_HEADER = "x-crava-signature";
export const TIMESTAMP_HEADER = "x-crava-timestamp";

/** Assinatura do aviso: HMAC-SHA256 de `timestamp.corpo`, em hexadecimal, com o prefixo `v1=`. */
export function signWebhook(secret: string, timestampSec: number, body: string): string {
  const mac = createHmac("sha256", secret).update(`${timestampSec}.${body}`).digest("hex");
  return `v1=${mac}`;
}

export type VerifyResult =
  { ok: true } | { ok: false; reason: "MISSING" | "STALE" | "BAD_SIGNATURE" };

/** Confere a assinatura em tempo constante e a idade do aviso. */
export function verifyWebhook(
  secret: string,
  signature: string | null,
  timestamp: string | null,
  body: string,
  now: Date,
): VerifyResult {
  if (!signature || !timestamp || !/^\d{1,12}$/.test(timestamp))
    return { ok: false, reason: "MISSING" };
  const ts = Number(timestamp);
  if (Math.abs(now.getTime() / 1000 - ts) > WEBHOOK_TOLERANCE_SEC)
    return { ok: false, reason: "STALE" };
  const expected = Buffer.from(signWebhook(secret, ts, body));
  const got = Buffer.from(signature);
  if (got.length !== expected.length || !timingSafeEqual(got, expected))
    return { ok: false, reason: "BAD_SIGNATURE" };
  return { ok: true };
}

/**
 * Código "copia e cola" de MENTIRA. De propósito não segue o padrão BR Code (que começa com `000201`): nenhum app de
 * banco reconhece, então ninguém paga isto por engano.
 */
export function pixCopyPaste(txid: string, amountCents: number): string {
  const value = (amountCents / 100).toFixed(2);
  return `CRAVA-BET-DEMO|PIX-FICTICIO|NAO-PAGUE|txid=${txid}|creditos=${value}`;
}

/** Valor em centavos inteiro e dentro da faixa. */
export const amountInRange = (cents: number, min: number, max: number) =>
  Number.isSafeInteger(cents) && cents >= min && cents <= max;

/**
 * Situação da cobrança agora: uma PENDING vencida já conta como EXPIRED mesmo antes de alguém gravar isso no banco.
 */
export function chargeStatusAt(
  c: { status: "PENDING" | "PAID" | "EXPIRED"; expiresAt: Date },
  now: Date,
): "PENDING" | "PAID" | "EXPIRED" {
  return c.status === "PENDING" && c.expiresAt <= now ? "EXPIRED" : c.status;
}

export type ReconLine = {
  key: "pix" | "withdrawals";
  label: string;
  /** O que as cobranças/saques dizem. */
  expectedCents: number;
  /** O que o extrato diz. */
  ledgerCents: number;
  diffCents: number;
  /** Itens sem par do outro lado (id da cobrança/saque, ou do lançamento). */
  unmatched: string[];
};

type Ref = { id: string; refId: string | null; amountCents: number };

function match(
  items: { id: string; amountCents: number }[],
  entries: Ref[],
): { unmatched: string[] } {
  const byRef = new Map<string, number>();
  for (const e of entries)
    if (e.refId) byRef.set(e.refId, (byRef.get(e.refId) ?? 0) + e.amountCents);
  const unmatched: string[] = [];
  const seen = new Set<string>();
  for (const it of items) {
    seen.add(it.id);
    if (byRef.get(it.id) !== it.amountCents) unmatched.push(it.id);
  }
  for (const e of entries) if (!e.refId || !seen.has(e.refId)) unmatched.push(e.id);
  return { unmatched };
}

/**
 * Conciliação: cada Pix pago tem que ter um crédito igual no extrato, e cada saque um débito líquido igual
 * (aprovado ou na fila: −valor; recusado: −valor + estorno = 0). Diferença diferente de zero, ou item sem par, é
 * problema para olhar.
 */
export function reconcile(input: {
  paidCharges: { id: string; amountCents: number }[];
  pixEntries: Ref[];
  withdrawals: { id: string; amountCents: number; status: "PENDING" | "APPROVED" | "REJECTED" }[];
  withdrawalEntries: Ref[];
}): ReconLine[] {
  const pixExpected = input.paidCharges.reduce((a, c) => a + c.amountCents, 0);
  const pixLedger = input.pixEntries.reduce((a, e) => a + e.amountCents, 0);
  const wItems = input.withdrawals.map((w) => ({
    id: w.id,
    amountCents: w.status === "REJECTED" ? 0 : -w.amountCents,
  }));
  const wExpected = wItems.reduce((a, w) => a + w.amountCents, 0);
  const wLedger = input.withdrawalEntries.reduce((a, e) => a + e.amountCents, 0);
  return [
    {
      key: "pix",
      label: "Pix recebidos",
      expectedCents: pixExpected,
      ledgerCents: pixLedger,
      diffCents: pixLedger - pixExpected,
      unmatched: match(input.paidCharges, input.pixEntries).unmatched,
    },
    {
      key: "withdrawals",
      label: "Saques (líquido)",
      expectedCents: wExpected,
      ledgerCents: wLedger,
      diffCents: wLedger - wExpected,
      unmatched: match(wItems, input.withdrawalEntries).unmatched,
    },
  ];
}
