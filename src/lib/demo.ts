/**
 * Contas de demonstração (D38), parte pura: e-mails, senha pública e textos. A criação e o reset ficam em
 * `src/server/demo/demo.ts`. Domínio `.example` (RFC 2606): não existe, então nenhum e-mail real é usado.
 */

/** Pública de propósito: está no README e na tela de entrada. Só abre as contas demo, que têm travas. */
export const DEMO_PASSWORD = "crava-demo-2026";
export const DEMO_USER_EMAIL = "demo@crava.example";
export const DEMO_ADMIN_EMAIL = "admin@crava.example";

export const isDemoEmail = (email: string | null | undefined) => {
  const e = email?.toLowerCase();
  return e === DEMO_USER_EMAIL || e === DEMO_ADMIN_EMAIL;
};

export const isDemoAdminEmail = (email: string | null | undefined) =>
  email?.toLowerCase() === DEMO_ADMIN_EMAIL;

export const DEMO_LOCKED_MESSAGE = "Conta de demonstração: crie a sua conta para mudar isso.";
export const DEMO_ADMIN_MESSAGE = "Admin de demonstração: aqui dá para ver tudo, mas não alterar.";

/** `fulano@site.com` → `f•••@•••`: o admin demo vê a lista sem expor o e-mail de ninguém. */
export function maskEmail(email: string): string {
  if (isDemoEmail(email)) return email;
  return `${email[0] ?? ""}•••@•••`;
}

/** "Maria Souza" → "M•••". */
export const maskName = (name: string) => `${name.trim()[0] ?? ""}•••`;

/** "Nome (e-mail)" para o admin; mascarado para o admin demo, menos nas próprias contas demo. */
export function personLabel(
  p: { name: string; email: string },
  masked: boolean,
  sep: " · " | " " = " ",
): string {
  const hide = masked && !isDemoEmail(p.email);
  const name = hide ? maskName(p.name) : p.name;
  const email = hide ? maskEmail(p.email) : p.email;
  return sep === " " ? `${name} (${email})` : `${name}${sep}${email}`;
}
