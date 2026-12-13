import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeading } from "@/components/catalog/page-heading";
import { AccountTabs } from "@/components/history/account-tabs";
import { SignInNeeded } from "@/components/history/sign-in-needed";
import { TwoFactorSettings } from "@/components/security/two-factor-settings";
import { Skeleton } from "@/components/ui/skeleton";
import { DEMO_LOCKED_MESSAGE, isDemoEmail } from "@/lib/demo";
import { getSession } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";

export const metadata: Metadata = { title: "Segurança | Crava Bet" };

/** Fora da área de apostas, como a carteira: quem está em autoexclusão ainda cuida da própria conta. */
export default function Page() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pt-6 pb-16 sm:px-5">
      <PageHeading title="Segurança">
        Login em duas etapas: além da senha, um código do app autenticador do seu celular.
      </PageHeading>
      <AccountTabs active="seguranca" />
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  await connection();
  const session = await getSession();
  if (!session) {
    return (
      <SignInNeeded title="Entre para cuidar da segurança da conta">
        Ligue o login em duas etapas com um app autenticador e guarde os códigos de recuperação.
      </SignInNeeded>
    );
  }
  const [user, credential] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { twoFactorEnabled: true },
    }),
    prisma.account.findFirst({
      where: { userId: session.user.id, providerId: "credential" },
      select: { id: true },
    }),
  ]);

  return (
    <section
      aria-labelledby="dois-fatores"
      className="flex flex-col gap-4 rounded-md border border-line p-4 sm:p-5"
    >
      <h2 id="dois-fatores" className="font-display text-xl font-semibold uppercase">
        Login em duas etapas
      </h2>
      {isDemoEmail(session.user.email) ? (
        <p className="text-fg-muted">{DEMO_LOCKED_MESSAGE}</p>
      ) : !credential ? (
        <p className="text-fg-muted">
          Sua conta entra pelo Google, então a segunda etapa é a da sua conta Google: ligue a
          verificação em duas etapas lá. A daqui vale para quem entra com e-mail e senha.
        </p>
      ) : (
        <TwoFactorSettings enabled={Boolean(user?.twoFactorEnabled)} />
      )}
    </section>
  );
}
