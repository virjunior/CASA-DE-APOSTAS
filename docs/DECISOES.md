# DECISÕES

Registro curto: o que foi decidido, por quê, e o que foi descartado. Decisão nova entra no fim, com data.

---

## D01 — Escrever do zero, sem clonar base pronta (11/12/2026)
**Pesquisado:** Openfront Sportsbook (Next + Keystone 6/GraphQL + Prisma; licença não conferida), ultrabet-ui (só frontend),
Predix (Next + WS + Redis + Prisma, propósito indefinido no README).
**Decisão:** do zero. O valor do portfólio é o código e o design autoral; a Openfront usa backend GraphQL fora da stack pedida.
Reaproveitar peças MIT: shadcn/ui e padrões de Aceternity UI / Magic UI, adaptados. Openfront só como leitura de referência
de modelagem de mercados.

## D02 — Direção de arte: PULSO, "Noite de estádio" (11/12/2026)
**Escolhida pelo usuário.** Preto quente + verde-ácido `#C6FF3D`, Clash Display + Satoshi + Geist Mono. Detalhes no PLANO.md.
**Descartadas:**
- B · VÉRTICE — editorial "tinta e brasa" (azul-noite, laranja `#FF5A1F`, Cabinet Grotesk + Instrument Serif, shader de fumaça).
- C · KAIRO — telemetria/cockpit (grafite, ciano `#3DF5FF`, magenta pontual, Geist, terreno wireframe de odds).

## D03 — Better Auth no lugar de Auth.js (11/12/2026)
**Escolhida pelo usuário.** O Auth.js passou a ser mantido pelo time do Better Auth, que recomenda Better Auth para projeto novo.
Tem e-mail/senha nativo, adapter Prisma e rate limit embutido. Conferir a documentação atual (Context7) antes de implementar, na fase 3.

## D04 — Simulação ao vivo como função pura do tempo (11/12/2026)
A Vercel é serverless: não há processo rodando o tempo todo para "tocar" o jogo. O estado de cada partida simulada é
calculado a partir de (seed, horário de início, agora). Qualquer requisição reconstrói o minuto atual; o SSE só envia deltas.
Reconectar não perde nada, e a liquidação pode acontecer "preguiçosa" ao ler + cron.

## D05 — Atualização de dados por TTL sob demanda + cron diário (11/12/2026)
O plano Hobby da Vercel só permite cron 1×/dia. Os providers guardam o que buscaram (`ProviderSync`) com TTL e orçamento de cota;
a página pede, o servidor renova se estiver velho e houver cota. Sem chave ou sem cota → `SeedProvider` (dados realistas).

## D06 — Dinheiro em centavos, odds em milésimos (11/12/2026)
Créditos como `Int` em centavos; odd decimal como `Int` ×1000. Retorno = `floor(stake × odd / 1000)`. Nada de float em valor.
Toda mudança de saldo é transação no banco com `LedgerEntry`.

## D07 — Neon para o banco no deploy (11/12/2026)
Free do Neon: 0,5 GB, até 100 projetos, branching. Free do Supabase: 2 projetos e pausa após 1 semana sem uso — ruim para
link de portfólio que fica parado. Confirmar limites na página de preços antes da fase 17.

## D08 — Efeitos separados por área (11/12/2026)
Preloader, 3D, cursor magnético, Lenis e GSAP só na landing e nas páginas institucionais, carregados sob demanda.
A área de apostas usa só Motion e microinterações; nada que atrase uma aposta. Lottie para vitória/carregamento;
corrida de cavalos em SVG + Motion (mais controle sobre posição real de cada cavalo do que um arquivo Rive).

## D09 — Postgres local com `prisma dev`, sem Docker (11/12/2026)
**Escolhida pelo usuário.** A máquina não tem Docker; instalar o Docker Desktop (WSL2, alguns GB, reinício) só para o banco
local não compensa. O Prisma 7 traz `prisma dev`: um Postgres local (PGlite) que sobe com um comando, sem instalar nada.
`pnpm db:up` sobe o servidor `pulso` na porta 51214. Deploy continua no Neon (D07).
**Descartados:** Docker Desktop (peso), Neon também no dev (depende de internet e de conta já na fase 0).
**Junto:** Prisma fixado em **7.10.1** (a tag `latest` do npm aponta para o 8.0.0-rc); pnpm 12 instalado via npm
(o Node 26 não traz mais o corepack); shadcn com base **Radix** (estilo `radix-nova`).
