import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSession } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { excludedUntil } from "@/server/responsible/responsible";

/**
 * Autoexclusão bloqueia a área de apostas inteira: quem está excluído vai para a página de jogo responsável.
 * O servidor também recusa a aposta (`responsibleGuard`), então isto é o caminho da tela, não a única barreira.
 */
export async function ExclusionGate() {
  await connection();
  const session = await getSession();
  if (!session) return null;
  if (await excludedUntil(prisma, session.user.id, new Date())) redirect("/jogo-responsavel");
  return null;
}
