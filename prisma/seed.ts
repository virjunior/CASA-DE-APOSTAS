import "dotenv/config";
import { prisma } from "../src/server/db/prisma";
import { buildCatalog } from "../src/server/seed/catalog";

/** Semente fixa: o catálogo é o mesmo em qualquer máquina; só os horários andam com o relógio. */
const SEED = Number(process.env.SEED ?? 20261211);

async function main() {
  const c = buildCatalog({ seed: SEED, now: new Date() });

  await prisma.$transaction(
    async (tx) => {
      // Apaga o catálogo (as cascatas levam eventos, mercados, seleções, classificação, corredores).
      // Apostas e usuários não existem antes da fase 3; quando existirem, o seed não deve rodar sobre eles.
      const bets = await tx.bet.count();
      if (bets > 0)
        throw new Error(`há ${bets} apostas no banco: o seed apagaria o catálogo delas`);
      // RaceRunner aponta para cavalo/jóquei sem cascata (Restrict): sai antes, senão a cascata do Sport trava.
      await tx.raceRunner.deleteMany();
      await tx.sport.deleteMany();

      await tx.sport.createMany({ data: c.sports });
      await tx.competition.createMany({ data: c.competitions });
      await tx.participant.createMany({ data: c.participants });
      await tx.event.createMany({ data: c.events });
      await tx.eventParticipant.createMany({ data: c.eventParticipants });
      await tx.market.createMany({ data: c.markets });
      await tx.selection.createMany({ data: c.selections });
      await tx.standing.createMany({ data: c.standings });
      await tx.raceRunner.createMany({ data: c.raceRunners });
      for (const s of c.settings) {
        await tx.setting.upsert({ where: { key: s.key }, update: { value: s.value }, create: s });
      }
    },
    { timeout: 60_000 },
  );

  const live = c.events.filter((e) => e.status === "LIVE").length;
  console.log(
    `seed ok (semente ${SEED}): ${c.sports.length} esportes, ${c.competitions.length} competições, ` +
      `${c.participants.length} participantes, ${c.events.length} eventos (${live} ao vivo), ` +
      `${c.markets.length} mercados, ${c.selections.length} seleções, ${c.raceRunners.length} corredores`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
