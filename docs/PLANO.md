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
| 0 | **Fundação:** Next (TS strict), Tailwind, shadcn, ESLint/Prettier, Vitest, Playwright, Postgres local (`prisma dev`, D09; hoje `embedded-postgres`, D33), Prisma, `.env.example`, gitleaks ok | `dev`, `test`, `e2e` (1 smoke) e `db:migrate` rodam limpos | ✅ 11/12/2026 · d9bbb71 |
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
| 16 | **Qualidade:** E2E completo (cadastro→múltipla→ao vivo→cash out→liquidação→extrato), rate limit, revisão a11y/segurança, caixa de ferramentas de teste | tudo verde, achados corrigidos | ✅ 13/12/2026 · 6e26580 (ver "Fase 16: onde parou"; PageSpeed e #418 dos robôs em D44) |
| 16b | **Central de jogos:** carrossel de destaques com odds e fundo interativo, chips de esporte, odds horizontais, abas Ao vivo/Próximos, logado cai direto na central (ver "Fase 16b") | telas aprovadas no navegador; E2E e contraste AA verdes | ✅ 12/12/2026 · 1f16c4b |
| 16c | **Cassino:** roleta, blackjack, crash, mines (slot depois), sorteio no servidor com provably fair, mesmos limites de jogo responsável (ver "Fase 16c") | RTP testado no Vitest; limites bloqueiam o cassino; telas aprovadas | ✅ 12/12/2026 · 641e56b (roleta, blackjack, crash, mines, GGR/RTP no admin, margem no `Setting`; D31, D32, D37). Caça-níquel em 12/12/2026 (D39); plinko, som e vitrine em 12/12/2026 (D41) |
| 17 | **Deploy** (Neon + Vercel) + README com prints, GIF, diagrama; usuários demo e admin | link público funcionando | ✅ 13/12/2026 · 6e26580: no ar em https://crava-bet.vercel.app desde 12/12/2026 (`140fd41`); README e contas demo (D38); todas as migrações no Neon; login com Google e +18 (D42, D43); rate limit e PageSpeed conferidos no site (D44) |
| 18 | **Risco ativo:** resultado líquido da casa por desfecho de cada mercado (não só a exposição bruta que o /admin/risco já mostra); odd que se move sozinha quando o dinheiro pesa de um lado (dentro de um teto, D04 continua valendo); limite de aposta por mercado e por apostador, com "perfil" que reduz o limite de quem ganha muito; atraso de aceite no ao vivo | domínio no Vitest (movimento de odd, limites); painel no admin aprovado | ✅ 13/12/2026 · 56cd231 (D45; migração no Neon pendente, ver "Migrações pendentes no Neon") |
| 19 | **Depósito e saque simulados:** Pix fictício (QR e copia-e-cola de mentira, aviso de demonstração), confirmação por webhook assinado (HMAC) e idempotente, saque em fila com aprovação no admin e conciliação; só créditos fictícios, nada de gateway real | webhook repetido não credita duas vezes (teste); fila de saque com AuditLog | ✅ 13/12/2026 · 34829c2 (D46; migração no Neon pendente, ver "Migrações pendentes no Neon") |
| 20 | **Login em duas etapas** (plugin `twoFactor` do Better Auth: app autenticador + códigos de recuperação) | E2E do cadastro com 2FA | ✅ 13/12/2026 · 2a9dee5 (D47; migração no Neon pendente, ver "Migrações pendentes no Neon") |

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

## Fase 16b: central de jogos (planejada em 12/12/2026)

Pedido: o jeito de navegar de casa grande (referência vista: Betano), sem perder o fundo de pontos interativo da landing.
Só **padrões comuns do setor**, no visual Crava: nada de laranja, logo, layout copiado ou banner de bônus/cashback
(regra do domínio + jogo responsável). Cassino entra, mas na sua própria fase (16c); aqui só fica a porta de entrada
(aba "Cassino" no menu e chip na faixa de esportes).

| Padrão | Como fica no Crava Bet |
|---|---|
| Faixa de jogos em destaque com odds no card | Carrossel de 4–6 jogos, odds clicáveis direto para o bilhete, setas + arraste no celular; fundo de pontos que reage ao mouse no lugar de foto |
| Faixa de esportes com ícones | Chips com ícone, rolagem lateral, ativo em verde-ácido |
| Odd com rótulo e valor na mesma linha | Botão mais largo, `1 / X / 2` à esquerda, valor à direita, seta de alta/queda mantida |
| Coluna de data | Coluna fixa dia/hora; liga embaixo dos times |
| Ao vivo / Próximos | Duas abas no topo da lista |
| Menu lateral | Ícones nos esportes; competições favoritas no topo |

Onde: `/esportes` e `/esportes/[sport]`; landing continua de apresentação; logado vai direto para a central.
Ordem sugerida: primeiro só o carrossel com o fundo interativo para aprovar o estilo, depois o resto.
Cuidados: AA nos dois temas, foco visível no carrossel, `prefers-reduced-motion` desliga o fundo, sem rolagem lateral
na página (teste do catalog.spec). Estimativa (não medida): 3–4 h.

## Fase 16c: cassino (pedido em 12/12/2026)

Jogos de cassino com os mesmos créditos fictícios. **Só gêneros clássicos com arte e nome próprios**: nada que recrie
jogo de marca (nome, personagens, arte, som).

| Jogo | Por que entra |
|---|---|
| Roleta europeia (um zero) | clássico, mostra probabilidade exata (margem 2,7%) |
| Blackjack | decisão do jogador (pedir/parar/dobrar), regras de mesa claras |
| Crash | multiplicador subindo ao vivo, casa com o SSE que já existe |
| Mines | grade simples, odd cresce a cada casa aberta |
| Slot próprio | ✅ caça-níquel de 3 rolos com ícones do Lucide (D39) |
| Plinko | ✅ 8/12/16 linhas, 3 riscos, RTP 98,5–99% por mesa (D41) |

Regras:
- Resultado **sempre sorteado no servidor** (`crypto`), nunca no navegador; **provably fair**: hash da semente antes,
  semente revelada depois, para o jogador conferir.
- Lógica e pagamento de cada jogo em `src/server/domain` (TS puro, Vitest), com RTP/margem por jogo em `Setting`.
  Teste estatístico do RTP (muitas rodadas simuladas) além dos testes de regra.
- Saldo: transação Prisma + `LedgerEntry` (aposta e prêmio), centavos Int, como nas apostas esportivas.
- Jogo responsável vale igual: limites de perda/sessão, autoexclusão e pausa bloqueiam o cassino; sem giro automático
  sem limite; nada de "quase ganhou" fabricado; tempo de sessão visível.
- Admin: GGR e RTP real × teórico por jogo.
- Antes de escrever: procurar base pronta grátis (motor de cartas/roleta, lib de provably fair) e trazer 2–3 opções.

Ordem sugerida: Roleta → Blackjack → Crash → Mines → Slot. Estimativa (não medida): 6–10 h, dá para dividir em duas
sessões.

## Fase 17: checklist de deploy (grátis)

No ar desde 12/12/2026: Vercel Hobby (projeto `crava-bet`, funções em `gru1`, GitHub ligado: push na `main` publica)
+ Neon Free (`crava-bet`, sa-east-1, 9 migrações e seed aplicados). Deploy pela CLI exige o `.vercelignore` (ela não lê
o `.gitignore`).

- [x] `BETTER_AUTH_URL` com a URL pública; `BETTER_AUTH_SECRET` e `CRON_SECRET` novos, só nas variáveis da Vercel.
- [x] `DATABASE_URL` do Neon com pooler; `prisma migrate deploy` e seed (com `SHADOW_DATABASE_URL=` vazia).
- [x] Migrações do cassino aplicadas no Neon pelo usuário (12/12/2026); roleta, blackjack, crash e mines conferidos
  no site publicado. Providers reais ligados (chaves só na Vercel): Premier League chegando pela The Odds API.
- [x] Migrações do caça-níquel e do plinko aplicadas no Neon pelo usuário (12/12/2026) pelo **SQL Editor** do site do
  Neon (mais simples que a string de conexão no PowerShell): `ALTER TYPE ... ADD VALUE IF NOT EXISTS` + `INSERT` em
  `_prisma_migrations` com o SHA-256 do `migration.sql` (`Get-FileHash`), para o `migrate deploy` não repetir.
- [x] Liquidação: roda ao abrir Apostas/Extrato + cron diário (`/api/cron/sync`); 1×/dia basta.
- [x] Jogos de fornecedor (Aviator, Fortune Tiger, ao vivo): fora do projeto, motivo em D40.
- [x] Cadastro pelo Google: no ar e conferido no site em 13/12/2026 com o Playwright (sem a caixa: erro na tela; pelo /entrar sem conta: servidor recusa e volta ao /cadastro com aviso; com a caixa: conta criada com 1.000 créditos). Passos 1–4 feitos em 13/12/2026 (Branding salvo, app publicado, cliente "Crava Bet Web" criado, `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` na Vercel só em Production). Checagem de +18 feita (D42). **Histórico
  (12/12/2026):** no Google Cloud o usuário criou o projeto e a tela de consentimento (Externo, status "Testando").
  O "Publicar app" pede página inicial + Política de Privacidade: a página `/privacidade` foi criada (`75d13af`),
  e só vale depois do push. Próximos passos:
  1. Google Auth Platform → **Branding**: página inicial `https://crava-bet.vercel.app`, privacidade
     `https://crava-bet.vercel.app/privacidade`, domínio autorizado `crava-bet.vercel.app` → Salvar.
  2. **Público-alvo** → Publicar app.
  3. **Clientes** → Criar cliente → Aplicativo da Web. Origens `https://crava-bet.vercel.app` e `http://localhost:3000`;
     redirecionamento `https://crava-bet.vercel.app/api/auth/callback/google` e
     `http://localhost:3000/api/auth/callback/google`.
  4. Vercel → Settings → Environment Variables: `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` (Sensitive) → Redeploy.
  5. Do nosso lado: checagem de +18 no primeiro acesso pelo Google, antes de abrir a carteira.
  O usuário quer que o Claude faça os passos 1–4 no navegador: abrir conversa nova com o Claude in Chrome ligado.
- [x] `pnpm audit --prod`: nenhuma vulnerabilidade (12/12/2026).
- [x] No site publicado: HTTPS, HSTS e CSP ok; cron sem segredo dá 401; cadastro/sessão ok.
- [x] Rate limit de produção (13/12/2026): login 3 tentativas a cada 10 s (4ª e 5ª deram 429); cadastro 5 por hora
  (6ª deu 429). PageSpeed Insights no celular: 99–100 de desempenho, 100 de acessibilidade (D44).
- [x] Aviso "só créditos fictícios" visível em toda tela; nenhum caminho de compra de crédito ou troca por prêmio
  (fora da Lei 14.790/2023 por não ter dinheiro real).
- [x] Repositório pronto para ficar público: histórico sem segredo, `LICENSE` com todos os direitos reservados.
- [x] Catálogo rolante (D35): o cron diário cria 7 dias à frente e limpa o antigo sem aposta. Em produção começa
  no primeiro cron depois do deploy.
- [x] Contas demo (D38): jogador e admin só leitura, um clique na tela de entrar. Em produção aparecem no primeiro
  cron depois do deploy; para não esperar, rodar `pnpm db:demo` com o `DATABASE_URL` do Neon (mesmo jeito das
  migrações acima).
- [x] README com prints, GIF e diagrama (`docs/readme/`, capturados com a conta demo: nenhum dado pessoal).

## Migrações pendentes no Neon (fases 18–20, feitas de madrugada sem o usuário)

O build da Vercel não roda `migrate`. Antes de mandar o código para o GitHub (o deploy vem junto), rodar no
**SQL Editor** do Neon, na ordem, como nas migrações do cassino. Cada bloco aplica a mudança e registra a migração
em `_prisma_migrations` com o SHA-256 do `migration.sql`, para o `migrate deploy` não repetir.

**Fase 18 — `20261213040000_risk_odds_shift`**
```sql
ALTER TABLE "Selection" ADD COLUMN "shiftBps" INTEGER NOT NULL DEFAULT 0;
INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, started_at, applied_steps_count)
VALUES (gen_random_uuid()::text, '58d816a225ea40e06bf16ec421e33b5052b2a27eb2feb72f8c87cb98444d1963', now(),
        '20261213040000_risk_odds_shift', now(), 1);
```

**Fase 19 — `20261213050000_pix_withdrawals`**: colar no SQL Editor o conteúdo inteiro de
`prisma/migrations/20261213050000_pix_withdrawals/migration.sql` (2 enums novos, 3 valores novos no `LedgerType`, as
tabelas `PixCharge` e `Withdrawal`) e depois:
```sql
INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, started_at, applied_steps_count)
VALUES (gen_random_uuid()::text, '5837ace8b80ead51535cf6c69c5e66dfb6eaedde0082c68788f34ebfcdecc9d2', now(),
        '20261213050000_pix_withdrawals', now(), 1);
```
Variável nova na Vercel: **nenhuma obrigatória**. O segredo do webhook sai do `BETTER_AUTH_SECRET`; quem quiser
separar pode criar `PIX_WEBHOOK_SECRET` (D46).

**Fase 20 — `20261213060000_two_factor`**
```sql
ALTER TABLE "User" ADD COLUMN "twoFactorEnabled" BOOLEAN DEFAULT false;
CREATE TABLE "TwoFactor" (
    "id" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "backupCodes" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "verified" BOOLEAN DEFAULT true,
    "failedVerificationCount" INTEGER DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    CONSTRAINT "TwoFactor_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TwoFactor_secret_idx" ON "TwoFactor"("secret");
CREATE INDEX "TwoFactor_userId_idx" ON "TwoFactor"("userId");
ALTER TABLE "TwoFactor" ADD CONSTRAINT "TwoFactor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, started_at, applied_steps_count)
VALUES (gen_random_uuid()::text, '398cfbba5e31b1f6aaa70be863ce0bb66355e195e8327ff1628bf6a77eb31cb1', now(),
        '20261213060000_two_factor', now(), 1);
```
Sem variável nova: o segredo do app e os códigos de recuperação são cifrados com o `BETTER_AUTH_SECRET` que já existe.
**Não trocar o `BETTER_AUTH_SECRET` depois disso**: quem tiver 2FA ligado não consegue mais entrar.

Depois das três, conferir no site: `/carteira` (gerar Pix, simular, sacar), `/admin/pagamentos`, `/seguranca`.

## Fase 16: onde parou (12/12/2026)

Feito: 3 revisões (lógica, segurança, a11y) e todos os achados delas: cash out (D27, `35d795d`), segurança e corridas
de saldo (D28, `722ca2d`), acessibilidade e limite de sessão por atividade (D29).
**E2E da jornada completa** e banco local trocado pelo `embedded-postgres` (D33, D34): o erro 08P01 era o `prisma dev`
atendendo uma conexão por vez. Com a suíte 4× mais rápida apareceram 2 bugs reais (foco do bilhete ao remover a última
seleção; confirmação do cash out total sumindo com o cartão), corrigidos. Lint, typecheck, unit (328) e E2E (106 ok,
2 pulados) verdes 3 vezes seguidas.
**Catálogo rolante** (D35): `pnpm db:roll` e o cron diário; unit 339 e E2E 106 verdes.

Falta:
- ~~Lighthouse no celular~~ medido no PageSpeed Insights em 13/12/2026 (D44).
- ~~Checagem de +18 no cadastro pelo Google~~ feita e conferida no site (D42).
- ~~Conferir as telas no navegador~~ 13/12/2026, no site publicado com o Playwright e as contas demo: 18 telas do
  jogador (celular 390 px e PC 1440 px) e 5 do admin, todas 200, sem erro no console e sem rolagem lateral.
