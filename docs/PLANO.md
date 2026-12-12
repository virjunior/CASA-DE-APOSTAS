# PLANO — Crava Bet, casa de apostas DEMO (portfólio)

Plataforma de apostas esportivas completa e funcional **só com créditos fictícios**, como peça de portfólio.
Visual autoral nível Awwwards na landing; área de apostas rápida, clara e acessível.

**Forma de trabalho:** uma fase por sessão → implementar, rodar, testar, commit, marcar aqui como concluída, parar.
Nunca avançar de fase sem aprovação. Nunca deixar tela quebrada ou mockada sem avisar. `git push` sempre com OK.

Decisões e o motivo de cada uma: [DECISOES.md](DECISOES.md).

---

## Status das fases

| # | Fase | Pronto quando | Status |
|---|---|---|---|
| 0 | **Fundação:** Next (TS strict), Tailwind, shadcn, ESLint/Prettier, Vitest, Playwright, Postgres local (`prisma dev`, D09), Prisma, `.env.example`, gitleaks ok | `dev`, `test`, `e2e` (1 smoke) e `db:migrate` rodam limpos | ✅ 11/12/2026 · d9bbb71 |
| 1 | **Marca + design system:** logo SVG, tokens, fontes, tema escuro/claro, `/design-system` | página mostra cores, tipos, espaços, raios, sombras, easing, componentes base; contraste medido e anotado | ✅ 11/12/2026 · 7dc787d |
| 2 | **Schema completo + seed rico + motor de odds** (prob→margem→odd, remoção de margem) | `db:seed` cria todos os esportes/ligas; testes do motor passam | ✅ 11/12/2026 · 5960f25 |
| 3 | **Auth** (e-mail/senha + Google, Better Auth) + carteira 1.000 créditos + ledger + banner demo | cadastro→login→saldo 1.000; teste de transação de carteira | ✅ 11/12/2026 · 705d50f |
| 4 | **Navegação e catálogo:** shell mobile-first (tab bar), esportes, ligas, página do evento com mercados, skeletons, favoritos, estados vazios | todas as telas com dado do seed, sem mock | ✅ 11/12/2026 · 036bb75 |
| 5 | **Bilhete:** simples, múltipla, sistema; bottom sheet; aviso de odd alterada; aposta transacional | testes de retorno/sistema; E2E colocar múltipla | ✅ 11/12/2026 · 04283fe |
| 6 | **Liquidação** + histórico com filtros + extrato | testes de liquidação (incl. asiático meio-green/meio-red, void) | ✅ 11/12/2026 · 93615c6 |
| 7 | **Ao vivo:** simulador minuto a minuto, SSE, placar/odds em tempo real, suspensão após evento | jogo simulado roda; mercado suspende após gol; reconexão sem perda | ✅ 11/12/2026 `6417020` |
| 8 | **Cash out** parcial e total | testes de valor justo de cash out; E2E | ✅ 11/12/2026 `83336fb` |
| 9 | **Mercados avançados + bet builder** (correlação tratada) | asiático, placar exato, escanteios, cartões, jogador, método MMA | ✅ 11/12/2026 `2701b60` |
| 10 | **Providers reais** (The Odds API, API-Football) + cache TTL + cron + fallback + orçamento de cota | sem chave → seed; com chave → dados reais; cota registrada | ✅ 11/12/2026 `da96eca` |
| 11 | **Cavalos:** The Racing API, tela de páreo, vencedor/placê/exata/trifeta, corrida animada | páreo simulado liquida exata/trifeta corretamente | ✅ 11/12/2026 `b3b0f19` |
| 12 | **Jogo responsável + notificações** | limites bloqueiam aposta; autoexclusão bloqueia a área de apostas | ✅ 11/12/2026 `531dcf5` |
| 13 | **Admin:** dashboard (volume, GGR, payout, margem real×teórica, gráficos), gestão, risco, auditoria | ações de admin geram AuditLog | ✅ 11/12/2026 `1e7f799` |
| 14 | **Conteúdo:** "Como funcionam as odds" + calculadora; estatísticas (forma, H2H, tabela) | calculadora testada | ✅ 11/12/2026 `7ce4027` |
| 15 | **Landing premium:** preloader, R3F, Lenis, GSAP/SplitText, cursor magnético, transições | Lighthouse ≥ 90 na landing; reduced-motion ok | ✅ 11/12/2026 `fd93700` |
| 16 | **Qualidade:** E2E completo (cadastro→múltipla→ao vivo→cash out→liquidação→extrato), rate limit, revisão a11y/segurança, caixa de ferramentas de teste | tudo verde, achados corrigidos | 🟨 em andamento (ver "Fase 16: onde parou") |
| 17 | **Deploy** (Neon + Vercel) + README com prints, GIF, diagrama; usuários demo e admin | link público funcionando | ⬜ |

Legenda: ⬜ a fazer · 🟨 em andamento · ✅ concluída (com data e hash do commit)

**Verificação de toda fase:** `pnpm lint && pnpm typecheck && pnpm test` + `pnpm e2e` quando houver fluxo; conferir as
telas no navegador embutido. Fases 15–17: Lighthouse e 3 revisões em paralelo (lógica, segurança, acessibilidade).

---

## Arquitetura

```mermaid
flowchart LR
  subgraph Cliente
    L[Landing/institucional<br/>R3F · GSAP · Lenis]
    A[Área de apostas<br/>Motion · TanStack Query]
    AD[Admin]
  end
  subgraph Next[Next.js App Router - Vercel]
    RSC[Server Components]
    SA[Server Actions / Route Handlers<br/>Zod + rate limit]
    SSE[/api/live/stream SSE/]
    CRON[/api/cron/* protegido por segredo/]
    subgraph Dominio[src/server/domain]
      ODDS[Motor de odds<br/>prob → margem → odd]
      BET[Bilhete · liquidação · cash out]
      SIM[Simulador ao vivo<br/>determinístico por seed+tempo]
      WAL[Carteira / ledger]
    end
    subgraph Providers[src/server/providers]
      P1[TheOddsApi]
      P2[ApiFootball]
      P3[RacingApi]
      P0[SeedProvider fallback]
    end
  end
  DB[(PostgreSQL<br/>Docker dev / Neon prod)]
  EXT[(APIs externas)]
  A --> RSC & SA & SSE
  AD --> SA
  SA --> Dominio --> DB
  SSE --> SIM
  CRON --> Providers --> EXT
  Providers --> DB
```

Decisões que moldam tudo:
- **Simulação ao vivo é função pura de (seed, horário de início, agora).** Sem processo rodando 24h (Vercel é serverless):
  qualquer requisição reconstrói o estado do jogo no minuto atual. SSE envia deltas a cada ~2 s; ao reconectar, nada se perde.
  Liquidação acontece "preguiçosa" (ao ler) + cron.
- **Atualização de APIs por TTL sob demanda** (stale-while-revalidate gravado no banco, com orçamento de cota por provider),
  mais o cron diário da Vercel. Sem chave ou sem cota → `SeedProvider` automaticamente.
- **Dinheiro:** créditos em centavos (`Int`). **Odds** como inteiro ×1000 (`2.150` → `2150`). Retorno = `floor(stake × odd / 1000)`.
  Toda mutação de saldo é uma transação Prisma que grava `LedgerEntry` (saldo derivável e auditável).
- **Odd faltando:** motor próprio — probabilidade → margem da casa configurável (padrão 6%) → odd.
- Domínio em TypeScript puro, sem dependência de Next — testável no Vitest.

## Stack
Next.js (App Router) + TypeScript estrito · Tailwind + shadcn/ui customizado · PostgreSQL + Prisma (Docker no dev, Neon no deploy) ·
**Better Auth** (e-mail/senha + Google) · Zod · TanStack Query · SSE · Vitest + Playwright · Vercel ·
Motion (área logada) · GSAP + ScrollTrigger + SplitText, Lenis, React Three Fiber + drei (landing, sob demanda) · Lottie (vitória, carregamento).

## Modelo de dados (esboço — detalhado na fase 2)
- **Auth:** `User` (role USER|ADMIN) + tabelas geradas pelo Better Auth (adapter Prisma)
- **Carteira:** `Wallet` (userId, balanceCents), `LedgerEntry` (walletId, type DEPOSIT_DEMO|STAKE|PAYOUT|CASHOUT|REFUND|ADJUST, amountCents, balanceAfter, refType, refId)
- **Catálogo:** `Sport`, `Competition` (sportId, country, tier), `Participant` (time/atleta/cavalo/jóquei, kind), `Event` (competitionId, startsAt, status SCHEDULED|LIVE|FINISHED|CANCELLED, externalIds Json, simSeed), `EventParticipant` (role HOME|AWAY|RUNNER, number)
- **Mercados:** `Market` (eventId, type enum, line Decimal?, playerId?, status OPEN|SUSPENDED|SETTLED|VOID, source PROVIDER|ENGINE), `Selection` (marketId, label, oddMilli, probability, result WIN|LOSE|VOID|HALF_WIN|HALF_LOSE|PENDING), `OddsHistory`
- **Ao vivo:** `LiveIncident` (eventId, minute, type GOAL|CARD|CORNER|..., data) — cache do que o simulador gerou
- **Estatísticas:** `Standing`; forma e confronto direto a partir de `Event` finalizados
- **Cavalos:** `Race` (Event de kind RACE), `RaceRunner` (cavalo, jóquei, treinador, pesoKg, forma, número)
- **Apostas:** `Bet` (userId, kind SINGLE|MULTIPLE|SYSTEM|BUILDER, systemSpec "2/3", stakeCents, potentialReturnCents, status OPEN|WON|LOST|VOID|CASHED_OUT|PARTIAL_CASHED), `BetLeg` (betId, selectionId, oddMilliAtPlacement, result), `CashOut` (betId, amountCents, fraction)
- **Usuário:** `Favorite`, `Notification`, `ResponsibleSettings` (limites de depósito/perda/aposta, sessão, selfExcludedUntil)
- **Operação:** `AuditLog` (actorId, action, entity, before/after Json), `ProviderSync` (provider, resource, fetchedAt, ttl, quotaUsed), `Setting` (margem padrão 6% etc.)

## Estrutura de pastas
```
src/
  app/
    (marketing)/        landing, como-funcionam-as-odds, jogo-responsavel, sobre   ← efeitos premium
    (app)/              área logada: esportes/[sport]/[competition], evento/[id], ao-vivo, cavalos/[race], bilhetes, carteira, perfil
    (admin)/admin/      dashboard, eventos, mercados, usuarios, risco, auditoria
    design-system/
    api/                live/stream, cron/*, auth/*
  components/
    ui/                 shadcn customizado
    brand/              logo SVG, preloader
    bet/                OddButton, BetSlip, BottomSheet...
    fx/                 Scene3D, Cursor, SmoothScroll, SplitReveal (todos dynamic import)
  server/
    domain/             odds/, betting/, settlement/, cashout/, simulation/, wallet/   (TS puro + testes)
    providers/          types.ts (interface única), the-odds-api/, api-football/, racing-api/, seed/
    db/                 prisma client
  lib/                  zod schemas, format, rate-limit
  styles/tokens.css     design tokens
prisma/                 schema.prisma, seed.ts, migrations
tests/e2e/              Playwright
docs/                   PLANO.md, DECISOES.md
docker-compose.yml, .env.example, CLAUDE.md, README.md
```

---

## Direção de arte: Crava Bet — Noite de estádio
- **Marca Crava Bet** (conferir na fase 1 se não colide com casa real); logo SVG: batimento cardíaco que vira linha de campo.
- **Paleta (escuro):** fundo `#0B0B0C`, superfícies `#151517` / `#1E1E21`, texto `#F2F1EC`, acento `#C6FF3D` (verde-ácido),
  queda de odd `#FF4D3D`, alta de odd `#3DFF9A`. Tema claro opcional derivado (acento escurecido para passar 4,5:1).
- **Tipografia:** Clash Display (display, gigante, caixa alta cortada) · Satoshi (texto) · Geist Mono tabular (odds e valores).
- **Sensação:** túnel do estádio, holofote varrendo, grão de TV, grid de linhas de campo.
- **3D:** partículas formando um gramado que pulsa com o mouse e vira placar no scroll; versão leve/2D no celular.

### O que aproveitar das referências
- **Linear** — densidade sem ruído, hierarquia por peso tipográfico; atalhos de teclado na área de apostas.
- **Vercel** — grid visível, bordas de 1px, mono para dados.
- **Stripe** — gradiente de malha vivo, contido aos heróis.
- **Raycast** — glass + brilho de borda em cards de destaque.
- **Arc** — personalidade e micro-humor nos estados vazios.
- **Awwwards / FWA / Godly / CSS Design Awards / Land-book** — preloader, transições de máscara, tipografia gigante revelada por linha.
- **Mobbin** — bilhete em bottom sheet, tab bar inferior, swipe para remover seleção.

### Separação de efeitos
- **Landing e institucionais:** preloader (≤ ~2 s, só na 1ª visita), fundo 3D, cursor magnético, Lenis, GSAP/SplitText, transições de cortina.
- **Área de apostas:** só Motion — odd pisca + seta ▲▼, bilhete com entrada animada, confete leve no green, skeletons, estados vazios ilustrados.
  Nada de preloader, cursor custom ou scroll suave.

### Regras fixas de acessibilidade e performance
- Contraste AA calculado na fase 1 (texto 4,5:1; borda/ícone 3:1), nos dois temas.
- Mudança de odd nunca só por cor (seta junto).
- `prefers-reduced-motion` desliga 3D, Lenis, cursor e preloader.
- Foco visível com anel do acento; caminho de teclado em toda a área de apostas.
- 3D, GSAP e preloader por dynamic import; Lighthouse 90+.
- Banner discreto: "Demo de portfólio — créditos fictícios, sem valor real".

---

## Custos (tudo grátis no volume de demo)
| Item | Escolha | Limite grátis | Atenção |
|---|---|---|---|
| Banco (deploy) | **Neon free** | 1 GB por projeto, 100 CU-h/mês por projeto, 5 GB de saída (conferido em 12/12/2026) | dorme após 5 min sem uso (~1 s para acordar); sem cobrança extra, grava falha ao passar de 1 GB. Supabase free: 2 projetos, pausa após 1 semana parado |
| Hospedagem | Vercel Hobby | portfólio = não comercial; 1 mi de invocações/mês (a doc antiga diz 100 mil: conferir no painel) | cron só 1×/dia no Hobby (por isso TTL sob demanda); passou do limite, pausa até virar o mês, sem cobrança |
| ~~Cloudflare Workers free~~ | descartado | 10 ms de CPU por pedido, worker de até 3 MiB | `/esportes/futebol` gasta ~550 ms de CPU por render (D29): não cabe |
| ~~Render / Railway~~ | descartados | Render dorme (~1 min para acordar) e o Postgres grátis expira; Railway não tem plano grátis | |
| Odds reais | The Odds API Starter | 500 créditos/mês (~16 chamadas/dia) | 1 crédito por região × mercado |
| Jogos/placares | API-Football free | ~100 req/dia (conferir na fase 10) | |
| Cavalos | The Racing API free | racecards (conferir escopo na fase 11) | |
| Fontes | Fontshare (Clash, Satoshi) + Geist | grátis, uso comercial | |
| GSAP + SplitText | grátis desde 2025 | | conferir licença na fase 15 |

Custo previsto: **R$ 0/mês**, sem cartão. Domínio próprio é opcional. Que a demo cabe com folga é **estimativa**: medir no
painel da Vercel e do Neon depois do deploy. Se um dia tiver anúncio ou dinheiro de verdade, o Hobby deixa de valer.

## Fase 17: checklist de deploy (grátis)

Antes de abrir o link:
- `BETTER_AUTH_URL` e `trustedOrigins` com a URL pública; `BETTER_AUTH_SECRET` novo, só nas variáveis da Vercel.
- `DATABASE_URL` do Neon com pooler; rodar `prisma migrate deploy` e o seed de demo.
- Conferir se a liquidação depende de cron mais frequente que 1×/dia (pelo D04 o ao vivo é calculado na hora).
- Cadastro pelo Google: ligar só com a checagem de +18 (hoje o hook só cobre e-mail/senha, D28).
- `pnpm audit` nas dependências.
- No site publicado: HTTPS, cabeçalhos/CSP, rate limit de produção e Lighthouse (localhost dá falso "sem HTTPS").
- Aviso "só créditos fictícios" visível em toda tela; nenhum caminho de compra de crédito ou troca por prêmio
  (fora da Lei 14.790/2023 por não ter dinheiro real).

## Fase 16: onde parou (12/12/2026)

Feito: 3 revisões (lógica, segurança, a11y) e todos os achados delas: cash out (D27, `35d795d`), segurança e corridas
de saldo (D28, `722ca2d`), acessibilidade e limite de sessão por atividade (D29). Lint, typecheck, unit (285) e E2E
(98 ok, 2 pulados) verdes.

Falta:
- E2E da jornada completa (cadastro → múltipla → ao vivo → cash out → liquidação → extrato).
- Lighthouse. Começar por `/esportes/futebol`: 385 KB de HTML e ~0,55 s de CPU por render (D29).
- Catálogo rolante para o banco de dev não envelhecer; erro 08P01 de prepared statement.
- `pnpm audit` e checagem de +18 no cadastro pelo Google (podem sair já aqui; senão, ficam no checklist da fase 17).
- Conferir as telas no navegador.
