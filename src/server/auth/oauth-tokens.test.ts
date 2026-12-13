import { describe, expect, it } from "vitest";
import { withoutOAuthTokens } from "./oauth-tokens";

describe("withoutOAuthTokens", () => {
  it("apaga as três chaves do Google e mantém o resto", () => {
    const out = withoutOAuthTokens({
      providerId: "google",
      accountId: "123",
      accessToken: "ya29.x",
      refreshToken: "1//x",
      idToken: "eyJ.x",
      scope: "openid email profile",
    });
    expect(out).toEqual({
      providerId: "google",
      accountId: "123",
      accessToken: null,
      refreshToken: null,
      idToken: null,
      scope: "openid email profile",
    });
  });

  it("não cria chave que não veio (troca de senha, conta por e-mail)", () => {
    expect(withoutOAuthTokens({ password: "hash" })).toEqual({ password: "hash" });
  });
});
