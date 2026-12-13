import { describe, expect, it } from "vitest";
import {
  authErrorMessage,
  fieldErrors,
  oauthErrorMessage,
  signInSchema,
  signUpSchema,
} from "./auth-forms";

describe("signUpSchema", () => {
  const ok = {
    name: "  Ana Prado ",
    email: " Ana@Exemplo.COM ",
    password: "12345678",
    adult: true,
  };

  it("aceita e normaliza nome e e-mail", () => {
    expect(signUpSchema.parse(ok)).toEqual({
      name: "Ana Prado",
      email: "ana@exemplo.com",
      password: "12345678",
      adult: true,
    });
  });

  it("aponta cada campo com problema", () => {
    const r = signUpSchema.safeParse({ name: "A", email: "ana@", password: "123", adult: false });
    expect(r.success).toBe(false);
    if (r.success) return;
    expect(fieldErrors(r.error)).toEqual({
      name: "Digite seu nome, com pelo menos 2 letras.",
      email: "Confira o e-mail: falta algo no endereço.",
      password: "A senha precisa de pelo menos 8 caracteres.",
      adult: "Confirme que tem 18 anos ou mais.",
    });
  });
});

describe("signInSchema", () => {
  it("exige senha preenchida", () => {
    const r = signInSchema.safeParse({ email: "a@b.co", password: "" });
    expect(r.success).toBe(false);
  });
});

describe("authErrorMessage", () => {
  it("traduz os códigos conhecidos e cai numa mensagem genérica", () => {
    expect(authErrorMessage({ code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" })).toMatch(
      /Já existe/,
    );
    expect(authErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD" })).toBe(
      "E-mail ou senha não conferem.",
    );
    expect(authErrorMessage({ status: 429 })).toMatch(/Muitas tentativas/);
    expect(authErrorMessage({ code: "QUALQUER" })).toMatch(/Tente de novo/);
    expect(authErrorMessage(null)).toMatch(/Tente de novo/);
  });

  it("traduz os erros do login em duas etapas", () => {
    expect(authErrorMessage({ code: "INVALID_CODE" })).toMatch(/Código errado/);
    expect(authErrorMessage({ code: "INVALID_BACKUP_CODE" })).toMatch(/recuperação/);
    expect(authErrorMessage({ code: "ACCOUNT_TEMPORARILY_LOCKED" })).toMatch(/15 minutos/);
    expect(authErrorMessage({ code: "INVALID_TWO_FACTOR_COOKIE" })).toMatch(/Entre de novo/);
    expect(authErrorMessage({ code: "DEMO_LOCKED", message: "Travado na demo." })).toBe(
      "Travado na demo.",
    );
  });
});

describe("oauthErrorMessage", () => {
  it("sem erro na URL, sem aviso", () => {
    expect(oauthErrorMessage(null)).toBeNull();
    expect(oauthErrorMessage("")).toBeNull();
  });

  it("explica o +18 e o cancelamento; o resto vira genérico", () => {
    expect(oauthErrorMessage("ADULT_REQUIRED")).toMatch(/18 anos/);
    expect(oauthErrorMessage("access_denied")).toMatch(/cancelado/);
    expect(oauthErrorMessage("invalid_code")).toMatch(/Tente de novo/);
  });
});
