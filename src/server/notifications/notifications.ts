/** Notificações da conta: criadas junto com o fato (na mesma transação, quando há uma) e lidas no sino do topo. */
import "server-only";
import type { NotificationType, Prisma, PrismaClient } from "@/generated/prisma/client";

type Db = PrismaClient | Prisma.TransactionClient;

export type NotificationInput = {
  type: NotificationType;
  title: string;
  body: string;
  href?: string;
};

export function notify(db: Db, userId: string, n: NotificationInput) {
  return db.notification.create({ data: { userId, ...n, href: n.href ?? null } });
}

export function unreadCount(db: PrismaClient, userId: string) {
  return db.notification.count({ where: { userId, readAt: null } });
}

export function listNotifications(db: PrismaClient, userId: string, take = 50) {
  return db.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take,
  });
}

export function markAllRead(db: PrismaClient, userId: string, now: Date) {
  return db.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: now } });
}
