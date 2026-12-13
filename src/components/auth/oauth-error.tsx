"use client";

import { useSearchParams } from "next/navigation";
import { oauthErrorMessage } from "@/lib/auth-forms";

/** Aviso do login pelo Google recusado (`?error=` na volta). Fica num Suspense: lê a URL. */
export function OAuthError() {
  const message = oauthErrorMessage(useSearchParams().get("error"));
  if (!message) return null;
  return (
    <p
      role="alert"
      data-testid="oauth-error"
      className="rounded-md border border-down px-4 py-3 text-sm text-down"
    >
      {message}
    </p>
  );
}
