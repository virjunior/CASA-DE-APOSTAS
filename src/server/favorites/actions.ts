"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { prisma } from "@/server/db/prisma";
import { getSession } from "@/server/auth/session";
import { setFavorite } from "./favorites";
import { hit, RULES } from "@/server/security/rate-limit";

const input = z.object({
  entityType: z.enum(["EVENT", "COMPETITION"]),
  entityId: z.string().min(1).max(64),
  on: z.boolean(),
});

export type FavoriteResult = { ok: true } | { ok: false; error: "auth" | "invalid" | "rate" };

export async function toggleFavorite(raw: unknown): Promise<FavoriteResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const session = await getSession();
  if (!session) return { ok: false, error: "auth" };
  if (!(await hit(prisma, `fav:${session.user.id}`, RULES.favorite)))
    return { ok: false, error: "rate" };
  const { entityType, entityId, on } = parsed.data;

  // Só favorita o que existe: evita lixo no banco com ids inventados.
  const exists =
    entityType === "EVENT"
      ? await prisma.event.count({ where: { id: entityId } })
      : await prisma.competition.count({ where: { id: entityId } });
  if (!exists) return { ok: false, error: "invalid" };

  await setFavorite(session.user.id, entityType, entityId, on);
  refresh();
  return { ok: true };
}
