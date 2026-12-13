# Crava Bet — casa de apostas DEMO (portfólio)

Contexto do projeto para retomar entre sessões. Regras gerais de comportamento estão no CLAUDE.md global.

**Plano e status das fases:** [docs/PLANO.md](docs/PLANO.md) · **Decisões:** [docs/DECISOES.md](docs/DECISOES.md)  · **Estudo:** [docs/COMO-A-CASA-GANHA.md](docs/COMO-A-CASA-GANHA.md)

## Como trabalhar aqui

- **Uma fase por sessão.** Ler o PLANO.md, achar a próxima fase ⬜, confirmar com o usuário, executar só ela.
- Ao terminar: rodar lint/typecheck/testes, conferir as telas no navegador, commit, marcar a fase ✅ no PLANO.md (data + hash).
- Nunca avançar de fase sem aprovação. Nunca deixar tela quebrada ou mockada sem avisar. `git push` só com OK.
- Decisão nova de arquitetura ou de design → registrar em docs/DECISOES.md.
- Antes de usar API de biblioteca (Next, Prisma, Better Auth, Tailwind, R3F, GSAP...), conferir a doc atual no Context7.

## Regras do domínio

- **Só créditos fictícios.** Nada de pagamento real, nada que imite marca ou layout de casa real.
- Créditos em **centavos (Int)**; odds em **milésimos (Int)**; retorno = `floor(stake × odd / 1000)`. Nunca float em valor.
- Toda mudança de saldo: transação Prisma + `LedgerEntry`.
- Margem da casa padrão 6% (configurável em `Setting`).
- Domínio em `src/server/domain` é TypeScript puro e testado no Vitest (odds, retorno, sistema, cash out, liquidação).
- Simulação ao vivo é função pura de (seed, início, agora) — ver D04.
- Providers externos sempre com fallback para o seed; chaves só em `.env` (nunca no git).

## Stack

Next.js 16 App Router + TS estrito · Tailwind 4 + shadcn/ui (Radix) customizado · PostgreSQL + Prisma 7 (`embedded-postgres` no dev, Neon no deploy — D33) ·
Better Auth · Zod · TanStack Query · SSE · Vitest + Playwright · Vercel · Motion · GSAP/Lenis/R3F só na landing.

## Design (direção Crava Bet)

Fundo `#0B0B0C`, texto `#F2F1EC`, acento `#C6FF3D`, queda `#FF4D3D`, alta `#3DFF9A`. Clash Display + Satoshi + Geist Mono tabular.
AA obrigatório (4,5:1 texto, 3:1 borda/ícone), foco visível, `prefers-reduced-motion` respeitado, mudança de odd com seta além da cor.

## Comandos

`pnpm db:up` (Postgres 17 local em `.pgdata/`, porta 54320; `db:down`, `db:status`) · `pnpm dev` · `pnpm lint` · `pnpm typecheck` · `pnpm test` ·
`pnpm e2e` · `pnpm format` · `pnpm db:migrate` · `pnpm db:seed` · `pnpm db:studio` · `pnpm db:down` · `pnpm db:markets` · `pnpm db:admin <email>` · `pnpm db:roll` (catálogo rolante, D35) · `pnpm db:demo` (contas demo, D38).
Primeira vez: `cp .env.example .env` → `pnpm install` → `pnpm db:up` → `pnpm db:migrate` → `pnpm db:seed`.

## Armadilhas conhecidas

- **Pasta com espaço:** `npx prisma` quebra em "CASA DE APOSTAS". Usar sempre `pnpm exec` ou os scripts.
- **Banco-sombra:** a 2ª migração falha com "relation already exists" sem `SHADOW_DATABASE_URL` (banco `crava_shadow`, criado pelo `db:up`, já no `.env.example`).
- **`pnpm db:up` sobe o banco em segundo plano** com o `pg_ctl`; ele continua rodando depois de fechar o terminal. Desligar com `pnpm db:down`. Log em `.pgdata/server.log`.
- **E2E: importar `test`/`expect` de `./fixtures`**, não de `@playwright/test`: o `goto` de lá espera o streaming acabar (cópias ocultas `div hidden#S:n` quebram o modo estrito). Bilhete: `openSlip` de `helpers.ts`. Jogo com horário controlado: `scripts/e2e-fixture.mts`.
- **`prisma migrate dev` não roda sem terminal interativo:** gerar o SQL com `pnpm exec prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` numa pasta nova de `prisma/migrations/` e aplicar com `pnpm exec prisma migrate deploy`. Depois, reiniciar o `pnpm dev` (ele segura o client velho).
- **Prisma 7 não gera o client no `migrate dev`:** rodar `prisma generate` (já roda no `postinstall`). Client em `src/generated/prisma` (fora do git); importar de `@/generated/prisma/client`.
- **pnpm 12 bloqueia scripts de build:** liberar em `pnpm-workspace.yaml` → `allowBuilds`.
- **`LayoutProps`/`PageProps` vêm do `next typegen`:** por isso o `typecheck` roda o typegen antes do tsc.
- **Next 16.5 com `cacheComponents` ligado** (veio no scaffold); o AGENTS.md manda ler `node_modules/next/dist/docs/` antes de usar API do Next.
- **E2E a frio:** a 1ª execução depois de instalar o Chromium estourou 30 s ao abrir o navegador; nas seguintes, ~10 s.
- **Um servidor de dev por pasta:** o Next 16 recusa um 2º `next dev`. O Playwright usa a porta 3000 e reaproveita o `pnpm dev` aberto.
- **Fontes fora do git (D10):** `pnpm fonts` baixa do Fontshare (já roda no `postinstall`). Sem internet no install, o build quebra.
- **Cor nova:** entra em `src/styles/palette.ts` **e** no `globals.css`; o teste falha se divergirem ou se faltar contraste.
- **Verde-ácido no tema claro some (1,04:1):** para preenchimento que precisa aparecer, usar `primary`; para texto/ícone/barra, `acid-ink`.
- **Prints do Playwright MCP** só podem ser salvos dentro do projeto: vão para `.playwright-mcp/` (no .gitignore).
- **Aviso de peer do ESLint 10** vem de plugins do `eslint-config-next` (react, import, jsx-a11y declaram só até a 9);
  o lint roda limpo. Some quando o Next atualizar esses plugins — conferir com `pnpm peers check` ao subir o
  `eslint-config-next`. Não voltar o ESLint para a 9 só por causa do aviso.
- **`select` do Prisma com spread:** chave repetida depois do `...spread` substitui a de dentro sem erro de tipo (o histórico perdeu `sport` e `rating` assim). Juntar os campos à mão.
- **`sr-only` dentro de faixa rolável:** é `absolute`; sem `relative` no contêiner `overflow-x-auto`, escapa e alarga a página no celular (deslocava o botão fixo do bilhete). Teste "nenhuma página rola para o lado" no catalog.spec.
- **Build da Vercel reaproveita o `node_modules` do cache** e pula o `postinstall`: por isso o `build` roda `prisma generate` e `fetch-fonts` antes do `next build`.
- **Migração no Neon é manual:** o build não roda `migrate`. O `DATABASE_URL` é sensível na Vercel (o `env pull` devolve vazio); pegar no painel do Neon, nunca gravar em arquivo. Comandos no checklist da Fase 17 do PLANO.md.
- **Lighthouse neste PC:** o Kaspersky tira a compressão do HTML até em `localhost` e injeta script; usar
  `--blocked-url-patterns="*kaspersky-labs.com*"` e tratar FCP/LCP do celular como pessimistas (D36). Número limpo: PageSpeed Insights.
