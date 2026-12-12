import type { Metadata } from "next";
import { Logo, LogoMark } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { contrastRatio } from "@/lib/contrast";
import { contrastPairs, palette, type ColorToken, type ThemeName } from "@/styles/palette";
import { FormDemo, MarketDemo, MotionDemo, OddStates, TabsDemo } from "./demos";

export const metadata: Metadata = { title: "Design system — Crava Bet" };

const sections = [
  { id: "marca", title: "Marca" },
  { id: "cores", title: "Cores" },
  { id: "tipografia", title: "Tipografia" },
  { id: "espaco", title: "Espaço" },
  { id: "raios", title: "Raios" },
  { id: "sombras", title: "Sombras" },
  { id: "movimento", title: "Movimento" },
  { id: "componentes", title: "Componentes" },
] as const;

const roles: Record<ColorToken, string> = {
  bg: "fundo da página",
  surface: "cartões, campos",
  "surface-2": "realce, menus",
  line: "divisórias",
  "line-strong": "borda de controle",
  fg: "texto",
  "fg-muted": "texto secundário",
  accent: "preenchimento de destaque",
  "on-accent": "texto sobre o acento",
  "accent-ink": "acento como texto, foco",
  primary: "botão principal",
  "on-primary": "texto do botão principal",
  up: "odd subiu, green",
  down: "odd caiu, ao vivo, erro",
};

const surfaces = ["bg", "surface", "surface-2"] as const;
const ratio = (n: number) => n.toFixed(2).replace(".", ",");
const minFor = (token: ColorToken) => contrastPairs.find((p) => p.fg === token)?.min;

function ColorTable({ theme }: { theme: ThemeName }) {
  const colors = palette[theme];
  const pairOnPrimary = contrastRatio(colors["on-primary"], colors.primary);
  const pairOnAccent = contrastRatio(colors["on-accent"], colors.accent);

  return (
    <figure
      className="overflow-hidden rounded-lg border"
      style={{ background: colors.bg, color: colors.fg, borderColor: colors.line }}
    >
      <figcaption className="flex items-baseline justify-between gap-4 px-4 pt-4 pb-2">
        <span className="font-display text-2xl font-semibold uppercase">
          Tema {theme === "dark" ? "escuro" : "claro"}
        </span>
        <span className="text-sm" style={{ color: colors["fg-muted"] }}>
          contraste contra fundo · superfície · superfície 2
        </span>
      </figcaption>
      <div
        className="overflow-x-auto"
        role="region"
        tabIndex={0}
        aria-label={`Tabela de cores do tema ${theme === "dark" ? "escuro" : "claro"}`}
      >
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr style={{ color: colors["fg-muted"] }} className="text-left">
              <th scope="col" className="px-4 py-2 font-medium">
                Token
              </th>
              <th scope="col" className="px-2 py-2 font-medium">
                Hex
              </th>
              <th scope="col" className="px-2 py-2 text-right font-medium">
                Contraste
              </th>
              <th scope="col" className="px-4 py-2 text-right font-medium">
                Mínimo
              </th>
            </tr>
          </thead>
          <tbody>
            {(Object.keys(colors) as ColorToken[]).map((token) => {
              const min = minFor(token);
              return (
                <tr key={token} className="border-t" style={{ borderColor: colors.line }}>
                  <th scope="row" className="px-4 py-2 text-left font-normal">
                    <span className="flex items-center gap-3">
                      <span
                        aria-hidden
                        className="size-6 shrink-0 rounded-sm border"
                        style={{ background: colors[token], borderColor: colors["line-strong"] }}
                      />
                      <span>
                        <span className="tabular font-semibold">{token}</span>
                        <span className="block text-xs" style={{ color: colors["fg-muted"] }}>
                          {roles[token]}
                        </span>
                      </span>
                    </span>
                  </th>
                  <td className="px-2 py-2 tabular">{colors[token]}</td>
                  <td className="px-2 py-2 text-right tabular whitespace-nowrap">
                    {token === "on-primary"
                      ? `${ratio(pairOnPrimary)} no botão`
                      : token === "on-accent"
                        ? `${ratio(pairOnAccent)} no acento`
                        : surfaces
                            .map((s) => ratio(contrastRatio(colors[token], colors[s])))
                            .join("  ")}
                  </td>
                  <td
                    className="px-4 py-2 text-right tabular"
                    style={{ color: colors["fg-muted"] }}
                  >
                    {min ? `${ratio(min)}:1` : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

const displaySizes = [
  { cls: "text-8xl", px: 144 },
  { cls: "text-7xl", px: 96 },
  { cls: "text-6xl", px: 72 },
  { cls: "text-5xl", px: 60 },
  { cls: "text-4xl", px: 48 },
];
const textSizes = [
  { cls: "text-3xl", px: 36 },
  { cls: "text-2xl", px: 24 },
  { cls: "text-xl", px: 21 },
  { cls: "text-lg", px: 18 },
  { cls: "text-base", px: 16 },
  { cls: "text-sm", px: 14 },
  { cls: "text-xs", px: 12 },
];
const spaces = [1, 2, 3, 4, 6, 8, 12, 16, 24];
const radii = [
  { cls: "rounded-xs", px: "2", use: "realce dentro da odd" },
  { cls: "rounded-sm", px: "4", use: "botão de odd" },
  { cls: "rounded-md", px: "8", use: "botão, campo" },
  { cls: "rounded-lg", px: "12", use: "cartão, mercado" },
  { cls: "rounded-xl", px: "20", use: "bilhete (folha inferior)" },
  { cls: "rounded-full", px: "∞", use: "selo, interruptor" },
];
const shadows = [
  { cls: "shadow-raise", use: "cartão sobre o fundo" },
  { cls: "shadow-overlay", use: "folha, menu, diálogo" },
  { cls: "shadow-glow", use: "destaque: aposta ganha, odd turbinada" },
];

function Section({
  id,
  title,
  intro,
  children,
}: {
  id: string;
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titulo`}
      className="scroll-mt-24 border-t border-line py-14 first:border-t-0"
    >
      <h2
        id={`${id}-titulo`}
        className="font-display text-3xl font-semibold break-words uppercase sm:text-4xl"
      >
        {title}
      </h2>
      <p className="mt-3 mb-8 max-w-[62ch] text-fg-muted">{intro}</p>
      {children}
    </section>
  );
}

export default function DesignSystemPage() {
  return (
    <>
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Pular para o conteúdo
      </a>
      <header className="sticky top-0 z-40 border-b border-line bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Logo />
          <div className="flex items-center gap-2">
            <span className="hidden text-sm text-fg-muted sm:inline">Design system</span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="relative overflow-hidden border-b border-line">
        <div
          aria-hidden
          className="absolute inset-0 bg-field-grid [mask-image:linear-gradient(to_bottom,black,transparent)] opacity-60"
        />
        <div className="relative mx-auto max-w-6xl px-5 pt-16 pb-14 sm:pt-24">
          <LogoMark animated title={null} className="size-16 text-fg sm:size-20" />
          <h1 className="mt-6 font-display text-6xl font-semibold uppercase sm:text-8xl">
            CRAVA BET
          </h1>
          <p className="mt-5 max-w-[56ch] text-lg text-fg-muted">
            O sistema de design da Crava Bet, uma casa de apostas de demonstração que usa só
            créditos fictícios. Cores, tipos e componentes desta página são os mesmos do app, e cada
            contraste abaixo é calculado pela fórmula da WCAG e conferido por teste automático.
          </p>
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-10 px-5 lg:grid-cols-[180px_1fr]">
        <nav aria-label="Seções do design system" className="hidden lg:block">
          <ul className="sticky top-24 grid gap-1 py-14 text-sm">
            {sections.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="block rounded-sm px-2 py-1.5 text-fg-muted hover:bg-surface-2 hover:text-fg"
                >
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <main id="conteudo" className="min-w-0">
          <Section
            id="marca"
            title="Marca"
            intro="O batimento cardíaco atravessa o círculo central do campo: a linha do meio-campo vira eletrocardiograma. O círculo fica discreto; o batimento pode ganhar o verde-ácido quando é o destaque da tela."
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex h-40 items-center justify-center rounded-lg border border-line bg-surface">
                <Logo className="scale-150" />
              </div>
              <div className="flex h-40 items-center justify-center rounded-lg border border-line bg-surface">
                <LogoMark className="size-20 text-acid-ink" title="Símbolo Crava Bet" />
              </div>
              <div className="flex h-40 items-center justify-center rounded-lg bg-acid text-on-acid">
                <Logo className="scale-150 text-on-acid" />
              </div>
            </div>
          </Section>

          <Section
            id="cores"
            title="Cores"
            intro="Preto quente de estádio à noite, verde-ácido de holofote. No tema claro o verde não passa como texto (1,04:1 sobre o fundo), então o acento escurece e o botão principal inverte para preto com texto verde."
          >
            <div className="grid gap-6">
              <ColorTable theme="dark" />
              <ColorTable theme="light" />
            </div>
          </Section>

          <Section
            id="tipografia"
            title="Tipografia"
            intro="Clash Display em caixa alta para títulos e números grandes; Satoshi para todo o texto corrido; Geist Mono com algarismos tabulares para odds e valores, que assim não pulam de largura quando mudam."
          >
            <div className="grid gap-3">
              {displaySizes.map((s) => (
                <div key={s.cls} className="flex items-baseline gap-6 overflow-hidden">
                  <span className="w-20 shrink-0 tabular text-sm text-fg-muted">{s.px}px</span>
                  <span
                    className={`${s.cls} font-display font-semibold whitespace-nowrap uppercase`}
                  >
                    Virada
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-10 grid gap-3">
              {textSizes.map((s) => (
                <div key={s.cls} className="flex items-baseline gap-6">
                  <span className="w-20 shrink-0 tabular text-sm text-fg-muted">{s.px}px</span>
                  <span className={s.cls}>
                    Escolha o resultado e confira o retorno antes de apostar.
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-10 flex flex-wrap items-baseline gap-x-10 gap-y-4">
              <span className="tabular text-4xl">2,15 · 11,00 · 1,909</span>
              <span className="tabular text-2xl">1.000,00 créditos</span>
            </div>
          </Section>

          <Section
            id="espaco"
            title="Espaço"
            intro="Base de 4 px, a mesma escala do Tailwind. Dentro de um mercado o ritmo é 8 px; entre blocos, 24 ou 32 px."
          >
            <ul className="grid gap-2">
              {spaces.map((n) => (
                <li key={n} className="flex items-center gap-4">
                  <span className="w-24 shrink-0 tabular text-sm text-fg-muted">
                    {n} · {n * 4}px
                  </span>
                  <span className="h-3 rounded-xs bg-acid-ink" style={{ width: n * 4 }} />
                </li>
              ))}
            </ul>
          </Section>

          <Section
            id="raios"
            title="Raios"
            intro="O raio cresce com o tamanho e a importância da peça: a odd é quase reta, o bilhete é a peça mais arredondada."
          >
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {radii.map((r) => (
                <div key={r.cls} className="grid gap-2 text-sm">
                  <span className={`h-20 border border-line-strong bg-surface ${r.cls}`} />
                  <span className="tabular font-semibold">{r.px} px</span>
                  <span className="text-fg-muted">{r.use}</span>
                </div>
              ))}
            </div>
          </Section>

          <Section
            id="sombras"
            title="Sombras"
            intro="No escuro a sombra quase não aparece; a elevação vem de uma luz de 1 px na borda de cima. O brilho verde é reservado para momentos de vitória."
          >
            <div className="grid gap-6 sm:grid-cols-3">
              {shadows.map((s) => (
                <div key={s.cls} className="grid gap-3 text-sm">
                  <span className={`h-28 rounded-lg border border-line bg-surface ${s.cls}`} />
                  <span className="tabular font-semibold">{s.cls}</span>
                  <span className="text-fg-muted">{s.use}</span>
                </div>
              ))}
            </div>
          </Section>

          <Section
            id="movimento"
            title="Movimento"
            intro="Três curvas e três durações (120, 200 e 320 ms). Na área de apostas o movimento só responde a uma ação; com redução de movimento ligada no sistema, tudo vira troca instantânea."
          >
            <MotionDemo />
          </Section>

          <Section
            id="componentes"
            title="Componentes"
            intro="Base do shadcn/ui ajustada aos tokens: alvo de toque de 44 px, anel de foco opaco e mudança de odd sempre com seta, além da cor."
          >
            <div className="grid gap-12">
              <div className="grid gap-4">
                <h3 className="text-xl font-semibold">Odds</h3>
                <MarketDemo />
                <OddStates />
              </div>

              <div className="grid gap-4">
                <h3 className="text-xl font-semibold">Botões</h3>
                <div className="flex flex-wrap items-center gap-3">
                  <Button>Fazer aposta</Button>
                  <Button variant="secondary">Ver mercados</Button>
                  <Button variant="outline">Limpar bilhete</Button>
                  <Button variant="ghost">Cancelar</Button>
                  <Button variant="destructive">Encerrar sessão</Button>
                  <Button variant="link">Como funcionam as odds</Button>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button size="sm">Pequeno</Button>
                  <Button>Padrão</Button>
                  <Button size="lg">Grande</Button>
                  <Button disabled>Indisponível</Button>
                </div>
              </div>

              <div className="grid gap-4">
                <h3 className="text-xl font-semibold">Selos</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="live">
                    <span
                      aria-hidden
                      className="size-1.5 rounded-full bg-down motion-safe:animate-pulse"
                    />
                    Ao vivo
                  </Badge>
                  <Badge variant="won">Ganhou</Badge>
                  <Badge variant="lost">Perdeu</Badge>
                  <Badge variant="secondary">Cash out</Badge>
                  <Badge variant="outline">Anulada</Badge>
                  <Badge>Novo</Badge>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="grid content-start gap-4">
                  <h3 className="text-xl font-semibold">Campo</h3>
                  <FormDemo />
                </div>
                <div className="grid content-start gap-4">
                  <h3 className="text-xl font-semibold">Abas</h3>
                  <TabsDemo />
                </div>
              </div>

              <div className="grid gap-4">
                <h3 className="text-xl font-semibold">Carregando</h3>
                <div
                  className="grid grid-cols-3 gap-2"
                  role="status"
                  aria-busy="true"
                  aria-label="Carregando mercado"
                >
                  <Skeleton className="h-12 rounded-sm" />
                  <Skeleton className="h-12 rounded-sm" />
                  <Skeleton className="h-12 rounded-sm" />
                </div>
              </div>
            </div>
          </Section>
        </main>
      </div>

      <footer className="border-t border-line">
        <p className="mx-auto max-w-6xl px-5 py-8 text-sm text-fg-muted">
          Demo de portfólio. Créditos fictícios, sem valor real.
        </p>
      </footer>
    </>
  );
}
