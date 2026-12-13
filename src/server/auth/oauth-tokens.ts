/**
 * Chaves do Google fora do banco (D43). O site só usa o login: depois dele, nenhuma chave do provedor é lida.
 * O Better Auth grava `accessToken`, `refreshToken` e `idToken` na tabela `Account`, e o `encryptOAuthTokens`
 * cifra só as duas primeiras (o `idToken` iria em texto). Então nenhuma é gravada.
 */
const TOKEN_FIELDS = ["accessToken", "refreshToken", "idToken"] as const;

/** Troca por `null` as chaves presentes nos dados da conta; o resto passa igual. */
export function withoutOAuthTokens<T extends Record<string, unknown>>(data: T): T {
  const out: Record<string, unknown> = { ...data };
  for (const key of TOKEN_FIELDS) {
    if (key in out) out[key] = null;
  }
  return out as T;
}
