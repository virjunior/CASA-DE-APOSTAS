/** Validação dos formulários de entrada e cadastro, e tradução dos erros do Better Auth. */
import { z } from "zod";

// Sem isto o zod testa `Function("")` no 1º parse e o CSP do site registra violação de eval (D36).
z.config({ jitless: true });

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Confira o e-mail: falta algo no endereço."));

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Digite a senha."),
});

export const signUpSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Digite seu nome, com pelo menos 2 letras.")
    .max(60, "Use até 60 caracteres no nome."),
  email,
  password: z
    .string()
    .min(8, "A senha precisa de pelo menos 8 caracteres.")
    .max(128, "Use até 128 caracteres na senha."),
  adult: z.boolean().refine((v) => v, "Confirme que tem 18 anos ou mais."),
});

export type FieldErrors = Partial<Record<string, string>>;

/** Primeiro erro de cada campo, pronto para exibir. */
export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

/** Mensagem para o erro que volta do Better Auth (código e status HTTP). */
export function authErrorMessage(
  err: { code?: string; status?: number; message?: string } | null | undefined,
): string {
  const code = err?.code ?? "";
  if (err?.status === 429) return "Muitas tentativas seguidas. Espere um minuto e tente de novo.";
  if (code.startsWith("USER_ALREADY_EXISTS"))
    return "Já existe uma conta com este e-mail. Entre com ele.";
  if (code === "INVALID_EMAIL_OR_PASSWORD") return "E-mail ou senha não conferem.";
  if (code === "PASSWORD_TOO_SHORT") return "A senha precisa de pelo menos 8 caracteres.";
  if (code === "PASSWORD_TOO_LONG") return "Use até 128 caracteres na senha.";
  if (code === "ADULT_REQUIRED") return "Confirme que tem 18 anos ou mais.";
  if (code === "INVALID_EMAIL") return "Confira o e-mail: falta algo no endereço.";
  if (code === "INVALID_PASSWORD") return "Senha errada.";
  if (code === "INVALID_CODE") return "Código errado ou vencido. Use o que está no app agora.";
  if (code === "INVALID_BACKUP_CODE") return "Código de recuperação errado ou já usado.";
  if (code === "ACCOUNT_TEMPORARILY_LOCKED")
    return "Muitos códigos errados. A conta fica travada por 15 minutos.";
  if (code === "INVALID_TWO_FACTOR_COOKIE")
    return "A verificação venceu (10 minutos). Entre de novo com e-mail e senha.";
  if (code === "TOTP_ALREADY_ENABLED") return "O login em duas etapas já está ligado.";
  if (code === "DEMO_LOCKED") return err?.message || "Conta demo: isso fica travado.";
  return "Não deu para concluir agora. Tente de novo em instantes.";
}

/** Mensagem para o `?error=` com que o Better Auth devolve um login pelo Google recusado. */
export function oauthErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  if (code === "ADULT_REQUIRED")
    return "Para criar conta com o Google, marque a confirmação de 18 anos abaixo e toque em “Continuar com o Google” de novo.";
  if (code === "access_denied") return "O login com o Google foi cancelado.";
  return "Não deu para entrar com o Google agora. Tente de novo em instantes.";
}
