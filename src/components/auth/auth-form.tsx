"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useId, useState, type FormEvent } from "react";
import { OAuthError } from "@/components/auth/oauth-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { DEMO_ADMIN_EMAIL, DEMO_PASSWORD, DEMO_USER_EMAIL } from "@/lib/demo";
import {
  authErrorMessage,
  fieldErrors,
  signInSchema,
  signUpSchema,
  type FieldErrors,
} from "@/lib/auth-forms";

type Mode = "signin" | "signup";

export function AuthForm({ mode, googleEnabled }: { mode: Mode; googleEnabled: boolean }) {
  const router = useRouter();
  // Prefixo do modo: o Next guarda a página anterior oculta (cacheComponents/Activity) e o useId repete o mesmo
  // valor nas duas telas, que ocupam a mesma posição na árvore. Sem o prefixo, o rótulo do /entrar apontaria para o
  // campo oculto do /cadastro.
  const id = `${mode}${useId()}`;
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const signup = mode === "signup";

  // Contas demo (D38): um clique entra, para quem visita o portfólio não precisar se cadastrar.
  async function demoSignIn(email: string, to: string) {
    setFormError(null);
    setPending(true);
    const { error } = await authClient.signIn.email({ email, password: DEMO_PASSWORD });
    if (error) {
      setPending(false);
      setFormError(authErrorMessage(error));
      return;
    }
    router.push(to);
    router.refresh();
  }

  // Google: no cadastro, a mesma caixa de +18 vale para ele, e a confirmação vai junto para o servidor, que
  // recusa criar conta sem ela. No /entrar não vai: quem já tem conta entra; conta nova volta para o
  // /cadastro com o aviso (?error=ADULT_REQUIRED).
  async function googleSignIn() {
    setFormError(null);
    const adult =
      signup && (document.getElementById(`${id}-adult`) as HTMLInputElement | null)?.checked;
    if (signup && !adult) {
      setErrors((prev) => ({ ...prev, adult: "Confirme que tem 18 anos ou mais." }));
      document.getElementById(`${id}-adult`)?.focus();
      return;
    }
    setPending(true);
    const { error } = await authClient.signIn.social({
      provider: "google",
      callbackURL: "/esportes",
      errorCallbackURL: "/cadastro",
      ...(adult ? { additionalData: { adult: true } } : {}),
    });
    if (error) {
      setPending(false);
      setFormError(authErrorMessage(error));
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const fd = new FormData(e.currentTarget);
    const raw = {
      name: String(fd.get("name") ?? ""),
      email: String(fd.get("email") ?? ""),
      password: String(fd.get("password") ?? ""),
      adult: fd.get("adult") === "on",
    };
    const parsed = signup ? signUpSchema.safeParse(raw) : signInSchema.safeParse(raw);
    if (!parsed.success) {
      const errs = fieldErrors(parsed.error);
      setErrors(errs);
      // Leva o foco ao primeiro campo com erro, para quem usa teclado ou leitor de tela.
      const first = ["name", "email", "password", "adult"].find((k) => errs[k]);
      if (first) document.getElementById(`${id}-${first}`)?.focus();
      return;
    }
    setErrors({});
    setPending(true);
    const { data, error } = signup
      ? await authClient.signUp.email({
          name: raw.name.trim(),
          email: parsed.data.email,
          password: parsed.data.password,
          // Conferido de novo no servidor (hook do Better Auth).
          adult: true,
        } as Parameters<typeof authClient.signUp.email>[0])
      : await authClient.signIn.email({ email: parsed.data.email, password: parsed.data.password });
    if (error) {
      setPending(false);
      setFormError(authErrorMessage(error));
      return;
    }
    // Conta com 2FA (D47): a senha passou, mas a sessão só nasce depois do código do app.
    if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) {
      router.push("/entrar/verificacao");
      return;
    }
    router.push("/esportes");
    router.refresh();
  }

  const field = (name: string) => ({
    id: `${id}-${name}`,
    name,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${id}-${name}-error` : undefined,
  });
  const errorText = (name: string) =>
    errors[name] ? (
      <p id={`${id}-${name}-error`} className="text-sm text-down">
        {errors[name]}
      </p>
    ) : null;

  return (
    <div className="flex flex-col gap-6">
      {googleEnabled && (
        <Suspense fallback={null}>
          <OAuthError />
        </Suspense>
      )}
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
        {signup && (
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-name`}>Nome</Label>
            <Input {...field("name")} autoComplete="name" />
            {errorText("name")}
          </div>
        )}
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-email`}>E-mail</Label>
          <Input {...field("email")} type="email" autoComplete="email" inputMode="email" />
          {errorText("email")}
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor={`${id}-password`}>Senha</Label>
            <Button
              type="button"
              variant="link"
              size="sm"
              aria-pressed={showPassword}
              aria-controls={`${id}-password`}
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? "Esconder senha" : "Mostrar senha"}
            </Button>
          </div>
          <Input
            {...field("password")}
            type={showPassword ? "text" : "password"}
            autoComplete={signup ? "new-password" : "current-password"}
          />
          {signup && !errors.password && (
            <p className="text-sm text-fg-muted">Pelo menos 8 caracteres.</p>
          )}
          {errorText("password")}
        </div>
        {signup && (
          <div className="flex flex-col gap-2">
            <div className="flex items-start gap-3">
              <input
                {...field("adult")}
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-[var(--color-acid-ink)]"
              />
              <Label htmlFor={`${id}-adult`} className="leading-snug font-normal">
                Tenho 18 anos ou mais e sei que aqui só há créditos fictícios.
              </Label>
            </div>
            {errorText("adult")}
          </div>
        )}

        {formError && (
          <p role="alert" className="rounded-md border border-down px-4 py-3 text-sm text-down">
            {formError}
          </p>
        )}

        <Button type="submit" size="lg" disabled={pending}>
          {pending
            ? signup
              ? "Criando conta…"
              : "Entrando…"
            : signup
              ? "Criar conta e ganhar 1.000 créditos"
              : "Entrar"}
        </Button>
      </form>

      {googleEnabled && (
        <>
          <div className="flex items-center gap-3 text-sm text-fg-muted">
            <span className="h-px flex-1 bg-line" />
            ou
            <span className="h-px flex-1 bg-line" />
          </div>
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={pending}
            onClick={googleSignIn}
          >
            Continuar com o Google
          </Button>
        </>
      )}

      {!signup && (
        <section
          aria-labelledby={`${id}-demo`}
          className="flex flex-col gap-3 rounded-md border border-line p-4"
          data-testid="demo-accounts"
        >
          <h2 id={`${id}-demo`} className="font-medium">
            Só olhando o portfólio?
          </h2>
          <p className="text-sm text-fg-muted">
            Entre numa conta pronta. Senha das duas:{" "}
            <code className="tabular font-mono text-fg">{DEMO_PASSWORD}</code>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => demoSignIn(DEMO_USER_EMAIL, "/esportes")}
            >
              Jogador demo
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => demoSignIn(DEMO_ADMIN_EMAIL, "/admin")}
            >
              Admin demo (só leitura)
            </Button>
          </div>
          <p className="text-xs text-fg-muted">
            {DEMO_USER_EMAIL} · {DEMO_ADMIN_EMAIL}. Contas compartilhadas: senha e limites ficam
            travados, e o saldo volta a 1.000 créditos todo dia.
          </p>
        </section>
      )}

      <p className="text-sm text-fg-muted">
        {signup ? "Já tem conta? " : "Ainda não tem conta? "}
        <Link
          href={signup ? "/entrar" : "/cadastro"}
          className="text-acid-ink underline underline-offset-4"
        >
          {signup ? "Entrar" : "Criar conta"}
        </Link>
      </p>
    </div>
  );
}
