import { describe, expect, it } from "vitest";
import { mayCreateUser } from "./adult-gate";

describe("mayCreateUser", () => {
  it("cadastro por e-mail passa (a caixa é conferida no hook before)", () => {
    expect(mayCreateUser("/sign-up/email", null)).toBe(true);
  });

  it("volta do Google só cria conta com adult: true no estado", () => {
    expect(mayCreateUser("/callback/:id", { adult: true })).toBe(true);
    expect(mayCreateUser("/callback/:id", { adult: "true" })).toBe(false);
    expect(mayCreateUser("/callback/:id", {})).toBe(false);
    expect(mayCreateUser("/callback/:id", null)).toBe(false);
  });

  it("outro caminho que crie usuário é recusado", () => {
    expect(mayCreateUser("/sign-in/social", { adult: true })).toBe(false);
  });

  it("chamada interna sem requisição passa", () => {
    expect(mayCreateUser(undefined, null)).toBe(true);
  });
});
