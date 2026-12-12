import { headers } from "next/headers";
import { cache } from "react";
import { auth } from "./auth";

/**
 * Sessão da requisição atual. Lê cabeçalhos: quem chama precisa estar dentro de <Suspense> (cacheComponents).
 * `cache`: cabeçalho, menu lateral e página pedem a sessão na mesma renderização; uma consulta basta.
 */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));
