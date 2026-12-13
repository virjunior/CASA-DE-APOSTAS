import type { Metadata } from "next";
import Link from "next/link";
import { TwoFactorVerify } from "@/components/auth/two-factor-verify";

export const metadata: Metadata = { title: "Verificação em duas etapas | Crava Bet" };

/** Chega aqui quem acertou a senha de uma conta com 2FA. O cookie da 2ª etapa vale 10 minutos (D47). */
export default function Page() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col gap-8 px-4 py-12 sm:py-16">
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-4xl font-semibold">Mais uma etapa</h1>
        <p className="text-fg-muted">
          A senha confere. Para terminar de entrar, confirme que é você com o código do seu app.
        </p>
      </div>
      <TwoFactorVerify />
      <p className="text-sm text-fg-muted">
        Errou de conta?{" "}
        <Link href="/entrar" className="font-medium text-fg underline underline-offset-4">
          Voltar para o login
        </Link>
      </p>
    </main>
  );
}
