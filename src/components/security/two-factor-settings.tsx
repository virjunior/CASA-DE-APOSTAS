"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { QrCode } from "@/components/ui/qr-code";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-forms";

type Setup = { totpURI: string; backupCodes: string[] };
type Msg = { text: string; error: boolean } | null;

/** Chave para digitar à mão no app, tirada do `otpauth://…?secret=XXXX`. Em grupos de 4 para ler sem errar. */
function manualKey(uri: string): string {
  const secret = new URL(uri).searchParams.get("secret") ?? "";
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

function BackupCodes({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-medium">Códigos de recuperação</h3>
      <p className="text-sm text-fg-muted">
        Guarde em lugar seguro: se perder o celular, cada um entra uma vez no lugar do código do
        app. Eles não aparecem de novo.
      </p>
      <ol
        className="grid grid-cols-2 gap-x-6 gap-y-1 rounded-md border border-line p-3 tabular font-mono text-sm"
        data-testid="backup-codes"
      >
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ol>
      <div>
        <Button
          variant="outline"
          size="sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(codes.join("\n"));
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? "Copiados" : "Copiar códigos"}
        </Button>
      </div>
    </div>
  );
}

/** Ligar, desligar e trocar os códigos de recuperação do login em duas etapas (D47). Tudo pede a senha. */
export function TwoFactorSettings({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const id = `seguranca${useId()}`;
  const [setup, setSetup] = useState<Setup | null>(null);
  const [newCodes, setNewCodes] = useState<string[] | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, setPending] = useState(false);

  async function run<T>(fn: () => Promise<{ data: T | null; error: unknown }>) {
    setMsg(null);
    setPending(true);
    const r = await fn();
    setPending(false);
    if (r.error) setMsg({ text: authErrorMessage(r.error as { code?: string }), error: true });
    return r.error ? null : r.data;
  }

  const password = (form: HTMLFormElement) => String(new FormData(form).get("password") ?? "");

  async function onEnable(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const pw = password(e.currentTarget);
    const data = await run(() => authClient.twoFactor.enable({ password: pw, method: "totp" }));
    if (data && "totpURI" in data)
      setSetup({ totpURI: data.totpURI, backupCodes: data.backupCodes });
  }

  async function onConfirm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code") ?? "").replace(/\s/g, "");
    const data = await run(() => authClient.twoFactor.verifyTotp({ code }));
    if (data) {
      setSetup(null);
      setMsg({ text: "Login em duas etapas ligado.", error: false });
      router.refresh();
    }
  }

  async function onManage(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    const pw = password(e.currentTarget);
    if (action === "disable") {
      const data = await run(() => authClient.twoFactor.disable({ password: pw }));
      if (data) {
        setNewCodes(null);
        setMsg({ text: "Login em duas etapas desligado.", error: false });
        router.refresh();
      }
    } else {
      const data = await run(() => authClient.twoFactor.generateBackupCodes({ password: pw }));
      if (data) {
        setNewCodes(data.backupCodes);
        setMsg({ text: "Códigos novos gerados. Os antigos não valem mais.", error: false });
      }
    }
  }

  const status = (
    <p
      role="status"
      className={`text-sm empty:hidden ${msg?.error ? "text-down" : ""}`}
      data-testid="two-factor-status"
    >
      {msg?.text}
    </p>
  );

  const passwordField = (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${id}-password`} className="text-sm font-medium">
        Sua senha
      </label>
      <Input
        id={`${id}-password`}
        name="password"
        type="password"
        autoComplete="current-password"
        required
        className="w-full sm:w-72"
      />
    </div>
  );

  if (setup) {
    return (
      <div className="flex flex-col gap-5" data-testid="two-factor-setup">
        <ol className="flex list-decimal flex-col gap-5 pl-5">
          <li>
            <div className="flex flex-col gap-3">
              <span>Abra o app autenticador e leia o QR, ou digite a chave.</span>
              <QrCode
                testId="totp-qr"
                value={setup.totpURI}
                label="QR code para cadastrar a Crava Bet no app autenticador"
              />
              <p className="text-sm">
                Chave:{" "}
                <span className="font-mono" data-testid="totp-key">
                  {manualKey(setup.totpURI)}
                </span>
              </p>
            </div>
          </li>
          <li>
            <BackupCodes codes={setup.backupCodes} />
          </li>
          <li>
            <form onSubmit={onConfirm} className="flex flex-wrap items-end gap-2">
              <div className="flex flex-col gap-1">
                <label htmlFor={`${id}-code`} className="text-sm font-medium">
                  Código que o app mostra agora
                </label>
                <Input
                  id={`${id}-code`}
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  className="w-36 tabular font-mono tracking-widest"
                />
              </div>
              <Button type="submit" disabled={pending}>
                Confirmar e ligar
              </Button>
            </form>
          </li>
        </ol>
        {status}
      </div>
    );
  }

  if (!enabled) {
    return (
      <form onSubmit={onEnable} className="flex flex-col gap-3" data-testid="two-factor-off">
        <p>
          Desligado. Com ele ligado, entrar pede a senha <strong>e</strong> um código de 6 números
          que muda a cada 30 segundos no seu celular.
        </p>
        {passwordField}
        <div>
          <Button type="submit" disabled={pending}>
            Ligar login em duas etapas
          </Button>
        </div>
        {status}
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4" data-testid="two-factor-on">
      <p>
        <strong className="text-fg">Ligado.</strong> Entrar com e-mail e senha pede também o código
        do app.
      </p>
      <form onSubmit={onManage} className="flex flex-col gap-3">
        {passwordField}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" name="action" value="codes" variant="outline" disabled={pending}>
            Gerar novos códigos de recuperação
          </Button>
          <Button
            type="submit"
            name="action"
            value="disable"
            variant="destructive"
            disabled={pending}
          >
            Desligar
          </Button>
        </div>
      </form>
      {newCodes ? <BackupCodes codes={newCodes} /> : null}
      {status}
    </div>
  );
}
