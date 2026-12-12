-- AlterTable
ALTER TABLE "ResponsibleSettings" ADD COLUMN     "pendingFrom" TIMESTAMP(3),
ADD COLUMN     "pendingLimits" JSONB;

