"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-forms";

/** 2ª etapa do login (D47): código de 6 dígitos do app, ou um dos códigos de recuperação. */
export function TwoFactorVerify() {
  const router = useRouter();
  const id = `dois-fatores${useId()}`;
  const [backup, setBackup] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const code = String(fd.get("code") ?? "").trim();
    if (!code) {
      setError(backup ? "Digite um código de recuperação." : "Digite os 6 números do app.");
      document.getElementById(`${id}-code`)?.focus();
      return;
    }
    setError(null);
    setPending(true);
    const { error: err } = backup
      ? await authClient.twoFactor.verifyBackupCode({ code })
      : await authClient.twoFactor.verifyTotp({
          code: code.replace(/\s/g, ""),
          trustDevice: fd.get("trust") === "on",
        });
    if (err) {
      setPending(false);
      setError(authErrorMessage(err));
      document.getElementById(`${id}-code`)?.focus();
      return;
    }
    router.push("/esportes");
    router.refresh();
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="flex flex-col gap-5"
      data-testid="two-factor-verify"
    >
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-code`} className="font-medium">
          {backup ? "Código de recuperação" : "Código do app autenticador"}
        </label>
        <Input
          key={backup ? "backup" : "totp"}
          id={`${id}-code`}
          name="code"
          autoFocus
          autoComplete="one-time-code"
          inputMode={backup ? "text" : "numeric"}
          maxLength={backup ? 11 : 6}
          placeholder={backup ? "xxxxx-xxxxx" : "000000"}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : `${id}-hint`}
          className="tabular font-mono text-lg tracking-widest"
        />
        <p id={`${id}-hint`} className="text-sm text-fg-muted">
          {backup
            ? "Cada código de recuperação vale uma vez só."
            : "Abra o app (Google Authenticator, Microsoft Authenticator, 2FAS…) e digite o código da Crava Bet."}
        </p>
      </div>
      {!backup ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="trust"
            className="size-5 shrink-0 accent-[var(--color-acid-ink)]"
          />
          Confiar neste aparelho por 30 dias
        </label>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-down">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Conferindo…" : "Confirmar"}
      </Button>
      <Button
        type="button"
        variant="ghost"
        onClick={() => {
          setBackup((b) => !b);
          setError(null);
        }}
      >
        {backup ? "Usar o código do app" : "Perdi o celular: usar um código de recuperação"}
      </Button>
    </form>
  );
}
