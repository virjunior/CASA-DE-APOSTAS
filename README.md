# Crava Bet: casa de apostas de demonstração

Projeto de portfólio: uma plataforma de apostas esportivas e cassino completa, que usa **só créditos fictícios**.
Ninguém deposita, saca ou ganha prêmio, e não há nenhum caminho de compra de crédito.

**No ar:** <https://crava-bet.vercel.app>

| Conta demo         | E-mail                | Senha             |
| ------------------ | --------------------- | ----------------- |
| Jogador            | `demo@crava.example`  | `crava-demo-2026` |
| Admin (só leitura) | `admin@crava.example` | `crava-demo-2026` |

Na tela **Entrar** dá para entrar em qualquer uma com um clique. As contas são compartilhadas: senha, limites e
autoexclusão ficam travados, e o saldo volta a 1.000 créditos todo dia. Para ter uma conta própria, basta se cadastrar.
Ela começa com 1.000 créditos.

![Montando uma múltipla, apostando e jogando uma rodada de crash](docs/readme/demo.gif)

## O que tem

- **Esportes:** futebol, basquete, tênis, vôlei, MMA, eSports e turfe, com catálogo rolante de 7 dias.
  - Mercados avançados: handicap asiático, placar exato, escanteios, cartões, jogador e método no MMA.
  - Bet builder com correlação tratada.
- **Ao vivo:** placar, relógio e odds que se mexem em tempo real (SSE). A odd mostra seta além da cor quando muda.
- **Bilhete:** simples, múltipla e sistema; regra para odd que muda e cash out parcial ou total.
- **Turfe:** páreos animados, com vencedor, placê, exata e trifeta.
- **Cassino:** plinko, caça-níquel, crash, mines, roleta e blackjack, com som próprio (dá para desligar).
  - Todo sorteio é feito no servidor e pode ser conferido depois (_provably fair_: sementes com hash publicado antes).
  - Usa a mesma carteira do esporte.
- **Jogo responsável:**
  - limites de perda, aposta, depósito e tempo de sessão;
  - subir ou tirar um limite só vale 24 h depois;
  - autoexclusão por período, a partir de 24 h, que bloqueia o esporte e o cassino.
- **Admin:**
  - painel com volume, GGR, payout e margem real × teórica;
  - GGR e RTP por jogo do cassino;
  - gestão de eventos e contas, risco e auditoria de cada ação.
- **Conteúdo:** "Como funcionam as odds", com calculadora, além de estatísticas de forma, confronto direto e tabela.
- **Landing** com campo 3D (React Three Fiber) e animações GSAP, respeitando `prefers-reduced-motion`.

## Telas

| Central de jogos                                                   | Bilhete com múltipla                                              |
| ------------------------------------------------------------------ | ----------------------------------------------------------------- |
| ![Central de jogos com destaques ao vivo](docs/readme/central.png) | ![Bilhete com três seleções em múltipla](docs/readme/bilhete.png) |
| **Ao vivo**                                                        | **Crash**                                                         |
| ![Jogos ao vivo por esporte](docs/readme/ao-vivo.png)              | ![Rodada de crash encerrada](docs/readme/crash.png)               |

| Landing                             | Celular                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------- |
| ![Landing](docs/readme/landing.png) | <img src="docs/readme/celular.png" alt="Bilhete aberto no celular" width="300"> |

## Arquitetura

```mermaid
flowchart LR
  subgraph Navegador
    L[Landing<br/>R3F · GSAP · Lenis]
    A[Apostas e cassino<br/>TanStack Query · Motion]
    AD[Admin]
  end
  subgraph Vercel[Next.js 16 App Router na Vercel]
    RSC[Server Components]
    SA[Server Actions e rotas<br/>Zod + limite de taxa]
    SSE[/api/live/stream · SSE/]
    CRON[/api/cron/sync · diário/]
    subgraph Dominio[Domínio em TypeScript puro]
      ODDS[Odds e margem]
      BET[Bilhete · liquidação · cash out]
      SIM[Simulador ao vivo<br/>função de seed + horário]
      CAS[Cassino<br/>sorteio verificável]
      WAL[Carteira e extrato]
    end
    subgraph Providers
      P1[The Odds API · API-Football · Racing API]
      P0[Seed local, como reserva]
    end
  end
  DB[(PostgreSQL<br/>Neon em produção)]
  EXT[(APIs externas)]
  A --> RSC & SA & SSE
  AD --> SA
  SA --> Dominio --> DB
  SSE --> SIM
  CRON --> Providers --> EXT
  Providers --> DB
```

Decisões que moldam o resto (todas em [docs/DECISOES.md](docs/DECISOES.md)):

- **Simulação ao vivo sem processo rodando.** O estado de cada jogo é função pura de (semente, horário de início,
  agora), então qualquer requisição reconstrói o minuto atual. Isso cabe no modelo serverless da Vercel. As apostas
  são liquidadas ao abrir a tela e no cron diário.
- **Dinheiro sem ponto flutuante:**
  - créditos em centavos (`Int`) e odds em milésimos (`2,150` → `2150`);
  - retorno = `floor(aposta × odd / 1000)`;
  - toda mudança de saldo é uma transação com lançamento no extrato.
- **APIs externas são opcionais.** Sem chave ou sem cota, o catálogo cai para o seed local sozinho.

## Stack

| Área      | Ferramentas                                                                                    |
| --------- | ---------------------------------------------------------------------------------------------- |
| App       | Next.js 16 (App Router, Cache Components), TypeScript estrito, React 19                        |
| Interface | Tailwind CSS 4, componentes Radix/shadcn customizados, Motion; GSAP, Lenis e R3F só na landing |
| Dados     | PostgreSQL, Prisma 7, Zod, TanStack Query                                                      |
| Login     | Better Auth (e-mail e senha, confirmação de +18, limite de tentativas)                         |
| Testes    | Vitest (394 testes de domínio e banco), Playwright (118 E2E em desktop e celular, com axe)     |
| Deploy    | Vercel Hobby e Neon Free: custo zero                                                           |

Acessibilidade fica no nível AA:

- contraste medido em teste automático, nos temas claro e escuro;
- foco visível e caminho de teclado completo;
- Lighthouse de acessibilidade 100 nas telas principais.

## Rodar localmente

Requer Node 20.19+ e pnpm. O Postgres local é o `embedded-postgres`: não precisa de Docker.

```bash
cp .env.example .env
pnpm install
pnpm db:up        # Postgres local na porta 54320
pnpm db:migrate
pnpm db:seed
pnpm db:demo      # contas demo
pnpm dev
```

Verificação: `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e`.

Plano por fases em [docs/PLANO.md](docs/PLANO.md).

## Licença

Todos os direitos reservados. O código está público só para consulta; copiar ou reutilizar exige autorização
por escrito. Ver [LICENSE](LICENSE).
