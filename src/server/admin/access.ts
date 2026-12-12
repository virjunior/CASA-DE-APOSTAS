/** Acesso ao admin: o papel é lido do banco a cada pedido (não do cookie), então tirar o papel vale na hora. */
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getSession } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";

export type Admin = { id: string; name: string; email: string };

export async function getAdmin(): Promise<Admin | null> {
  const session = await getSession();
  if (!session) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, role: true },
  });
  return user?.role === "ADMIN" ? { id: user.id, name: user.name, email: user.email } : null;
}

/** Grava a ação do admin na mesma transação da mudança: sem a linha de auditoria, a mudança também não acontece. */
export function audit(
  tx: Prisma.TransactionClient,
  actorId: string,
  action: string,
  entity: string,
  entityId: string | null,
  before: Prisma.InputJsonValue | null,
  after: Prisma.InputJsonValue | null,
) {
  return tx.auditLog.create({
    data: {
      actorId,
      action,
      entity,
      entityId,
      ...(before !== null && { before }),
      ...(after !== null && { after }),
    },
  });
}
