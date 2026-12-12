import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { getSession } from "@/server/auth/session";
import { listFavoriteIds } from "@/server/favorites/favorites";

/**
 * Quem está vendo e o "agora" da requisição. Usar dentro de <Suspense> (lê cabeçalhos e o relógio).
 * Uma vez por requisição: menu lateral e página dividem o mesmo resultado (e o mesmo "agora").
 */
export const getViewer = cache(async function getViewer() {
  await connection();
  const now = new Date();
  const session = await getSession();
  const fav = session
    ? await listFavoriteIds(session.user.id)
    : { events: [] as string[], competitions: [] as string[] };
  return {
    now,
    session,
    favorites: {
      signedIn: Boolean(session),
      ids: new Set(fav.events),
      competitionIds: new Set(fav.competitions),
    },
    favoriteEventIds: fav.events,
    favoriteCompetitionIds: fav.competitions,
  };
});
