import { headers } from "next/headers";
import { auth } from "./auth";

/** Sessão da requisição atual. Lê cabeçalhos: quem chama precisa estar dentro de <Suspense> (cacheComponents). */
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}
