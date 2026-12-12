import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";

/** Quem já entrou não precisa ver as telas de entrada e cadastro. Usar dentro de <Suspense>. */
export async function RedirectIfSignedIn() {
  if (await getSession()) redirect("/esportes");
  return null;
}
