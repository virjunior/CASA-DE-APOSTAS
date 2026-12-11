-- AlterTable
ALTER TABLE "Bet" ADD COLUMN     "clientRequestId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Bet_clientRequestId_key" ON "Bet"("clientRequestId");

