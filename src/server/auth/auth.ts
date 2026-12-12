/**
 * Better Auth (D03): e-mail e senha, e Google quando as chaves existirem no .env.
 * Ao criar o usuário, abre a carteira com 1.000 créditos fictícios.
 */
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/server/db/prisma";
import { openWallet } from "@/server/wallet/wallet";

const googleId = process.env.GOOGLE_CLIENT_ID;
const googleSecret = process.env.GOOGLE_CLIENT_SECRET;
export const googleEnabled = Boolean(googleId && googleSecret);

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
  // Ligado também no dev, para o limite de tentativas poder ser visto e testado.
  rateLimit: { enabled: true, window: 60, max: 100 },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await openWallet(prisma, user.id);
        },
      },
    },
  },
  plugins: [nextCookies()], // precisa ser o último
});

export type Session = typeof auth.$Infer.Session;
