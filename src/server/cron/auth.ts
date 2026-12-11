import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Rotas de cron exigem `Authorization: Bearer <CRON_SECRET>`; sem o segredo configurado, ficam desligadas. */
export function cronAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const sent = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  return (
    Boolean(secret) &&
    sent.length === expected.length &&
    timingSafeEqual(Buffer.from(sent), Buffer.from(expected))
  );
}
