import { describe, expect, it } from "vitest";
import {
  chargeStatusAt,
  pixCopyPaste,
  reconcile,
  signWebhook,
  verifyWebhook,
  WEBHOOK_TOLERANCE_SEC,
} from "./payments";

const SECRET = "segredo-de-teste";
const now = new Date("2026-12-13T12:00:00Z");
const ts = Math.floor(now.getTime() / 1000);
const body = JSON.stringify({ id: "evt_1", type: "pix.paid", txid: "abc", amountCents: 10_000 });

describe("assinatura do webhook", () => {
  it("aceita a assinatura certa", () => {
    expect(verifyWebhook(SECRET, signWebhook(SECRET, ts, body), String(ts), body, now)).toEqual({
      ok: true,
    });
  });

  it("recusa corpo alterado, segredo errado e cabeçalho faltando", () => {
    const sig = signWebhook(SECRET, ts, body);
    expect(verifyWebhook(SECRET, sig, String(ts), body.replace("10000", "99999"), now)).toEqual({
      ok: false,
      reason: "BAD_SIGNATURE",
    });
    expect(verifyWebhook("outro", sig, String(ts), body, now).ok).toBe(false);
    expect(verifyWebhook(SECRET, null, String(ts), body, now)).toEqual({
      ok: false,
      reason: "MISSING",
    });
    expect(verifyWebhook(SECRET, sig, "abc", body, now)).toEqual({ ok: false, reason: "MISSING" });
    expect(verifyWebhook(SECRET, "v1=curta", String(ts), body, now).ok).toBe(false);
  });

  it("recusa aviso velho (reenvio de um aviso capturado)", () => {
    const old = ts - WEBHOOK_TOLERANCE_SEC - 1;
    expect(verifyWebhook(SECRET, signWebhook(SECRET, old, body), String(old), body, now)).toEqual({
      ok: false,
      reason: "STALE",
    });
  });

  it("o timestamp faz parte da assinatura", () => {
    const sig = signWebhook(SECRET, ts, body);
    expect(verifyWebhook(SECRET, sig, String(ts + 1), body, now).ok).toBe(false);
  });
});

describe("copia e cola fictício", () => {
  it("não segue o padrão BR Code e avisa que é demonstração", () => {
    const code = pixCopyPaste("TX123", 12_345);
    expect(code.startsWith("000201")).toBe(false);
    expect(code).toContain("DEMO");
    expect(code).toContain("NAO-PAGUE");
    expect(code).toContain("creditos=123.45");
  });
});

describe("situação da cobrança", () => {
  it("pendente vencida conta como expirada", () => {
    expect(chargeStatusAt({ status: "PENDING", expiresAt: new Date(now.getTime() - 1) }, now)).toBe(
      "EXPIRED",
    );
    expect(chargeStatusAt({ status: "PENDING", expiresAt: new Date(now.getTime() + 1) }, now)).toBe(
      "PENDING",
    );
    expect(chargeStatusAt({ status: "PAID", expiresAt: new Date(0) }, now)).toBe("PAID");
  });
});

describe("conciliação", () => {
  it("tudo batendo: diferença zero e nada sem par", () => {
    const lines = reconcile({
      paidCharges: [{ id: "c1", amountCents: 10_000 }],
      pixEntries: [{ id: "l1", refId: "c1", amountCents: 10_000 }],
      withdrawals: [
        { id: "w1", amountCents: 5_000, status: "APPROVED" },
        { id: "w2", amountCents: 2_000, status: "REJECTED" },
        { id: "w3", amountCents: 1_000, status: "PENDING" },
      ],
      withdrawalEntries: [
        { id: "l2", refId: "w1", amountCents: -5_000 },
        { id: "l3", refId: "w2", amountCents: -2_000 },
        { id: "l4", refId: "w2", amountCents: 2_000 },
        { id: "l5", refId: "w3", amountCents: -1_000 },
      ],
    });
    expect(lines.map((l) => [l.key, l.diffCents, l.unmatched])).toEqual([
      ["pix", 0, []],
      ["withdrawals", 0, []],
    ]);
    expect(lines[1]!.expectedCents).toBe(-6_000);
  });

  it("acha Pix pago sem crédito, crédito sem Pix e crédito em dobro", () => {
    const [pix] = reconcile({
      paidCharges: [
        { id: "c1", amountCents: 10_000 },
        { id: "c2", amountCents: 5_000 },
      ],
      pixEntries: [
        { id: "l1", refId: "c1", amountCents: 10_000 },
        { id: "l2", refId: "c1", amountCents: 10_000 },
        { id: "l3", refId: "fantasma", amountCents: 1_000 },
      ],
      withdrawals: [],
      withdrawalEntries: [],
    });
    expect(pix!.diffCents).toBe(6_000);
    expect(pix!.unmatched.sort()).toEqual(["c1", "c2", "l3"]);
  });

  it("saque recusado sem estorno aparece", () => {
    const [, w] = reconcile({
      paidCharges: [],
      pixEntries: [],
      withdrawals: [{ id: "w1", amountCents: 3_000, status: "REJECTED" }],
      withdrawalEntries: [{ id: "l1", refId: "w1", amountCents: -3_000 }],
    });
    expect(w!.diffCents).toBe(-3_000);
    expect(w!.unmatched).toEqual(["w1"]);
  });
});
