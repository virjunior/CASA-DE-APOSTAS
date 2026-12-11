import "server-only";
import type { FavoriteType } from "@/generated/prisma/client";
import { prisma } from "@/server/db/prisma";

export async function listFavoriteIds(userId: string) {
  const rows = await prisma.favorite.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { entityType: true, entityId: true },
  });
  const by = (t: FavoriteType) => rows.filter((r) => r.entityType === t).map((r) => r.entityId);
  return { events: by("EVENT"), competitions: by("COMPETITION") };
}

export async function setFavorite(
  userId: string,
  entityType: FavoriteType,
  entityId: string,
  on: boolean,
) {
  if (on) {
    await prisma.favorite.upsert({
      where: { userId_entityType_entityId: { userId, entityType, entityId } },
      update: {},
      create: { userId, entityType, entityId },
    });
  } else {
    await prisma.favorite.deleteMany({ where: { userId, entityType, entityId } });
  }
}
