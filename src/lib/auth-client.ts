import { twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** O desvio para a 2ª etapa é feito pelo formulário de login (resposta com `twoFactorRedirect`), não pelo plugin. */
export const authClient = createAuthClient({ plugins: [twoFactorClient()] });
