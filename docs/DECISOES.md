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

## D09 — Postgres local com `prisma dev`, sem Docker (11/12/2026) — substituída pela D33
**Escolhida pelo usuário.** A máquina não tem Docker; instalar o Docker Desktop (WSL2, alguns GB, reinício) só para o banco
local não compensa. O Prisma 7 traz `prisma dev`: um Postgres local (PGlite) que sobe com um comando, sem instalar nada.
`pnpm db:up` sobe o servidor `pulso` na porta 51214. Deploy continua no Neon (D07).
**Descartados:** Docker Desktop (peso), Neon também no dev (depende de internet e de conta já na fase 0).
**Junto:** Prisma fixado em **7.10.1** (a tag `latest` do npm aponta para o 8.0.0-rc); pnpm 12 instalado via npm
(o Node 26 não traz mais o corepack); shadcn com base **Radix** (estilo `radix-nova`).

## D10 — Fontes do Fontshare fora do git, baixadas no postinstall (11/12/2026)
A licença ITF FFL 2.0 (Clash Display, Satoshi) permite uso comercial e hospedar no próprio site, mas **proíbe distribuir os
arquivos por repositório público**. O repositório é privado hoje e deve virar público no portfólio. Por isso os `.woff2`
ficam no `.gitignore` e `scripts/fetch-fonts.mjs` baixa do Fontshare no `postinstall` (máquina local e build da Vercel).
Se o Fontshare cair, o install falha alto em vez de sair sem fonte.

## D11 — Tokens com teste: paleta em TS, contraste conferido em CI (11/12/2026)
`src/styles/palette.ts` é a fonte única das cores; o `globals.css` repete os valores e `palette.test.ts` confere que batem
e que todo par (texto 4,5:1, borda de controle e foco 3:1) passa nos dois temas. Os E2E rodam o axe-core (WCAG 2.1 AA)
na página `/design-system` nos dois temas, desktop e celular.
- **Tema claro:** o verde-ácido dá 1,04:1 no fundo claro. O botão principal e a odd escolhida invertem (preto com texto
  verde, 16,6:1); o acento como texto e anel de foco vira `#3E5C00` (6,8:1).
- **Odd:** nome acessível = texto visível + complemento só para leitor de tela (exigência 2.5.3, achada pelo axe);
  em botão estreito o nome vai para cima da odd (container query).
- **Escala tipográfica** clássica (12–144 px) sobrescrevendo os nomes do Tailwind (`text-xs`…`text-8xl`), para o `cn`
  (tailwind-merge) não confundir tamanho com cor.
- **Nome PULSO:** nenhuma casa com esse nome nas buscas nem nas listas de autorizadas da SPA/MF (11/12/2026).
- `next-themes` para o tema (padrão escuro, sem seguir o sistema: a marca é noturna).

## D12 — Seed fictício e determinístico; o schema guarda valores inteiros (11/12/2026)
- **Nomes inventados** para times, ligas, atletas, cavalos e hipódromos (`src/server/seed/names.ts`). Nada de clube ou
  atleta real no seed: os dados reais entram pelos providers (fase 10), com fallback para este catálogo.
- `buildCatalog({ seed, now })` é puro: mesma semente e mesma hora cheia → mesmas linhas, com os mesmos ids. O
  `prisma/seed.ts` só apaga o catálogo e grava (`createMany`, numa transação). Recusa rodar se houver apostas.
- Status do evento sai do relógio (encerrado / ao vivo / futuro). Encerrado tem placar e não tem mercado; a
  classificação das ligas é calculada dos jogos encerrados.
- **Linha de mercado ×100** (`lineX100`, Int): 2,5 → 250; −0,25 → −25. No placê, guarda quantas colocações pagam
  (300 = os 3 primeiros). Probabilidade justa fica em `Float` (não é dinheiro).
- **Margens:** 6% nos esportes (`houseMarginBps`), 15% no turfe (`raceMarginBps`, perto do pari-mutuel real).
  Mercados exclusivos dividem a margem proporcionalmente; dupla chance e placê aplicam a margem em cada seleção.
- Tabelas do Better Auth (Session, Account, Verification) entram na fase 3, com o gerador deles; o `User` já tem os
  campos que ele espera.

## D13 — Motor de odds: modelos simples e testáveis (11/12/2026)
Elo para força; Poisson independente para gols (mando +60 Elo, médias 1,35 e 1,20); normal para totais de basquete
(dp 14); Harville para placê; tênis em melhor de 3 a partir da chance por set. Odds arredondam **para baixo** numa
escada (passo 0,01 até 10, depois 0,05, 0,5, 1, 5), nunca a favor do apostador. Remoção de margem proporcional e
*power* para ler odds de provider. RNG mulberry32: reprodutível em qualquer máquina (D04).

## D14 — Área de apostas em /esportes; status do evento pelo relógio (11/12/2026)
- **Rotas:** `/esportes`, `/esportes/[esporte]`, `/esportes/[esporte]/[competicao]`, `/evento/[id]`, `/ao-vivo`, `/favoritos`,
  num grupo `(site)/(app)` com menu lateral (computador) e barra de abas (celular). A `/` fica livre para a landing (fase 15).
- **Status:** "ao vivo" e "encerrado" saem de `startsAt` + duração do esporte (`domain/events/status.ts`), não da coluna
  gravada no seed. O catálogo não envelhece entre um seed e outro.
- **Bilhete no localStorage** com `useSyncExternalStore` e evento `storage`: abas abertas juntas ficam em sincronia
  e uma não apaga o que a outra gravou (lição do Treino em Dia). Uma seleção por mercado.
- **Pool do Prisma = 1 no `prisma dev`** (desfeito na D33): o PGlite fechava conexões ("Server has closed the connection") com os E2E em
  paralelo. No Neon vale 10. `DATABASE_POOL_MAX` sobrescreve.
- **`usePathname` dentro de `<Suspense>`:** com `cacheComponents`, rota dinâmica exige; o fallback é a mesma barra sem destaque.

## D15 — Bilhete e aposta (11/12/2026)
- **Tipos:** simples (um valor por seleção, cada uma vira uma aposta), múltipla (≥ 2 seleções de eventos diferentes)
  e sistema k/n (3 ≤ n ≤ 8, 2 ≤ k < n). No sistema o valor digitado é **por linha**; o total é valor × C(n, k).
- **Limites:** aposta de 1,00 a 10.000,00; retorno máximo 1.000.000,00; até 20 seleções. Conta do retorno em BigInt.
- **O servidor manda:** a odd que vale é a do banco na hora da transação. Se mudou, a política do usuário decide
  (perguntar / aceitar se subir / aceitar qualquer); mercado fechado ou evento encerrado recusa.
- **Idempotência:** cada envio leva um `requestId` (UUID) e vira `Bet.clientRequestId` (único). Clique duplo ou
  reenvio devolve a aposta já feita, sem descontar duas vezes.
- **Odds do bilhete** por consulta a `/api/odds` a cada 10 s (e ao voltar à aba), sem TanStack Query: é uma só
  consulta, e a fase 7 troca por SSE.
- **Gancho `BetGuard`** em `placeBets` para os limites de jogo responsável (fase 12).
- **Contas de teste** (`@teste.invalid`) são apagadas no fim dos E2E (`scripts/clean-test-users.mts`): com aposta no
  banco o seed se recusa a rodar.

## D16 — Liquidação: resultado pela semente, sob demanda e por cron (11/12/2026)
- **Resultado final** = função pura de (`simSeed`, forças dos lados) em `domain/events/outcome.ts`: Poisson no
  futebol, normal no basquete, sets/mapas pelo Elo, Plackett-Luce no turfe. O placar sai primeiro; o simulador ao
  vivo (fase 7) distribui os lances a partir dele, para o que se vê ao vivo terminar no mesmo resultado.
- **Quando liquida:** ao montar o cabeçalho de quem está logado e ao abrir /apostas ou /extrato (só as apostas
  daquela pessoa), e em `/api/cron/settle` (todas; protegido por `CRON_SECRET`, para o cron da Vercel). Só resolve
  evento que tem aposta em aberto; os outros não precisam.
- **Sem pagar duas vezes:** seleção só muda se ainda estiver `PENDING`, aposta só fecha se ainda estiver `OPEN`
  (condição no UPDATE), e o crédito entra na mesma transação. Testado com duas liquidações em paralelo.
- **Regras:** múltipla perde assim que uma perna perde; sistema espera todas as pernas. Linha de quarto (x,25/x,75)
  vira meia vitória/meia derrota. Fator de cada perna em 1/2000 e BigInt, arredondando para baixo. Aposta só com
  pernas devolvidas = `VOID` (devolve o valor); com prêmio = `PAYOUT` no ledger; devolução parcial = `REFUND`.
- Mercado sem regra de liquidação ainda (escanteios, cartões...) fica pendente em vez de pagar ou perder por engano.
- **Testes de banco em sequência** (projeto `db` do Vitest): o PGlite devolvia resultado vazio com conexões em paralelo.

## D17 — Ao vivo: linha do tempo pura, odds calculadas na leitura, SSE com estado completo (11/12/2026)
- **Linha do tempo** = função pura do evento (`domain/live/timeline.ts`): parte do resultado final da D16 e espalha
  gols, cartões, escanteios, cestas e sets no tempo. O estado num instante (`liveStateAt`) dá relógio, placar,
  parciais, lances recentes e suspensão. Nada é gravado: qualquer servidor chega ao mesmo número.
- **Odds ao vivo** calculadas na hora (`domain/live/odds.ts`): futebol por Poisson com o λ que falta e o placar
  atual; basquete pela normal; sets pelo Elo. Margem da casa aplicada igual ao pré-jogo. Mercado fecha se já estiver
  decidido (prob. > 97%), se não tiver modelo ao vivo (mercados avançados, turfe correndo) ou por 1 min após gol ou
  vermelho.
- **Uma porta só:** catálogo, bilhete (`/api/odds`), aposta (`placeBets`) e SSE leem a odd por `currentMarketOdds`,
  então o que se vê é o que se aposta; a mudança cai no fluxo de "odd mudou" da fase 5.
- **SSE** em `/api/live?ids=` (até 50): mensagem a cada 2 s com o estado **inteiro** dos eventos pedidos (não só o
  que mudou) e `retry: 2000`; a conexão fecha em 55 s (limite de função) e o navegador reconecta sem perder nada.
  No cliente, uma conexão só para todos os componentes da página (`live-store.ts`).

## D18 — Cash out: odd feita ÷ odd atual, parcial por fração do que resta (11/12/2026)
- **Valor** = valor apostado × Π (odd feita ÷ odd atual) nas pernas em aberto × resultado das já resolvidas; sistema
  soma as linhas. A odd atual já carrega a margem da casa, então não há taxa extra: com a odd parada, encerrar
  devolve o valor apostado. Conta pura em `domain/betting/cashout.ts`, a mesma no servidor e no navegador (que
  refaz o valor com as odds do SSE nos jogos ao vivo).
- **Sem cash out** com mercado suspenso/fechado, perna perdida (fora de sistema), nada pendente ou valor < 0,10.
- **Parcial:** 25/50/75% ou tudo do que resta. `Bet.cashedOutBps` guarda a parte já encerrada; a liquidação paga
  só o resto (`remainingReturnCents`). A aposta segue `OPEN` (com selo "Encerrada em parte" na tela) até liquidar;
  encerrar tudo vira `CASHED_OUT` com `returnCents` = soma dos encerramentos. `PARTIAL_CASHED` do schema fica sem uso.
- **Sem pagar duas vezes:** o UPDATE da aposta exige o mesmo `cashedOutBps` que foi lido (vale para cash out contra
  cash out e cash out contra liquidação). Se o valor de agora for menor que o que a pessoa viu, nada é feito e a
  tela mostra o novo; igual ou maior passa.

## D19 — Mercados avançados e "criar aposta" com probabilidade conjunta (11/12/2026)

- **Tudo sai do mesmo placar simulado:** asiático (linha mais equilibrada, de 0,25 em 0,25), placar exato (16 placares +
  "Outro placar"), artilheiro e a odd do builder vêm da grade Poisson dos gols esperados pelos ratings. Escanteios e
  cartões são Poisson com média fixa (9,5 e 3,72), contados na linha do tempo da partida para liquidar.
- **Jogadores sem tabela:** três atacantes por time, nome e peso (30/20/12% dos gols do time) gerados do id do time;
  quem marca na simulação é sorteado com a mesma semente. Código `PLAYER:<time>:<i>`.
- **Criar aposta = odd conjunta, não produto:** a probabilidade das pernas juntas é somada na grade (vitória + mais de
  2,5 é mais provável que o produto das duas); escanteios/cartões entram como independentes do placar. Margem própria
  de 10%. Só futebol, só antes do início (ao vivo a odd correlacionada mudaria a cada lance), 2 a 6 seleções, uma por
  mercado, sem asiático. A odd é recalculada no servidor na hora de gravar e fica em `Bet.combinedOddMilli`.
- **Liquidação do builder:** uma perna perdida derruba; todas ganhas pagam pela odd combinada; qualquer anulação
  (ex.: escanteios exatamente na linha) devolve o valor, porque não há como refazer a odd sem a perna. Sem cash out.
- **Banco com apostas:** o seed recusa rodar; `pnpm db:markets` acrescenta os mercados novos aos jogos existentes sem
  duplicar.

## D20 — Providers reais: consenso de mercado, sem ao vivo inventado, resultado oficial ou anulação (11/12/2026)

- **The Odds API** (1X2 + gols 2,5, região eu): tira a margem de cada casa (power), faz a média e aplica a nossa.
  O site nunca mostra odd nem nome de outra casa. Os outros mercados saem do motor, com ratings ajustados para
  reproduzir o consenso. Mercados do provider ficam com `source PROVIDER`.
- **Jogo real não tem ao vivo simulado** (`details.provider`): um placar inventado para times de verdade engana.
  Os mercados fecham no início e a liquidação espera o **resultado oficial** (API-Football, tempo normal). Adiado,
  cancelado ou sem resultado 24 h depois do fim → tudo anulado, o valor volta.
- **Cota e TTL no banco (`ProviderSync`):** 12 h por liga no The Odds API (2 ligas = ~240 de 500 créditos/mês),
  30 min por data no API-Football; o horário é gravado antes de buscar (UPDATE condicional), e abaixo da reserva
  não busca. A atualização roda pelo cron diário (`/api/cron/sync`, que também liquida) e depois das páginas da
  área de apostas (`after`, num trecho dinâmico: num estático rodaria no build).
- **Sem chave, nada muda:** sem `ODDS_API_KEY`/`API_FOOTBALL_KEY` não há nem consulta ao banco; o catálogo é o seed.
  Os testes usam respostas gravadas no formato da documentação, sem rede.

## D21 — Turfe: exata e trifeta sob demanda, ordem revelada só depois da largada (11/12/2026)

- **Exata/trifeta não são pré-geradas:** com 10 cavalos seriam 90 e 720 seleções por páreo. O mercado nasce vazio e
  a seleção é criada quando alguém monta a combinação (`ensureExoticSelection`, código `EXACTA:a-b`), com a odd de
  Harville sobre as probabilidades do vencedor e margem de 20% (prática de mercado para exóticas). Odd limitada a 1.001.
- **A ordem de chegada só sai do servidor com o páreo ao vivo ou encerrado:** antes disso a página não tem como
  vazá-la. A corrida animada é função do relógio (mesma ideia do D04); com movimento reduzido, a posição atualiza
  1 vez por segundo, sem animação.
- **The Racing API não integrada:** o que o plano grátis cobre não dá para conferir sem chave; o turfe fica no seed,
  e a estrutura de provider (D20) já serve para quando houver.

## D22 — Jogo responsável: afrouxar espera 24 h, autoexclusão sem volta, bloqueio no servidor (11/12/2026)

- **Limites em janela móvel** de 24 h, 7 ou 30 dias, medidos pelo extrato: perda líquida (aposta menos prêmio,
  cash out e devolução), valor apostado e créditos adicionados (o bônus de boas-vindas não conta). A perda conta o
  pior caso: a aposta nova inteira perdida.
- **Apertar vale na hora; afrouxar** (subir, tirar ou encurtar o período) **só 24 h depois**, aplicado na próxima
  leitura, com aviso. Pedido novo substitui o pendente e recomeça o prazo.
- **Sessão** conta desde o login (sessão do Better Auth); passou do tempo, as apostas param até sair e entrar.
- **Autoexclusão** (24 h, 7 dias, 30 dias, 6 meses) não se cancela; pedir de novo só estende. Quem está excluído é
  levado da área de apostas para `/jogo-responsavel` (que fica fora dela); aposta e crédito também são recusados
  no servidor, na mesma transação da aposta (`BetGuard`).
- **Notificações** nascem junto com o fato: aposta resolvida (na transação da liquidação), limite atingido (no
  máximo um aviso por tipo a cada 24 h), limites que passaram a valer e autoexclusão. Sino com contagem no topo.
- **Créditos de demonstração** (+100, +500, +1.000) no extrato, com teto de saldo de 10.000, para o limite de
  créditos ter o que limitar.

## D23 — Admin: papel lido do banco, auditoria na mesma transação, métricas em base de liquidação (11/12/2026)

- **Acesso:** `role ADMIN`, lido do banco a cada pedido (não do cookie). O layout esconde a área, mas o Next
  renderiza layout e página em paralelo, então cada página e cada action confere o papel por conta própria. Quem
  não é admin vê "Área restrita". Papel só muda pelo banco: `pnpm db:admin <email> [--remove]`.
- **Auditoria:** suspender/reabrir mercados, cancelar evento (anula e devolve na hora), ajustar créditos (com
  motivo, sem saldo negativo, avisa a pessoa) e mudar a margem padrão gravam `AuditLog` com antes e depois **na
  mesma transação** da mudança. A tela de auditoria só lê.
- **Métricas só com apostas resolvidas** (volume, pago, GGR, payout, margem real): aposta aberta ainda não ganhou
  nem perdeu. Margem teórica = retenção que as odds embutiam (m / (1 + m) por perna, composta na múltipla, 10% no
  criar aposta, média das pernas no sistema), ponderada pelo valor.
- **Gráficos de uma série e uma cor:** verde-ácido × vermelho não passa no teste de daltonismo do tema claro
  (ΔE 4,8, validador da skill dataviz); GGR negativo desce da linha do zero. Tabela em "Ver em tabela".
- **Risco:** pagamento possível por seleção (todas as apostas abertas que dependem dela, sem a parte já encerrada),
  quem mais ganhou em 30 dias e a cota dos providers (`ProviderSync`).

## D24 — Conteúdo: calculadora de odds e estatísticas calculadas na hora (11/12/2026)

- **Calculadora toda no navegador**, em `src/lib/odds-calc.ts`, com as mesmas funções puras do servidor
  (`overroundBps`, `removeMargin`, `potentialReturnCents`): o retorno da calculadora é, centavo a centavo, o do
  bilhete. Inteiros em tudo (odd em milésimos, probabilidade em pontos-base). Odd justa por margem proporcional.
- **Estatísticas calculadas na hora, não guardadas:** tabela, forma (últimos 5) e confronto direto saem de
  `domain/stats/standings.ts` (puro, testado) sobre os jogos encerrados da competição. Placar do banco quando o
  jogo já foi liquidado; senão, se o relógio diz que acabou, o da semente (o mesmo que a liquidação vai gravar,
  D04). Evento de provider sem placar e cancelado ficam fora. O seed usa a mesma função para a tabela `Standing`,
  que agora só serve de lista de inscritos da liga.
- **Tabela só em liga de pontos corridos** (futebol 3/1/0, basquete 2/1); copa, torneio e páreo não têm.
- **Forma e confronto ficam na mesma competição** e excluem o próprio jogo. A letra (V/E/D) informa; a cor só
  reforça, e cada quadradinho tem o placar no texto para leitor de tela.
- Rodapé novo no site com "Como funcionam as odds" e "Jogo responsável".

## D25 — Landing: movimento só onde cabe, carregado depois da pintura (11/12/2026)

- **Herói no shell estático** (PPR): título, texto e botões saem no HTML; o quadro "Agora no PULSO" vem por streaming.
- **Abertura (batimento + cortina + SplitText) só na 1ª visita da sessão, em tela ≥ 768 px com mouse e sem
  reduced-motion.** Um script inline marca `html[data-intro]` antes da pintura; o CSS esconde a cortina sozinho
  em 3 s se o JS falhar; clique ou tecla pulam. O resto do herói só sobe (sem opacidade), para não atrasar o LCP.
  O script usa o `InlineScript` (padrão da doc do Next) para o React não avisar de `<script>` no cliente.
- **GSAP, SplitText e Lenis por import dinâmico**; Lenis e cursor magnético só com ponteiro fino e sem
  reduced-motion. Licenças conferidas: GSAP 3.15 grátis inclusive plugins; Lenis, three e R3F MIT.
- **Campo 3D (R3F, pontos com shader que pulsa a 1,1 s e sobe com o mouse)** só em tela ≥ 768 px, ponteiro fino,
  sem reduced-motion e com WebGL2 de GPU real (`failIfMajorPerformanceCaveat` e renderer sem SwiftShader/llvmpipe).
  Entra no `requestIdleCallback` e pausa fora da tela. Senão, fica o campo em SVG.
- **E2E desktop roda com `--disable-webgl`:** quatro navegadores sem cabeça com o 3D disputavam a GPU e o "Sair"
  passava de 5 s. Com GPU de verdade, o mesmo fluxo leva < 1 s.
- **Lighthouse (build de produção, localhost, Kaspersky bloqueado):** desktop 97; celular simulado 85–88
  (LCP simulado 3,5 s; o observado é igual ao FCP, 0,6 s); acessibilidade 100; SEO 100. Boas práticas 81–82 só por
  falta de HTTPS em localhost. A meta ≥ 90 no celular fica para conferir no site publicado (fase 17).

## D26 — O nome muda de PULSO para Crava Bet (12/12/2026)

- **Escolha do usuário** entre 16 nomes no tema futebol, todos pesquisados na web contra casas de apostas reais.
  "Cravar" é acertar o placar em cheio. Descartados: "Virada Bet", que já existe (há também uma rede "Bet da
  Virada" e o nome lembra a Mega da Virada, alvo comum de golpe); "Lance", que é o jornal Lance!; "Placar", que é
  a revista. A busca não é exaustiva: antes de qualquer uso fora do portfólio, conferir a lista da SPA/MF.
- **Grafia:** "Crava Bet" no texto e nos títulos; "CRAVA BET" na marca. No celular a marca mostra só "CRAVA" (o
  link continua "Crava Bet, início"), porque o cabeçalho não cabia em 360 px.
- **Ficou igual:** símbolo (agora lido como a linha da odd que sobe, desce e crava), paleta, tipografia, abertura
  e campo 3D. Variáveis CSS viraram `--crava-*`; as chaves do localStorage viraram `crava:*`.
- **Ficou com o nome antigo de propósito:** o servidor local do `prisma dev` (`pulso`). Trocar criaria um banco
  novo, vazio. As decisões anteriores (D01–D25) mantêm "PULSO", porque são o histórico.

## D27 — Cash out sem pagar a margem e só com as frações da tela (12/12/2026)

Substitui a fórmula da D18. Saiu da revisão de lógica da fase 16.

- **Valor:** stake × Π (odd feita × 10000 / (odd atual × (10000 + margem))) nas pernas pendentes. A odd atual já carrega a margem; sem tirá-la, o cash out imediato devolvia 100% e dava lucro garantido em odds que subiam. Agora o cash out imediato devolve ~94% (margem de 6%).
- **Parcial:** só 25%, 50%, 75% e 100% (`CASHOUT_FRACTIONS_BPS`), conferido no domínio e no zod da action. Antes qualquer fração era aceita, e frações de 1 bp arredondavam a favor do apostador. Pagamento = floor(valor × fração fechada / restante).
- **Landing sem prefetch:** os `Link` da landing usam `prefetch={false}`. No E2E em paralelo, a rajada de prefetch RSC da "/" travava o banco do `prisma dev` (serial) e derrubava testes por tempo; em produção poupa o banco do mesmo jeito.

## D28 — Segurança da fase 16: headers, limites de requisição e trava da carteira (12/12/2026)

Saiu da revisão de segurança e de lógica da fase 16.

- **CSP sem nonce** (`next.config.ts`): com `cacheComponents` (PPR) o shell estático não recebe nonce, então o
  script inline precisa de `'unsafe-inline'` — é o caminho "Without Nonces" do guia do Next. Tudo é de mesma
  origem (as APIs de odds e futebol só são chamadas no servidor). Junto: `frame-ancestors 'none'`, nosniff,
  Referrer-Policy, Permissions-Policy, HSTS só em produção e `poweredByHeader: false`.
- **Rate limit no banco**, tabela `RateLimit` (a mesma do Better Auth, com `storage: "database"`): na Vercel cada
  instância tem a própria memória. As server actions usam `hit()` em `src/server/security/rate-limit.ts`, um
  único UPSERT atômico, janela fixa, chave com prefixo `app:`. Por usuário: aposta 30/min, cash out 20/min,
  favorito 60/min, depósito e limites 10/min, admin 60/min. Por IP: exata/trifeta 60/min (não exige conta e
  grava no banco) e conexões novas do SSE 30/min em produção (600 no dev, porque o E2E usa o mesmo localhost).
- **Cadastro:** 5 por hora por IP em produção; no dev fica a regra embutida do Better Auth (3 a cada 10 s), porque
  o E2E cria dezenas de contas. Um `customRules` condicional (`isProd ? {...} : {}`) derruba a inferência do
  campo `role` na sessão: o objeto fica sempre presente, só os valores mudam.
- **+18 no servidor:** hook `before` do Better Auth recusa `/sign-up/email` sem `adult: true` (código
  `ADULT_REQUIRED`). Cadastro pelo Google não passa por esse hook: fica como limitação conhecida da demo
  (o Google só entra com as chaves no `.env`).
- **Trava da carteira** (`lockWallet`, `SELECT … FOR UPDATE`) antes de conferir limite de jogo responsável na
  aposta e no depósito: os limites somam o que já aconteceu, e sem a trava dois pedidos juntos liam o mesmo uso.
- **Aceito, sem mudança:** a mensagem "já existe uma conta com este e-mail" revela cadastro. Esconder exigiria
  verificação por e-mail (envio de e-mail), fora do escopo de uma demo; o login não revela. A chave da Odds API
  vai na URL porque a API não aceita cabeçalho; os erros mascaram `apiKey=` e os logs mostram só nome e
  mensagem do erro, nunca o objeto.

## D29 — Acessibilidade da fase 16 e limite de sessão por atividade (12/12/2026)

Saiu da revisão de acessibilidade e da revisão de lógica da fase 16.

- **Limite de sessão por atividade, não por login:** a sessão de jogo começa na primeira aposta de uma sequência em
  que cada aposta veio menos de 30 min depois da anterior (`sessionStart` em `domain/responsible/limits.ts`, lido
  das apostas das últimas 24 h). Antes contava desde o login, e sair e entrar de novo zerava o limite. Passou do
  tempo, a aposta só volta depois de 30 min sem apostar.
- **`RadioChips`** (`components/ui/radio-chips.tsx`): grupo de rádio do padrão APG, tabindex móvel, setas, Home/End,
  opção desabilitada pulada. Usado no tipo de aposta do bilhete e no tipo de exótica da corrida.
- **Nome do botão de odd:** quando o rótulo visível é curto ("1", "X", "2"), o leitor de tela ouve
  "Time, Resultado final" (`srLabel`, o visível fica `aria-hidden`).
- **Foco:** remover uma seleção leva o foco ao próximo "remover" (ou ao topo do bilhete); apostar leva ao recibo;
  o sheet do bilhete, fechado vazio, devolve o foco ao `#conteudo`; o cash out leva o foco às frações, de volta
  ao botão e ao resultado.
- **Live regions sempre montadas** (`role="alert"`/`role="status"` com `empty:hidden`): montar a região junto com o
  texto faz o leitor perder o aviso. O aviso de odd mudada é uma região `polite` própria, só com o que mudou.
- **Erro de valor:** `aria-invalid` e `aria-describedby` no campo; a dica (saldo, mínimo) não é live.
- **Pausa (WCAG 2.2.2):** botão de parar no fundo 3D da landing e na pista da corrida, além do
  `prefers-reduced-motion`.
- **Anel de foco** com `ring-offset` nos chips e `py-1` nas faixas roláveis (o anel era cortado pelo overflow).
- **"Marcar todas como lidas" em `<form action>`:** com `onClick`, um clique antes da hidratação se perdia; o
  formulário é enviado mesmo sem JS.
- **E2E com 4 workers:** o servidor único enfileira renders. `/esportes/futebol` custa ~0,55 s de CPU e gera
  385 KB de HTML (2 pedidos juntos: 1,1 s; 4: 2,4 s; 8: 4,5 s, medido com curl). O teste mais longo
  (limite de perda) ganhou `test.slow()`. O peso da página fica para a etapa do Lighthouse.

## D30 — Central de jogos (fase 16b): entrada direta, abas e leituras únicas por pedido (12/12/2026)

- **Logado cai na central:** `src/proxy.ts` (o `middleware` do Next 16) redireciona `/` para `/esportes` quando
  há cookie de sessão (`getSessionCookie`, checagem otimista só do cookie). O login, o cadastro, o Google e o
  `/entrar` logado também mandam para `/esportes`. A landing segue sendo a porta de quem não entrou.
- **Abas Ao vivo / Próximos (Radix Tabs):** "Próximos" é a aba padrão, porque é onde a aposta pré-jogo acontece e
  nem sempre há jogo ao vivo. A aba "Ao vivo" mostra a contagem. Quem quer só o ao vivo tem o `/ao-vivo`.
- **Coluna fixa de data/hora (`w-14`)** à esquerda de cada linha ("Hoje"/"Amanhã"/"dd/mm" + hora), com a liga
  embaixo dos times. A odd fica com rótulo e valor na mesma linha; empilha só abaixo de 4,5rem (container query).
- **Cassino:** por enquanto só a porta de entrada (aba do menu, chip na faixa de esportes e página "em
  construção" honesta com os jogos planejados). Os jogos são a fase 16c.
- **`cache()` do React em `getSession`, `getViewer` e `listSportsNow`:** cada página lia a sessão 3 vezes e os
  esportes 2–3 vezes (layout, menu, chips, página). Com 4 workers no E2E isso estourava os 5 s de espera.
- **Catálogo vence:** os páreos do seed ficam a no máximo ~5 h do momento em que ele rodou. Depois disso o turfe
  fica sem próximos e o E2E do turfe falha. Rodar `pnpm db:seed` antes da suíte quando o seed tiver mais de
  algumas horas.
- **Visão geral em 2 consultas (`listUpcomingBySport`):** com o cadastro caindo em `/esportes`, todo E2E passou a
  renderizar a página mais pesada logo depois de criar a conta, e a suíte do desktop foi de 0 para 4–8 falhas
  (medido contra o commit anterior, mesma máquina e mesmo banco; voltar o destino para "/" zerava a diferença).
  Causa: 7 consultas completas, uma por esporte, em fila no pool de 1 conexão (~550 ms). Agora uma consulta leve
  (id + esporte) escolhe os 5 de cada esporte e uma completa carrega só eles (~145 ms): `/esportes` foi de ~0,72 s
  para ~0,31 s por pedido.

## D31 — Cassino (fase 16c): sorteio verificável próprio e a mesma carteira do esporte (12/12/2026)

- **Provably fair escrito aqui (~40 linhas sobre `node:crypto`):** os pacotes de npm encontrados
  (probably-fair, node-provably-fair, fair-random) têm manutenção incerta, e os repositórios de cassino têm
  licença confusa ou são web3. O esquema é o padrão do mercado: `HMAC-SHA256(chave = semente do servidor,
  mensagem = "semente do jogador:nonce:bloco")`, 4 bytes por número (÷ 2³²). O hash da semente do servidor
  aparece antes; a semente só é revelada quando o jogador troca o par. Domínio em `src/server/domain/casino`.
- **Uma semente ativa por pessoa**, garantida pela trava da carteira (`lockWallet`): a criação e a troca
  rodam dentro da mesma transação que trava. O nonce sobe 1 por rodada; `@@unique([seedId, nonce])` barra
  rodada repetida, e `@@unique([userId, clientRequestId])` deixa o giro idempotente.
- **Mesma carteira, mesmo extrato:** a rodada lança `STAKE` e `PAYOUT` com `refType: "CasinoRound"`. Por isso
  o limite de perda, o limite por aposta, a autoexclusão e a pausa valem para o cassino sem código novo (o
  guarda roda dentro da transação, depois da trava). O extrato mostra "Aposta no cassino" / "Prêmio no cassino".
- **Relógio da sessão conta rodadas:** `playSessionStart` junta apostas e rodadas. A tela mostra "Jogando há N
  minutos" com link para os limites. Não há giro automático, nem "quase ganhou" inventado.
- **O saldo do cabeçalho só atualiza depois de a roda parar:** a ação não chama `refresh()` no sucesso, senão o
  saldo entregaria o resultado antes da animação. O `router.refresh()` vem com a revelação. Em bloqueio por
  limite, atualiza na hora.
- **Jogo de várias etapas (blackjack, mines):** a troca de sementes precisa ser recusada enquanto houver rodada
  aberta, senão a semente seria revelada com a mão ainda em jogo.
- **Acessibilidade da mesa:** o nome acessível de cada casa contém o texto visível ("2 : 1: 1ª coluna, paga 3
  vezes", WCAG 2.5.3), e o selo com o valor da ficha fica fora do botão (dentro, o axe o conta como texto
  visível). A roda é decorativa (`aria-hidden`); o resultado sai numa região `role=status`. As coordenadas do SVG
  são arredondadas em 2 casas: Node e navegador divergiam no último dígito do seno (erro de hidratação).

## D32 — Blackjack (fase 16c): rodada aberta no banco e baralho infinito (12/12/2026)

- **Regra da mesa:** baralho infinito (cada carta é `fairInt(float[índice], 52)`, na ordem jogador, banca,
  jogador, banca fechada, depois na ordem pedida); a banca confere o blackjack antes (qualquer blackjack encerra);
  blackjack paga 3:2; banca para em todo 17; dobrar com as duas primeiras (também após dividir); dividir uma vez,
  par de mesmo valor; ases divididos levam uma carta; sem seguro e sem desistência. Baralho infinito dispensa
  guardar o sapato e deixa cada carta conferível sozinha.
- **RTP medido, não copiado:** 99,53% em 4 milhões de mãos com a estratégia básica (simulação no Vitest; o teste
  roda 400 mil, faixa 98,6–100,2%). Constante `BLACKJACK_RTP_BPS = 9950`.
- **Rodada aberta:** `CasinoRound.open` + `settledAt`; o estado inteiro (com a carta fechada) fica em `outcome` e
  só sai do servidor por `viewOf`, que esconde a carta virada até o fim. Uma rodada aberta por jogo; ela barra
  nova mão e troca de semente (`OPEN_ROUND`). A página retoma a mão aberta.
- **Cada ação é uma transação com a carteira travada:** dobrar e dividir lançam outro `STAKE` e passam pelo guarda
  do jogo responsável com o valor extra. `step` (ações já vistas pela tela) torna a ação idempotente: clique
  duplo ou outra aba devolvem o estado atual sem mexer em nada.
- **Cartas com face branca nos dois temas** (borda `neutral-500`, 3:1 no branco), naipe vermelho em `red-700`
  (texto AA no branco); cada carta é `role=img` com o nome em português ("Ás de ouros").


## D33 — Postgres local de verdade com `embedded-postgres` (substitui a D09) (12/12/2026)
**Escolhida pelo usuário.** O `prisma dev` (D09) **atende uma conexão por vez** (doc do Prisma). Com o site e um script
de teste no banco ao mesmo tempo, as consultas se misturavam: erros 08P01/26000 de prepared statement e E2E travado
por minutos. Era a causa dos erros "08P01" pendentes da fase 16 e do pool de 1 conexão da D14.
- **`embedded-postgres` 17.9** (código MIT, binários Apache 2.0, do projeto zonky): Postgres 17 de verdade, sem Docker e
  sem instalador; 17 para ficar na versão do Neon. `scripts/db.mts` (`pnpm db:up | db:down | db:status`): cluster em
  `.pgdata/` (fora do git), porta 54320 só em localhost, bancos `crava` e `crava_shadow` (banco-sombra).
- **Da biblioteca só o `initialise()` e o cliente.** O `start()` dela derruba o banco quando o script termina; subir e
  descer é com o `pg_ctl` que vem junto. No `start`, saída do processo em `ignore`: com pipe/inherit o Node espera a
  saída do servidor fechar e trava (Windows). `initdb` com `--encoding=UTF8 --locale=C`: no Windows ele pega WIN1252, e
  o seed quebra no "−" dos handicaps.
- **Pool do Prisma volta a 10** em todo lugar. Script de build liberado em `allowBuilds` (só recria symlinks; no
  Windows a lista é vazia).
- **Medido:** E2E completo caiu de ~5 min (com falhas por tempo) para ~1,3 min, verde 3 vezes seguidas.
- **O banco antigo não foi migrado:** o novo nasceu do seed. Contas criadas à mão no banco do `prisma dev` ficaram lá.
- **Descartados:** PostgreSQL instalado no Windows (serviço sempre ligado, instalação manual), manter o `prisma dev`
  com 1 worker (lento e os erros continuavam).

## D34 — E2E da jornada e o que a velocidade nova revelou (12/12/2026)
- **Jornada completa** (`journey.spec.ts`): cadastro → múltipla → cash out de metade → ao vivo → liquidação → extrato.
  Usa dois jogos só dela (`scripts/e2e-fixture.mts`: copia jogos futuros do seed com `details.e2e = true`) e anda o
  relógio deles (`shift`), para a liquidação não depender da hora; o teardown apaga. O cash out vem antes do ao vivo
  porque no jogo rolando o mercado pode estar suspenso. O resultado sai da semente: o teste aceita ganhou ou perdeu e
  confere que o saldo fecha a conta.
- **Bug real — foco do bilhete:** o efeito de foco roda sem dependências; um efeito atrasado de outra renderização
  rodava no clique seguinte e gastava o pedido antes da remoção. O pedido agora leva a contagem esperada (~1 em 24 →
  0 em 48).
- **Bug real — cash out total:** a aposta sai de "Em aberto", o cartão some com a mensagem e o foco ia para o
  `<body>`. Agora a confirmação vai para um aviso no topo da página (`PageAnnouncer`), com o foco.
- **Testes, não o app:** o React deixa cada trecho de streaming num `div hidden#S:n` até pô-lo no lugar (até 7 por
  ~1 s na roleta); o `getByTestId` achava a cópia oculta. `tests/e2e/fixtures.ts` faz `goto`/`reload` esperarem o
  streaming acabar; todos os specs importam o `test` de lá. Também: `<title>` chega depois (axe espera por ele),
  `openSlip` único em `helpers.ts` espera o bilhete aparecer, e o ao vivo usa IP próprio (limite de 30 conexões SSE
  por minuto por IP em produção).

## D35 — Catálogo rolante (12/12/2026)

O seed monta o catálogo em volta do "agora" e não pode rodar de novo com aposta gravada: em poucos dias o site
ficava sem jogo. Agora o cron diário (`/api/cron/sync`) e o `pnpm db:roll` chamam `rollCatalog`:

- **Grade por (competição, dia local de Brasília)**, pura em `src/server/seed/roll.ts`: mesmos participantes e
  mercados do seed, horários fixos por competição (MMA só aos sábados, turfe 6 páreos por hipódromo). Ids fixos
  (`r20261214_co_futebol_liga-a_0`, `…_m3`, `…_s1`): rodar de novo não duplica. Dia que já tem jogo da competição
  é pulado; horário que já passou não é criado. Resultado sai da `simSeed`, como em todo jogo fictício (D04).
- **Horizonte de 7 dias**: o cron da Vercel Hobby roda 1×/dia, então sempre há uma semana à frente.
- **Limpeza do que passou de 14 dias sem aposta** (Neon grátis tem 0,5 GB): partida perde os mercados, mas fica com
  o placar, porque a tabela, a forma e o confronto direto são calculados dos jogos encerrados (`catalog/stats.ts`).
  A primeira versão apagava o evento inteiro e encolheria a tabela — pego antes do commit. Páreo sai inteiro.
  Evento com aposta fica intacto; o `BetLeg` sem cascata trava o apagamento de qualquer jeito.
- Competição de provider (fora da grade) não rola. Margem lida do `Setting`, com o padrão do seed se faltar.
- Efeito colateral aceito: as ligas ganham jogos fora das rodadas do turno, então "jogos disputados" fica desigual
  entre os times. Para uma demo, vale mais nunca faltar jogo.

## D36 — Lighthouse da página do esporte (12/12/2026)

Medido em `/esportes/futebol` (Lighthouse 12; celular e desktop) no site publicado e no build local com o catálogo
rolante:

| | Desempenho | Acessib. | Boas práticas | SEO | Elementos |
|---|---|---|---|---|---|
| Publicado, desktop | 97 | 100 | 100 | 90 | 1.740 |
| Publicado, celular | 70 | 100 | 100 | 90 | 1.733 |
| Local com catálogo rolante, antes | 65 | 100 | 100 | 90 | 2.535 |
| Local, lista em 30 | 72 | 100 | 100 | 90 | 1.538 |

- **Corrigido:** a lista "Próximos" da página do esporte caiu de 60 para 30 jogos, com aviso que leva às
  competições (lá a lista é completa). HTML de 435 para 274 KB descomprimidos.
- **Não é do site:** o Kaspersky deste PC intercepta o HTTPS e entrega o HTML **sem compressão** ao Chrome, até em
  `localhost` (o `curl` recebe brotli de 26 KB da Vercel). Isso infla FCP/LCP do celular; o número real é melhor,
  falta medir fora deste PC (PageSpeed Insights estourou a cota anônima do dia). Bloquear `*kaspersky-labs.com*`
  tira o script dele, mas não devolve a compressão.
- **SEO 90 não é defeito:** com `generateMetadata` assíncrono o Next 16 manda `<title>`/description por streaming no
  `<body>`; o Lighthouse 12 não se anuncia como robô e só procura no `<head>`. Robôs de HTML (Bing, redes sociais)
  recebem no `<head>` (`htmlLimitedBots`); o Googlebot roda JS.

**Outras telas, no site publicado** (desempenho/acessib./boas práticas/SEO):

| Tela | Celular | Desktop |
|---|---|---|
| `/` | 88/100/100/100 | 95/100/100/100 |
| `/evento/…` | 86/100/100/90 | 99/100/100/90 |
| `/cassino` | 89/100/100/100 | 99/100/100/100 |
| `/cassino/roleta` | 84/100/100/100 | 99/100/100/100 |
| `/entrar` | 90/100/96/100 | 100/100/96/100 |

- **CLS 0,95 no evento (desktop) foi acaso:** 1ª medição logo depois do deploy, a frio. Repetida 2 vezes: 99 e CLS 0;
  no Playwright, 0,002 com rede lenta.
- **Boas práticas 96 no `/entrar`:** o zod v4 testa `Function("")` no 1º parse para decidir se compila; o CSP
  bloqueia e registra a violação. Não quebrava nada; `z.config({ jitless: true })` em `auth-forms.ts` desliga o teste.

## D37 — Crash e Mines (fase 16c): rodada individual, margem no `Setting` e GGR no admin (12/12/2026)

- **Bases pesquisadas:** nenhuma pronta servia inteira. Repositórios de crash/mines eram sem licença, Solana ou 3D;
  o crate `fair` e os verificadores (MIT) serviram só de referência de fórmula; o crashdle (MIT) inspirou o canvas
  com `requestAnimationFrame`. O código é daqui, em cima do `fairFloats` da D31.
- **Crash individual, não coletivo:** cada aposta tem a sua rodada, sorteada pelo par de sementes do jogador. Um
  crash coletivo pediria rodada global, cron/worker e sementes em cadeia — peso grande para uma demo de portfólio.
  - Queda: `(1 − margem) / (1 − r)` em centésimos, conta em inteiros (`k = r·2³²`), entre 1,00× e 1.000×.
    Chance de chegar a m = 0,99/m, então qualquer alvo devolve 99% (Vitest: grade de 1 milhão e 200 mil rodadas).
  - Curva `e^(0,00006·ms)`; **vale o relógio do servidor**: saque manual ganha se chegar antes de `msToReach(queda)`.
  - Fim da rodada **preguiçoso**: qualquer leitura (página, nova aposta, espera) fecha a rodada vencida, com
    `settledAt` = instante real do fim. Rodada esquecida fecha sozinha na próxima visita.
  - A tela espera o fim por **rota GET com long-poll** (`/api/casino/crash`, até 20 s, limite próprio de taxa), não
    por server action: as actions do Next rodam em fila por cliente e a espera travaria o botão de sacar.
  - O ponto de queda só vai para o navegador depois do fim (`crashView`).
- **Mines:** 25 casas, 1–24 minas sorteadas sem reposição. Prêmio = aposta × (1 − margem) × C(25,k)/C(25−m,k), em
  BigInt, com o teto de 1.000.000 de créditos do bilhete (ao chegar nele, sai sozinho). RTP exato de 99% em qualquer
  estratégia. `steps` no pedido descarta clique repetido; minas só aparecem no fim.
- **Margem no `Setting` `casinoEdgeBps`** (padrão 100 = 1%, de 0 a 5%), editável no admin com auditoria. Vale para
  crash e mines; a margem de cada rodada fica gravada nela, para a conferência. Roleta e blackjack têm margem da regra.
- **Admin:** tabela do cassino com rodadas, apostado, pago, GGR e RTP real × teórico por jogo (30 dias).
- **Sorteios fora das regras (`draws.ts`):** as telas importam os módulos de regra; quando eles importavam `fair.ts`
  (node:crypto), o Next embutia um polyfill de crypto de ~450 KB nas 4 páginas do cassino (já acontecia com roleta e
  blackjack). Os sorteios foram para `draws.ts`, e o ESLint barra `fair`/`draws` em `components`, `hooks` e `lib`.

## D38 — Contas demo para quem visita o portfólio (12/12/2026)

- **Duas contas com senha pública** na tela de entrar, com um clique: `demo@crava.example` (jogador) e
  `admin@crava.example` (admin só leitura), senha `crava-demo-2026`. Domínio `.example` (reservado, RFC 2606): não
  existe caixa de e-mail de ninguém por trás. Constantes em `src/lib/demo.ts` (puro, as telas usam);
  criação/restauração em `src/server/demo/demo.ts`.
- **Ninguém tranca a conta para os outros:** hook `before` do Better Auth recusa (403 `DEMO_LOCKED`) troca de senha,
  de e-mail, apagar conta, revogar sessões e vincular conta. Limites e autoexclusão recusam na action, com aviso na
  tela. Apostar e jogar valem normalmente.
- **Admin demo só lê:** todas as ações do admin recusam com aviso; faixa fixa no topo do painel. Nome e e-mail das
  outras contas aparecem mascarados (usuários, risco, auditoria) e a busca é só por nome, para não dar para
  descobrir e-mail tentando.
- **Restauração diária:** o cron (`/api/cron/sync`) e `pnpm db:demo` criam as contas se faltarem e devolvem senha,
  papel, limites zerados e saldo a 1.000 créditos (lançamento `ADJUST`/`DemoReset` no extrato). Idempotente.
  Hash estragado faz o `verifyPassword` lançar erro: tratado como senha errada e regravado.
- **E2E:** o `global-setup` restaura as contas uma vez (num `beforeAll` seriam 4 scripts disputando o mesmo e-mail);
  cada teste entra de um IP fictício (`freshIp`), por causa do limite de 3 logins a cada 10 s por IP.

## D39 — Caça-níquel de 3 rolos com tabela fixa (12/12/2026)

- **Mecânica de fita, não de sorteio por símbolo:** cada rolo é uma fita de 32 posições (13 cerejas, 8 trevos,
  5 sinos, 3 estrelas, 2 diamantes, 1 raio); o HMAC dá uma parada por rolo (`slotStops` em `draws.ts`). A chance
  de cada símbolo é a quantidade dele na fita, e os vizinhos que aparecem acima e abaixo são os da própria fita:
  o que se vê é exatamente o que foi sorteado.
- **Uma linha, da esquerda:** paga três iguais ou os dois primeiros iguais. Retorno exato 31.998 / 32.768 = 97,65%
  (o teste conta as 32³ combinações), 26,6% dos giros pagam algo. Teto de 1.000.000 de créditos.
- **Tabela fixa, fora da margem do admin (`casinoEdgeBps`):** como a roleta. Escalar os prêmios pela margem daria
  multiplicadores quebrados na tela; o admin mostra 97,65% como teórico.
- **Arte:** ícones do Lucide (cereja, trevo, sino, estrela, diamante, raio), nada de símbolo de máquina real. Cor
  ajuda, mas o formato do ícone é que diferencia. Rolos girando ficam `aria-hidden`; o resultado vai para a
  região `status` e o rótulo dos rolos diz a linha. Com `prefers-reduced-motion`, o resultado aparece direto.
- **Saldo só depois que os rolos param** (`router.refresh` no fim da animação), como na roleta.

## D40 — Por que não há jogos de fornecedor (Aviator, Fortune Tiger, cassino ao vivo...) (12/12/2026)

Os jogos que aparecem nas casas de verdade não são das casas: são de **fornecedores** (Pragmatic Play, Evolution,
PG Soft, Spribe etc.). Eles não entram aqui, por três motivos:

- **Contrato e licença:** o fornecedor só libera o jogo para operador licenciado, por contrato comercial,
  normalmente por um **agregador** pago (cobra por GGR). A integração usa carteira do operador com dinheiro real;
  não existe versão para portfólio. Os modos "demo" que esses jogos têm rodam no servidor do fornecedor e só podem
  ser embutidos por quem tem o contrato.
- **Cópia não serve:** refazer um desses jogos com outro nome (mesma mecânica identificável, arte, personagem ou
  som) é imitar produto e marca de terceiros. Vai contra a regra do projeto ("nada que imite marca ou layout de
  casa real") e pode infringir direito autoral.
- **Não daria para conferir:** o resultado de um jogo de fornecedor sai do servidor dele. Aqui todo sorteio é nosso
  e verificável (D31), e a margem é aberta; isso é o que o portfólio mostra.

**O que se faz no lugar:** jogos próprios em gêneros comuns (roleta, blackjack, crash, mines, caça-níquel, plinko),
com arte, som e animação próprios, sorteio verificável e RTP testado. Gênero e mecânica genérica (rolos, grade,
multiplicador que sobe) são livres; o que não se copia é o jogo específico de alguém.

## D41 — Plinko, som e vitrine do cassino (12/12/2026)

**Plinko:** 8, 12 ou 16 linhas × risco baixo/médio/alto (9 mesas). A bola desce por `rows` sorteios do par de
sementes (`plinkoPath`: float < 0,5 vai para a esquerda), então a casa final segue a binomial; a tabela de cada mesa
é simétrica, feita à mão com números redondos, e o teste confere que o RTP exato de **cada** mesa fica entre 98,5% e
99%. Pagamento com `floor` e o mesmo teto dos outros jogos. Escrito do zero: as bases achadas usam física
(matter-js, resultado não verificável) ou não têm sorteio conferível.
Na tela, várias bolas podem cair ao mesmo tempo; o saldo do cabeçalho só atualiza quando a última pousa (antes, ele
entregaria o resultado). Com movimento reduzido, a bola pousa direto.

**Som:** ZzFX (MIT, ~1 KB), sons sintetizados por parâmetros, sem arquivo de áudio. Carregado sob demanda no
primeiro som (ele cria o `AudioContext` ao importar). Ligado por padrão, botão "Som" em todos os jogos
(`aria-pressed`); a escolha fica no `localStorage` (`crava-sound`). Som nunca é a única pista: todo resultado também
sai em texto no `role="status"`.

**Vitrine:** o `/cassino` virou grade de cartões com capa (ícone do Lucide sobre brilho e pontos), nome e RTP. O RTP
vem das constantes do domínio; crash e mines leem a margem do `Setting` (dinâmico, em Suspense). Destaque de ganho no
caça-níquel (casa acesa, ícone pulando) com no máximo 3 repetições de animação (WCAG 2.2.2) e só com movimento
permitido.

## D42 — +18 também no cadastro pelo Google (13/12/2026)

O Google não informa a idade. Em vez de uma tela extra depois do login, a mesma caixa "Tenho 18 anos ou mais" do
`/cadastro` vale para o botão do Google: sem ela marcada, o botão aponta o erro e não sai da página. Marcada, a
confirmação vai no `additionalData` do `signIn.social`, que o Better Auth guarda no estado do OAuth e devolve na volta
(`getOAuthState()`).

No servidor, o `databaseHooks.user.create.before` só deixa nascer conta por dois caminhos (`mayCreateUser`, testado):
`/sign-up/email` (a caixa já é conferida no hook `before`) e `/callback/:id` com `adult: true` no estado. Qualquer
outro caminho que crie usuário (ex.: login por `idToken`) é recusado. Recusado, o Better Auth redireciona para o
`errorCallbackURL` (`/cadastro`) com `?error=ADULT_REQUIRED`, e a tela explica o que fazer.

No `/entrar` o botão do Google não manda a confirmação: quem já tem conta entra direto; quem não tem cai no
`/cadastro` com o aviso. Mesmo nível de confiança da caixa do e-mail (é autodeclaração, como em todo o projeto).
Não testado ponta a ponta no local: as chaves do Google estão só na Vercel. Conferir no site publicado.

## D43 — Chaves do Google não vão para o banco (13/12/2026)

O Better Auth grava na tabela `Account` as chaves que o Google devolve no login (`accessToken`, `refreshToken`,
`idToken`), em texto. A opção `account.encryptOAuthTokens` cifra só as duas primeiras: o `idToken` continuaria em
texto (conferido em `oauth2/link-account.mjs` da 1.7.30). Como o site só usa o login e nunca lê essas chaves depois,
os `databaseHooks.account.create/update.before` trocam as três por `null` (`withoutOAuthTokens`, testado). Num
vazamento do banco, não há chave do Google para levar. A página de Privacidade diz isso. Se um dia o site precisar
chamar uma API do Google em nome do usuário, trocar por `encryptOAuthTokens` e cifrar o `idToken` à mão.

## D44 — PageSpeed no site publicado e o erro #418 que só os robôs veem (13/12/2026)

PageSpeed Insights (celular), medido em pagespeed.web.dev porque a cota anônima da API estava esgotada:

| Tela | Desempenho | Acessib. | Boas práticas | SEO | FCP / LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|
| `/` | 100 | 100 | 96 | 100 | 0,9 s / 0,9 s | 0 ms | 0 |
| `/esportes/futebol` | 99 | 100 | 100 | 100 | 1,0 s / 1,0 s | 140 ms | 0 |

Confirma o que a D36 suspeitava: os 70 de desempenho medidos neste PC eram efeito do Kaspersky.

Os 96 de boas práticas na `/` são o erro React #418 (hidratação) no console. **Só aparece com user agent de robô**
(`Chrome-Lighthouse`, Googlebot etc.), em `/` e `/cassino`; navegador normal nunca dá o erro. Causa, conferida passo a
passo:
- o Next trata esses user agents como `htmlLimitedBots`: o servidor manda a página inteira de uma vez, sem a casca
  do PPR, e o cliente hidrata esperando esse formato (`isBot` em `root-error-boundary.js`);
- localmente (`next build` + `next start`) isso funciona: o robô recebe outro HTML (7 trechos pendentes em vez de 10)
  e não há erro;
- na Vercel, a resposta vem do cache da CDN (`x-vercel-cache: HIT`), que é a mesma casca servida às pessoas. O
  cliente em modo robô hidrata a casca errada e dá o #418.

É do par Next + cache da Vercel, não do nosso código. Ninguém de carne e osso é afetado. O robô também não perde
conteúdo, porque no modo robô o Next guarda o HTML original quando a hidratação falha (`GracefulDegradeBoundary`).
Decisão: não mexer. Mudar `htmlLimitedBots` não resolve, porque o cliente usa a lista fixa dele. Reavaliar quando
o Next atualizar.

## D45 — Risco ativo: odd que se move, limites por mercado e por perfil, atraso no ao vivo (13/12/2026)

Fase 18. Valores escolhidos por mim (o usuário deixou a escolha: "é portfólio, pode escolher, só deixa documentado").
Todos ficam no `Setting` de chave `riskRules` (JSON); sem ele, valem os padrões de `src/server/domain/risk/rules.ts`.
Campo inválido no JSON é ignorado e cai no padrão. Não há tela para editar: mexe-se no `Setting` (Prisma Studio).

| Regra | Padrão | O que faz |
|---|---|---|
| `moveMinHandleCents` | 200 créditos | abaixo disso no mercado, a odd não mexe |
| `moveFullHandleCents` | 5.000 créditos | a partir daqui o ajuste vale inteiro (antes, proporcional ao dinheiro) |
| `moveGainBps` | 50% | força do ajuste |
| `moveCapBps` | ±10% | o máximo que uma odd se afasta da do modelo |
| `maxStakePerMarketCents` | 500 créditos | quanto cada apostador pode pôr num mercado (somando todas as apostas) |
| `maxLiabilityPerSelectionCents` | 20.000 créditos | o máximo que a casa pagaria numa seleção (só simples) |
| `profileWindowDays` / `profileMinBets` | 30 dias / 10 apostas | janela e mínimo para perfilar |
| `watchRoiBps` → `watchFactorBps` | ROI ≥ 10% → limite × 50% | perfil "Vigiado" |
| `sharpRoiBps` → `sharpFactorBps` | ROI ≥ 25% → limite × 20% | perfil "Limitado" |
| `liveDelaySeconds` | 5 s | espera antes de aceitar aposta com seleção ao vivo |

**Odd que se move.** Camada por cima do modelo (D04 continua valendo): o deslocamento fica em `Selection.shiftBps`
(pontos-base sobre a odd do modelo), aplicado em `currentMarketOdds`, que é o único lugar onde se lê odd (catálogo,
SSE, bilhete, aposta, cash out). Depois de cada aposta e de cada cash out, `rebalanceMarkets` recalcula os mercados
tocados, na mesma transação. Conta (`oddShifts`, testada): com `p` a probabilidade implícita de cada lado, `P` a soma
(1 + margem), `q = p/P` a chance justa e `share` a fatia do dinheiro, a nova é `p + k·(share − q)·P`, com
`k = ganho × min(1, dinheiro/cheio)`. As diferenças somam zero, então a margem não muda; o teto de ±10% pode cortar
só a queda de um lado, e aí uma busca binária reduz as altas até a margem voltar a ser no mínimo a de antes. O
resultado desce para a escada de odds. Só vale em mercados de resultados que se excluem e cobrem tudo
(`BOOK_MARKET_TYPES`: resultado final, vencedor, total, ambas marcam, escanteios, cartões, vencedor do páreo). Conta
só o dinheiro das **simples abertas**, já descontado o que foi encerrado em cash out: na múltipla o risco depende das
outras pernas, e misturar daria um livro que não fecha.

**Limites.** Por mercado: soma do que o apostador já pôs em apostas com perna naquele mercado (simples, múltipla e
sistema contam), vezes o fator do perfil. Por seleção: o pagamento máximo da casa nas simples abertas; múltiplas
ficam de fora pelo mesmo motivo do livro. A conferência roda depois do `lockWallet`, então duas abas apostando juntas
não passam do limite. A mensagem diz quanto ainda cabe ("você ainda pode apostar até X").
O perfil olha as apostas liquidadas nos últimos 30 dias (mesma conta de resultado do admin: retornos + cash outs
parciais − apostado). Com menos de 10 apostas, é Normal.

**Atraso no ao vivo.** A ação `placeBetAction` espera 5 s quando alguma seleção está ao vivo e só então lê o relógio.
As conferências que já existiam (mercado fechou, odd mudou) recusam a aposta se algo aconteceu no meio. O bilhete
mostra "Confirmando aposta ao vivo…" nesse tempo.

**Fora de propósito.** As odds do Criar Aposta (builder) não se mexem: são calculadas na hora pela correlação, não
estão num mercado do livro. O admin (`/admin/risco`) ganhou "Resultado da casa por desfecho" (se sair X, quanto a
casa ganha ou perde, com a odd atual e a seta do deslocamento) e "Limites por perfil" (quem está Vigiado ou
Limitado e o limite de cada um).

**Nos testes.** Os E2E gravam regras próprias no `Setting` (`scripts/e2e-risk-rules.mts`, apagadas no teardown):
a odd só mexe acima de 400 créditos, senão as apostas pequenas de ~50 contas de teste mexiam a primeira linha e
outro teste recebia "as odds mudaram". O teardown também zera o `shiftBps` de mercados sem aposta simples aberta.
De quebra, os jogos da jornada passaram de +6 h para +60 dias: de madrugada eles eram as primeiras linhas da lista,
e outra spec apostava num jogo que a jornada encerrava no meio do teste.

## D46 — Depósito e saque simulados: Pix fictício, webhook assinado e idempotente, fila de saque (13/12/2026)

Escolhido de madrugada sem o usuário ("é portfólio, pode escolher, só deixa documentado"). Tudo continua sendo
crédito fictício: nenhum gateway, nenhum banco, nenhum dado pessoal coletado.

**Pix de mentira, de propósito.** A cobrança (`PixCharge`) gera um copia-e-cola que **não segue o padrão BR Code**:
`CRAVA-BET-DEMO|PIX-FICTICIO|NAO-PAGUE|txid=…|creditos=…`. Nenhum app de banco reconhece, então ninguém paga por
engano. O QR é desenhado com o `uqr` (MIT, 0.1.3, sem dependências): `encode()` devolve a matriz e a tela pinta um
`path` SVG, sem canvas nem imagem. A tela diz "Demonstração: este Pix é de mentira" acima do QR.

**Webhook como o de um PSP de verdade.** `POST /api/pix/webhook` com corpo `{id, type:"pix.paid", txid, amountCents}`
e assinatura HMAC-SHA256 de `timestamp.corpo` no cabeçalho `x-crava-signature: v1=<hex>`, com `x-crava-timestamp`.
Fora de 300 s: recusado (replay). Comparação com `timingSafeEqual`. Respostas: 401 assinatura, 400 corpo, 404 txid,
422 valor diferente, 409 vencida (e marca EXPIRED), 200 creditado ou 200 `duplicate:true`. Corpo acima de 4 KiB: 413;
rate limit de 60/min por IP. Segredo: `PIX_WEBHOOK_SECRET` se existir; senão HMAC(`BETTER_AUTH_SECRET`,
"crava-pix-webhook-v1") — o deploy não precisa de variável nova.

**Idempotência.** O crédito só acontece na troca PENDING → PAID, feita por `updateMany` com a condição no próprio
UPDATE: dois avisos simultâneos, um troca e o outro acha zero linhas. `webhookEventId` é único. Aviso repetido
responde 200 sem creditar, para o remetente parar de reenviar. Teste de banco com o mesmo aviso 2×, outro id de
evento para o mesmo txid e dois avisos em `Promise.all`: o saldo sobe uma vez só.

**Simular pagamento.** O botão "Simular pagamento (demo)" assina o evento no servidor e chama a mesma
`handlePixWebhook`, com id fixo `evt_<cobrança>` — clicar duas vezes é o mesmo aviso duas vezes. Só o dono da
cobrança simula (de outro usuário: 404).

**Regras escolhidas.** Valores 50/100/500/1.000 créditos (aceita de 10 a 5.000); cobrança vence em 30 min; no
máximo 3 esperando pagamento. Cobrança pendente **conta no limite de depósito** do jogo responsável e no teto de
saldo da demo, senão gerar 3 Pix e pagar depois furava os dois. O crédito entra como `DEPOSIT_PIX` no extrato, com
notificação "Pix recebido".

**Saque.** O valor sai do saldo **no pedido** (`WITHDRAWAL`), para não ser apostado enquanto espera; recusar devolve
(`WITHDRAWAL_REVERSAL`). Saque de 10 a 5.000, no máximo 3 na fila. Sem campo de chave Pix: seria dado pessoal real
numa demo. O admin aprova ou recusa em `/admin/pagamentos` — uma decisão só (UPDATE condicional), recusa exige motivo,
AuditLog `withdrawal.approve`/`withdrawal.reject`, notificação ao jogador. O admin demo só olha (nomes mascarados,
botões recusados). Quem está em **autoexclusão pode sacar**: por isso `/carteira` fica fora do grupo `(app)`, como o
Jogo responsável.

**Conciliação.** Função pura `reconcile`: Pix pagos contra lançamentos `DEPOSIT_PIX`, e saques (líquido: −valor;
recusado: 0) contra `WITHDRAWAL` + `WITHDRAWAL_REVERSAL`, nos últimos 30 dias, listando itens sem par. No admin,
diferença zero aparece com ✓; diferente de zero, em vermelho com ⚠.

## D47 — Login em duas etapas: app autenticador e códigos de recuperação (13/12/2026)

Plugin `twoFactor` do próprio Better Auth (1.7.30), em vez de biblioteca à parte: ele já entra no fluxo de login,
cifra os dados e limita tentativas. Escolhido de madrugada sem o usuário, como D45 e D46.

**Como funciona.** Em `/seguranca` (aba "Segurança" da conta, fora do grupo `(app)` pelo mesmo motivo da carteira),
a pessoa digita a senha e recebe o QR (`otpauth://`, desenhado pelo mesmo `QrCode` do Pix, agora em
`components/ui/qr-code.tsx`), a chave em grupos de 4 para digitar à mão e 10 códigos de recuperação. O 2FA **só liga
depois do primeiro código certo** (`skipVerificationOnEnable` fica no padrão, `false`): quem leu o QR errado não se
tranca fora. Ligado, entrar com e-mail e senha devolve `twoFactorRedirect`; o formulário manda para
`/entrar/verificacao`, que aceita o código do app (com "confiar neste aparelho por 30 dias") ou um código de
recuperação, que vale uma vez. Dá para gerar códigos novos (os antigos morrem) e desligar, sempre com a senha.

**Configuração.** `issuer: "Crava Bet"` (o nome que aparece no app); `storeBackupCodes: "encrypted"` — por padrão o
plugin guarda os códigos de recuperação em JSON aberto, e eles valem como senha. O segredo do TOTP já é cifrado.
Os dois usam o `BETTER_AUTH_SECRET`: trocá-lo depois tranca fora quem tem 2FA (anotado no PLANO). Limites do próprio
plugin, conferidos no código instalado: 3 chamadas a cada 10 s por IP em `/two-factor/*`, e a conta trava 15 min
depois de 10 códigos errados seguidos. O cookie da 2ª etapa vale 10 min.

**Fora de propósito.**
- **Contas demo** não ligam (`/two-factor/enable`, `disable`, `generate-backup-codes` e `get-totp-uri` entram no
  `DEMO_LOCKED_PATHS`, D38): um visitante trancaria a demo para todo mundo. A tela mostra o aviso; a API responde 403.
- **Login pelo Google** não passa pelo 2FA daqui (o plugin só intercepta `/sign-in/email`): a segunda etapa dessa
  conta é a do Google. Quem só tem Google vê essa explicação em `/seguranca` em vez do formulário (não há senha para
  confirmar).
- **Código por e-mail (OTP)** e passkey ficaram de fora: o site não envia e-mail (D03).
- O `verifyTOTP` da biblioteca aceita o mesmo código de novo dentro da janela (±30 s); não há lista de códigos já
  usados. Para a demo, aceitável; numa casa real, guardar o último contador aceito por conta.

**Testes.** E2E (`two-factor.spec.ts`): liga, lê a chave da tela e calcula o código como um app faria
(`tests/e2e/totp.ts`, RFC 6238 com `node:crypto`), confirma; sai e entra — sem o código não há sessão, código errado
dá erro, o certo entra; entra de novo com um código de recuperação; desliga. Outro teste: conta demo recebe 403 na
API. Mensagens de erro do plugin traduzidas em `authErrorMessage` (Vitest).

## D48 — Segurança do repositório no GitHub e CI (13/12/2026)

Conferido pela API do GitHub em 13/12/2026 (repositório público). **Nenhum alerta aberto** (Dependabot, CodeQL,
segredos).

| Item | Situação | Por quê |
|---|---|---|
| Secret scanning + push protection | ligado | barra push com chave ou senha (o `.env` nunca entra no git) |
| Dependabot alerts + security updates | ligado | o override do `effect` (pnpm-workspace.yaml) veio de um alerta dele |
| CodeQL, configuração padrão (semanal) | ligado | JavaScript/TypeScript |
| Licença | "todos os direitos reservados", só consulta | portfólio, não projeto aberto |
| **CI (GitHub Actions)** | **adicionado aqui** | ver abaixo |
| Ruleset `proteger-main`: bloqueia force push e exclusão da `main` | ligado pelo usuário em 13/12/2026 | um `push --force` errado apaga o histórico |
| Private vulnerability reporting | sugerido ao usuário (clique dele) | falha reportada em particular, não em issue pública |
| Dependabot version updates | recusado | um PR por biblioteca nova: barulho demais para portfólio |
| Padrões genéricos de segredo e checagem de validade | recusado | costumam pedir o Secret Protection pago; o push protection cobre o principal |
| Copilot code review | recusado | exige plano pago |
| Exigir PR na `main` | recusado | projeto de uma pessoa, commit direto |

**CI** (`.github/workflows/ci.yml`): a cada push na `main` e a cada PR roda `lint`, `typecheck` e `pnpm test`
(unidade e banco) contra um Postgres 17 em container, com `migrate deploy` e o seed do projeto. Grátis em
repositório público. O segredo do Better Auth ali é só de teste. Fora do CI:
- **E2E (Playwright):** precisa de servidor, navegador e jogos com horário controlado; roda local com `pnpm e2e`.
- **`format:check`:** 10 arquivos fora do padrão do Prettier em 13/12/2026; entra quando forem formatados.
