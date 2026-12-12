import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/catalog/page-heading";
import { MarginCalculator, OddConverter } from "@/components/odds/odds-calculator";

export const metadata: Metadata = {
  title: "Como funcionam as odds | Crava Bet",
  description:
    "O que a odd diz, como ela vira probabilidade, onde está a margem da casa e por que a casa ganha no longo prazo.",
};

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="font-display text-xl font-semibold uppercase">
        {title}
      </h2>
      <div className="flex flex-col gap-3 leading-relaxed text-pretty">{children}</div>
    </section>
  );
}

const Num = ({ children }: { children: React.ReactNode }) => (
  <span className="tabular font-mono font-semibold whitespace-nowrap">{children}</span>
);

/** Página estática: explicação + calculadora (que roda toda no navegador). */
export default function Page() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 pt-6 pb-16 sm:px-5">
      <PageHeading title="Como funcionam as odds">
        A odd é o preço de uma aposta. Entender o que ela diz é o melhor jeito de saber o que você
        está comprando.
      </PageHeading>

      <Section id="o-que-e" title="O que a odd diz">
        <p>
          Aqui as odds são <strong>decimais</strong>: o número já inclui o valor apostado. Uma odd
          de <Num>2,50</Num> com <Num>10</Num> créditos devolve <Num>25</Num> se acertar,{" "}
          <Num>15</Num> de lucro mais os <Num>10</Num> de volta. Errou, perdeu os <Num>10</Num>.
        </p>
        <p>
          A conta do retorno é sempre aposta × odd, arredondada para baixo no centavo. Numa
          múltipla, as odds de cada seleção se multiplicam e todas precisam dar certo.
        </p>
      </Section>

      <Section id="probabilidade" title="Odd é probabilidade disfarçada">
        <p>
          Divida 1 pela odd e você tem a chance que o preço embute: <Num>2,50</Num> → 1 ÷ 2,50 ={" "}
          <Num>40%</Num>. Quanto menor a odd, mais provável a casa acha que é. Odd de{" "}
          <Num>1,20</Num> é favorito claro (<Num>83%</Num>); odd de <Num>10,00</Num> é zebra (
          <Num>10%</Num>).
        </p>
        <p>
          Apostar só faz sentido, do ponto de vista matemático, quando você acha que a chance real é
          maior que a que a odd embute. Na prática, isso é raro e difícil de saber.
        </p>
      </Section>

      <Section id="margem" title="Onde está a margem da casa">
        <p>
          Some as probabilidades de todas as saídas de um mercado e o total passa de 100%. A sobra é
          a <strong>margem</strong>. Um jogo com odds <Num>1,91</Num> e <Num>1,91</Num> (cara ou
          coroa) soma <Num>104,7%</Num>: a casa paga como se cada lado tivesse <Num>52,4%</Num> de
          chance, quando tem <Num>50%</Num>.
        </p>
        <p>
          Na Crava Bet a margem padrão é de <Num>6%</Num>. Ela é a razão pela qual, apostando muito
          por muito tempo, a casa ganha: em média, cada <Num>100</Num> créditos apostados voltam uns{" "}
          <Num>94</Num>. Nenhum sistema de apostas muda essa conta.
        </p>
      </Section>

      <Section id="formatos" title="Outros formatos">
        <p>
          <strong>Fracionária</strong> (comum no Reino Unido) mostra só o lucro sobre a aposta:{" "}
          <Num>3/2</Num> é ganhar 3 para cada 2 apostados, o mesmo que <Num>2,50</Num>.{" "}
          <strong>Americana</strong> (Estados Unidos) usa 100 como base: <Num>+150</Num> é o lucro
          de uma aposta de 100; <Num>−200</Num> é quanto apostar para lucrar 100 (o mesmo que{" "}
          <Num>1,50</Num>).
        </p>
      </Section>

      <section aria-labelledby="calculadora" className="flex flex-col gap-4">
        <h2 id="calculadora" className="font-display text-xl font-semibold uppercase">
          Calculadora
        </h2>
        <OddConverter />
        <MarginCalculator />
      </section>

      <p className="text-sm text-fg-muted">
        Os créditos daqui são fictícios. Se apostar com dinheiro de verdade deixar de ser diversão,
        veja a página de{" "}
        <Link
          href="/jogo-responsavel"
          className="underline underline-offset-4 hover:text-foreground"
        >
          jogo responsável
        </Link>
        .
      </p>
    </main>
  );
}
