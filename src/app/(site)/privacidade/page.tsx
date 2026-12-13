import type { Metadata } from "next";
import { PageHeading } from "@/components/catalog/page-heading";

export const metadata: Metadata = {
  title: "Privacidade | Crava Bet",
  description: "Que dados a Crava Bet guarda, para quê, e como apagar a sua conta.",
};

const REPO = "https://github.com/virjunior/CASA-DE-APOSTAS";

function Section({ title, children }: Readonly<{ title: string; children: React.ReactNode }>) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-xl font-semibold uppercase">{title}</h2>
      <div className="flex flex-col gap-3 leading-relaxed text-fg-muted">{children}</div>
    </section>
  );
}

/** Página estática. Exigida pelo Google para publicar o login com Google (D42). */
export default function Page() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 pt-6 pb-16 sm:px-5">
      <PageHeading title="Privacidade">
        A Crava Bet é uma demonstração de portfólio, com créditos fictícios. Ela guarda só o
        necessário para a sua conta funcionar.
      </PageHeading>

      <Section title="O que guardamos">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-fg">Conta:</strong> nome e e-mail. Entrando com o Google, também
            a foto do perfil que o Google envia. Nada mais da sua conta Google é lido, e as chaves
            de acesso que o Google devolve no login não são guardadas.
          </li>
          <li>
            <strong className="text-fg">Senha:</strong> só para quem cria conta com e-mail, e
            guardada cifrada (nunca em texto).
          </li>
          <li>
            <strong className="text-fg">Sessão:</strong> um cookie para manter você conectado, com o
            endereço IP e o navegador usados ao entrar, para segurança.
          </li>
          <li>
            <strong className="text-fg">Uso do site:</strong> apostas, jogadas do cassino, saldo de
            créditos fictícios, favoritos e limites de jogo responsável.
          </li>
        </ul>
      </Section>

      <Section title="Para que usamos">
        <p>
          Só para o site funcionar: entrar na conta, mostrar seu saldo e seu histórico, aplicar os
          limites que você definir e evitar abuso (como muitas jogadas por minuto).
        </p>
        <p>
          Não vendemos nem compartilhamos dados, não mandamos e-mail de propaganda e não usamos
          rastreadores de anúncio. Os dados ficam no banco do site (Neon) e o site roda na Vercel.
        </p>
      </Section>

      <Section title="Apagar a conta">
        <p>
          Para apagar sua conta e todos os dados ligados a ela, abra um pedido em{" "}
          <a
            href={`${REPO}/issues`}
            className="font-medium text-fg underline underline-offset-4"
            rel="noopener noreferrer"
          >
            github.com/virjunior/CASA-DE-APOSTAS/issues
          </a>{" "}
          sem publicar seu e-mail: combinamos por lá como confirmar que a conta é sua. Como o site é
          uma demonstração, contas paradas também podem ser apagadas sem aviso.
        </p>
      </Section>

      <p className="text-sm text-fg-muted">Atualizada em 13/12/2026.</p>
    </main>
  );
}
