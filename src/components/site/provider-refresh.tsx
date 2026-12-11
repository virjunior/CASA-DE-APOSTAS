import { connection } from "next/server";
import { syncProvidersSoon } from "@/server/providers/sync";

/**
 * Renova os dados dos providers depois que a página é enviada, se estiverem velhos (TTL) e houver cota. Precisa ser
 * dinâmico: num trecho estático o `after` rodaria no build.
 */
export async function ProviderRefresh() {
  await connection();
  syncProvidersSoon();
  return null;
}
