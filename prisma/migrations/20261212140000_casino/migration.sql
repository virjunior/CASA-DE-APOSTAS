-- CreateEnum
CREATE TYPE "CasinoGame" AS ENUM ('ROULETTE', 'BLACKJACK', 'CRASH', 'MINES');

-- CreateTable
CREATE TABLE "CasinoSeed" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "serverSeed" TEXT NOT NULL,
    "serverSeedHash" TEXT NOT NULL,
    "clientSeed" TEXT NOT NULL,
    "nonce" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revealedAt" TIMESTAMP(3),

    CONSTRAINT "CasinoSeed_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CasinoRound" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "game" "CasinoGame" NOT NULL,
    "seedId" TEXT NOT NULL,
    "nonce" INTEGER NOT NULL,
    "stakeCents" INTEGER NOT NULL,
    "payoutCents" INTEGER NOT NULL DEFAULT 0,
    "bet" JSONB NOT NULL,
    "outcome" JSONB NOT NULL,
    "clientRequestId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CasinoRound_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CasinoSeed_userId_active_idx" ON "CasinoSeed"("userId", "active");

-- CreateIndex
CREATE INDEX "CasinoRound_userId_createdAt_idx" ON "CasinoRound"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "CasinoRound_game_createdAt_idx" ON "CasinoRound"("game", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CasinoRound_userId_clientRequestId_key" ON "CasinoRound"("userId", "clientRequestId");

-- CreateIndex
CREATE UNIQUE INDEX "CasinoRound_seedId_nonce_key" ON "CasinoRound"("seedId", "nonce");

-- AddForeignKey
ALTER TABLE "CasinoSeed" ADD CONSTRAINT "CasinoSeed_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CasinoRound" ADD CONSTRAINT "CasinoRound_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CasinoRound" ADD CONSTRAINT "CasinoRound_seedId_fkey" FOREIGN KEY ("seedId") REFERENCES "CasinoSeed"("id") ON DELETE CASCADE ON UPDATE CASCADE;

