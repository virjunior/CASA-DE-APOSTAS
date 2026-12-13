/**
 * Quem pode criar conta sem ter confirmado +18 (D28). O cadastro por e-mail confere a caixa no hook `before`;
 * a volta do Google (`/callback/:id`) só cria conta se a confirmação veio junto no `additionalData` do login
 * social. Qualquer outro caminho que tente criar usuário (ex.: login por `idToken`) é recusado.
 */
export const EMAIL_SIGN_UP_PATH = "/sign-up/email";
export const OAUTH_CALLBACK_PATH = "/callback/:id";

export function mayCreateUser(path: string | undefined, oauthState: unknown): boolean {
  // Sem requisição (chamada interna do servidor): nada a conferir.
  if (path === undefined) return true;
  if (path === EMAIL_SIGN_UP_PATH) return true;
  if (path === OAUTH_CALLBACK_PATH) {
    return (oauthState as { adult?: unknown } | null | undefined)?.adult === true;
  }
  return false;
}
