import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";
import { googleEnabled } from "@/server/auth/auth";

export const metadata: Metadata = { title: "Entrar | Crava Bet" };

export default function Page() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col gap-8 px-4 py-12 sm:py-16">
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-4xl font-semibold">Entrar</h1>
        <p className="text-fg-muted">Entre para ver seu saldo e apostar com créditos fictícios.</p>
      </div>
      <AuthForm mode="signin" googleEnabled={googleEnabled} />
    </main>
  );
}
