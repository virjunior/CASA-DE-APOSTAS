import "server-only";
import { connection } from "next/server";
import { getSession } from "@/server/auth/session";
import { listFavoriteIds } from "@/server/favorites/favorites";

/** Quem está vendo e o "agora" da requisição. Usar dentro de <Suspense> (lê cabeçalhos e o relógio). */
export async function getViewer() {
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
}
