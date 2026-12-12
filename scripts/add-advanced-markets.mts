import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { HOUSE_MARGIN_BPS } from "../src/server/seed/catalog";
import { eloWinProbability } from "../src/server/domain/odds/models";
import { EXOTIC_MARGIN_BPS } from "../src/server/domain/odds/exotic";
import {
  footballAdvancedMarkets,
  mmaMethodMarket,
  type MarketSpec,
} from "../src/server/domain/odds/markets";

/**
 * Fase 9: acrescenta os mercados novos (asiático, placar exato, escanteios, cartões, artilheiro, método
 * no MMA) aos jogos que já estão no banco. O seed recusa rodar com apostas gravadas; isto não mexe em
 * nada que existe e pode rodar de novo sem duplicar (pula o evento que já tem o mercado).
 */
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL não definida");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 1 }) });

try {
  const events = await prisma.event.findMany({
    where: {
      status: { notIn: ["FINISHED", "CANCELLED"] },
      competition: { sport: { slug: { in: ["futebol", "mma", "turfe"] } } },
      // Jogo com odd de provider real fica só com o que o provider manda: mercado do motor ao lado
      // dele teria preço sem ligação com o mercado de verdade.
      markets: { none: { source: "PROVIDER" } },
    },
    select: {
      id: true,
      competition: { select: { sport: { select: { slug: true } } } },
      participants: {
        select: {
          role: true,
          participantId: true,
          participant: { select: { name: true, rating: true } },
        },
      },
      markets: { select: { type: true, sortOrder: true } },
    },
  });

  let added = 0;
  for (const ev of events) {
    const side = (role: "HOME" | "AWAY") => {
      const p = ev.participants.find((x) => x.role === role);
      return p && { id: p.participantId, name: p.participant.name, rating: p.participant.rating };
    };
    const home = side("HOME");
    const away = side("AWAY");
    const specs: MarketSpec[] =
      ev.competition.sport.slug === "turfe"
        ? (["RACE_EXACTA", "RACE_TRIFECTA"] as const).map((type) => ({
            type,
            lineX100: null,
            marginBps: EXOTIC_MARGIN_BPS,
            selections: [],
          }))
        : !home || !away
          ? []
          : ev.competition.sport.slug === "futebol"
            ? footballAdvancedMarkets(home, away, HOUSE_MARGIN_BPS)
            : [
                mmaMethodMarket(
                  home,
                  away,
                  eloWinProbability(home.rating, away.rating),
                  HOUSE_MARGIN_BPS,
                ),
              ];
    const have = new Set(ev.markets.map((m) => m.type));
    let order = Math.max(-1, ...ev.markets.map((m) => m.sortOrder)) + 1;
    for (const spec of specs) {
      if (have.has(spec.type)) continue;
      await prisma.market.create({
        data: {
          eventId: ev.id,
          type: spec.type,
          lineX100: spec.lineX100,
          marginBps: spec.marginBps,
          sortOrder: order++,
          selections: {
            create: spec.selections.map((s, i) => ({
              code: s.code,
              label: s.label,
              oddMilli: s.oddMilli,
              probability: s.probability,
              sortOrder: i,
            })),
          },
        },
      });
      added++;
    }
  }
  console.log(`[mercados] ${added} mercados novos em ${events.length} eventos`);
} finally {
  await prisma.$disconnect();
}
