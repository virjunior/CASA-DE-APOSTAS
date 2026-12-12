import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";
import { googleEnabled } from "@/server/auth/auth";

export const metadata: Metadata = { title: "Criar conta | Crava Bet" };

export default function Page() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col gap-8 px-4 py-12 sm:py-16">
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-4xl font-semibold">Criar conta</h1>
        <p className="text-fg-muted">
          Sua conta começa com 1.000 créditos fictícios. Não pedimos documento nem cartão.
        </p>
      </div>
      <AuthForm mode="signup" googleEnabled={googleEnabled} />
    </main>
  );
}
