-- AlterTable
ALTER TABLE "CasinoRound" ADD COLUMN     "open" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "settledAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "CasinoRound_userId_open_idx" ON "CasinoRound"("userId", "open");


-- Rodadas que já existiam são todas instantâneas (roleta): acabaram quando foram criadas.
UPDATE "CasinoRound" SET "settledAt" = "createdAt" WHERE "settledAt" IS NULL;
