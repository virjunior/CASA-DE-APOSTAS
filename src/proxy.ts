import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Quem já tem conta cai direto na central de jogos; a landing é a apresentação para quem chega.
 * Só olha se o cookie existe (sem banco): cookie vencido leva a /esportes, que funciona sem login.
 */
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.redirect(new URL("/esportes", request.url));
  return NextResponse.next();
}

export const config = { matcher: ["/"] };
