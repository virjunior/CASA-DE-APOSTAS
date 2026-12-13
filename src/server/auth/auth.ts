/**
 * Better Auth (D03): e-mail e senha, e Google quando as chaves existirem no .env.
 * Ao criar o usuário, abre a carteira com 1.000 créditos fictícios.
 */
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware, getOAuthState, getSessionFromCtx } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import { prisma } from "@/server/db/prisma";
import { DEMO_LOCKED_MESSAGE, isDemoEmail } from "@/lib/demo";
import { openWallet } from "@/server/wallet/wallet";
import { mayCreateUser, OAUTH_CALLBACK_PATH } from "./adult-gate";
import { withoutOAuthTokens } from "./oauth-tokens";

const googleId = process.env.GOOGLE_CLIENT_ID;
const googleSecret = process.env.GOOGLE_CLIENT_SECRET;
export const googleEnabled = Boolean(googleId && googleSecret);
const isProd = process.env.NODE_ENV === "production";

/** O que muda a conta em si: nas contas demo (login público), ninguém tranca a conta para os outros (D38). */
const DEMO_LOCKED_PATHS = new Set([
  "/change-password",
  "/set-password",
  "/change-email",
  "/update-user",
  "/delete-user",
  "/revoke-session",
  "/revoke-sessions",
  "/revoke-other-sessions",
  "/link-social",
  "/unlink-account",
  // Ligar o 2FA numa conta de login público trancaria todo mundo fora (D47).
  "/two-factor/enable",
  "/two-factor/disable",
  "/two-factor/generate-backup-codes",
  "/two-factor/get-totp-uri",
]);

const beforeHook = createAuthMiddleware(async (ctx) => {
  // A caixa de +18 é conferida aqui também: o formulário sozinho não segura um POST direto na API.
  if (
    ctx.path === "/sign-up/email" &&
    (ctx.body as { adult?: unknown } | undefined)?.adult !== true
  ) {
    throw new APIError("BAD_REQUEST", {
      code: "ADULT_REQUIRED",
      message: "Confirme que tem 18 anos ou mais.",
    });
  }
  if (DEMO_LOCKED_PATHS.has(ctx.path)) {
    const session = await getSessionFromCtx(ctx);
    if (isDemoEmail(session?.user.email)) {
      throw new APIError("FORBIDDEN", { code: "DEMO_LOCKED", message: DEMO_LOCKED_MESSAGE });
    }
  }
});

export const auth = betterAuth({
  appName: "Crava Bet",
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
  },
  socialProviders:
    googleId && googleSecret ? { google: { clientId: googleId, clientSecret: googleSecret } } : {},
  user: {
    additionalFields: {
      // Papel só muda pelo banco ou pelo admin: o cadastro não aceita esse campo (input: false).
      role: { type: "string", required: false, defaultValue: "USER", input: false },
    },
  },
  // Ligado também no dev, para o limite de tentativas poder ser visto e testado. No banco, porque na
  // Vercel cada instância tem a própria memória. Login e troca de senha já têm a regra embutida
  // (3 a cada 10 s por IP). O cadastro ganha uma mais dura só em produção: o E2E cria dezenas de
  // contas do mesmo IP.
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    storage: "database",
    // Fora de produção fica igual à regra embutida (3 a cada 10 s). Objeto sempre presente: um
    // `customRules` condicional derruba a inferência do campo `role` na sessão.
    customRules: { "/sign-up/*": isProd ? { window: 3600, max: 5 } : { window: 10, max: 3 } },
  },
  hooks: { before: beforeHook },
  databaseHooks: {
    user: {
      create: {
        // +18 também no Google: a tela manda `additionalData: { adult: true }` no login social, e a conta
        // só nasce na volta do Google se a confirmação veio junto. Recusado, o Better Auth redireciona para o
        // `errorCallbackURL` com `?error=ADULT_REQUIRED`.
        before: async (_user, ctx) => {
          const path = ctx?.path;
          const state = path === OAUTH_CALLBACK_PATH ? await getOAuthState() : null;
          if (!mayCreateUser(path, state)) {
            throw new APIError("BAD_REQUEST", {
              code: "ADULT_REQUIRED",
              message: "Confirme que tem 18 anos ou mais.",
            });
          }
        },
        after: async (user) => {
          await openWallet(prisma, user.id);
        },
      },
    },
    // Chaves do Google nunca vão para o banco: o site não as usa depois do login (D43).
    account: {
      create: { before: async (account) => ({ data: withoutOAuthTokens(account) }) },
      update: { before: async (account) => ({ data: withoutOAuthTokens(account) }) },
    },
  },
  plugins: [
    // Login em duas etapas (D47): app autenticador (TOTP) e 10 códigos de recuperação. Segredo e códigos ficam
    // cifrados no banco; o plugin já limita 3 tentativas a cada 10 s e tranca a conta por 15 min depois de 10 erros.
    twoFactor({ issuer: "Crava Bet", backupCodeOptions: { storeBackupCodes: "encrypted" } }),
    nextCookies(), // precisa ser o último
  ],
});

export type Session = typeof auth.$Infer.Session;
