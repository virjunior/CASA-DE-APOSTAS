# PULSO — casa de apostas DEMO (portfólio)

Contexto do projeto para retomar entre sessões. Regras gerais de comportamento estão no CLAUDE.md global.

**Plano e status das fases:** [docs/PLANO.md](docs/PLANO.md) · **Decisões:** [docs/DECISOES.md](docs/DECISOES.md)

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
Next.js App Router + TS estrito · Tailwind + shadcn/ui customizado · PostgreSQL + Prisma (Docker no dev, Neon no deploy) ·
Better Auth · Zod · TanStack Query · SSE · Vitest + Playwright · Vercel · Motion · GSAP/Lenis/R3F só na landing.

## Design (direção PULSO)
Fundo `#0B0B0C`, texto `#F2F1EC`, acento `#C6FF3D`, queda `#FF4D3D`, alta `#3DFF9A`. Clash Display + Satoshi + Geist Mono tabular.
AA obrigatório (4,5:1 texto, 3:1 borda/ícone), foco visível, `prefers-reduced-motion` respeitado, mudança de odd com seta além da cor.

## Comandos
_Definidos na fase 0. Previstos:_ `pnpm dev`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm e2e`,
`docker compose up -d`, `pnpm db:migrate`, `pnpm db:seed`.

## Armadilhas conhecidas
_(preencher conforme aparecerem)_
