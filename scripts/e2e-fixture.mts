import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

/**
 * Jogos de futebol só do E2E da jornada, para a liquidação não depender do relógio do seed:
 *   create            copia dois jogos futuros do seed (times, mercados, odds) e imprime os ids em JSON
 *   shift <min> <ids> muda o início para `min` minutos atrás (negativo = no futuro): ao vivo, encerrado...
 *   clean             apaga os jogos do teste (o teardown chama depois de apagar as contas de teste)
 * Os jogos levam `details.e2e = true` e externalIds nulos: são simulados, como os do seed.
 */
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL não definida");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 1 }) });
const [cmd, ...args] = process.argv.slice(2);
const E2E = { path: ["e2e"], equals: true } as const;

async function create() {
  const sources = await prisma.event.findMany({
    where: {
      kind: "MATCH",
      status: "SCHEDULED",
      startsAt: { gt: new Date(Date.now() + 3 * 3600_000) },
      competition: { sport: { slug: "futebol" } },
      markets: { some: { type: "MATCH_RESULT", status: "OPEN" } },
    },
    orderBy: { startsAt: "asc" },
    take: 2,
    include: { participants: true, markets: { include: { selections: true } } },
  });
  if (sources.length < 2) throw new Error("o seed não tem dois jogos de futebol futuros");

  const ids: string[] = [];
  for (const src of sources) {
    const ev = await prisma.event.create({
      data: {
        competitionId: src.competitionId,
        kind: src.kind,
        name: src.name,
        // Longe no futuro: em +6 h, de madrugada (catálogo vazio até de manhã), eram as primeiras linhas da lista, e
        // outra spec apostava num jogo que a jornada encerrava no meio do teste ("seleções fecharam").
        startsAt: new Date(Date.now() + 60 * 24 * 3600_000),
        details: { ...(src.details as object | null), e2e: true },
        simSeed: Math.floor(Math.random() * 2 ** 31),
        participants: {
          create: src.participants.map((p) => ({
            participantId: p.participantId,
            role: p.role,
            number: p.number,
          })),
        },
        markets: {
          create: src.markets.map((m) => ({
            type: m.type,
            lineX100: m.lineX100,
            playerId: m.playerId,
            source: m.source,
            marginBps: m.marginBps,
            sortOrder: m.sortOrder,
            selections: {
              create: m.selections.map((s) => ({
                code: s.code,
                label: s.label,
                oddMilli: s.oddMilli,
                probability: s.probability,
                sortOrder: s.sortOrder,
              })),
            },
          })),
        },
      },
    });
    ids.push(ev.id);
  }
  console.log(JSON.stringify(ids));
}

async function shift() {
  const [minutes, ...ids] = args;
  const min = Number(minutes);
  if (!Number.isFinite(min) || !ids.length) throw new Error("uso: shift <minutos atrás> <ids...>");
  const { count } = await prisma.event.updateMany({
    where: { id: { in: ids }, details: E2E },
    data: { startsAt: new Date(Date.now() - min * 60_000) },
  });
  if (count !== ids.length) throw new Error(`só ${count} de ${ids.length} jogos do teste achados`);
}

async function clean() {
  const { count } = await prisma.event.deleteMany({ where: { details: E2E } });
  console.log(`[teste] ${count} jogos de teste apagados`);
}

try {
  if (cmd === "create") await create();
  else if (cmd === "shift") await shift();
  else if (cmd === "clean") await clean();
  else throw new Error("uso: e2e-fixture.mts create | shift <min> <ids...> | clean");
} finally {
  await prisma.$disconnect();
}
