"use client";

/**
 * Script inline que roda antes da primeira pintura num carregamento completo. No cliente vira `text/plain` para o
 * React não avisar de `<script>` renderizado (padrão da doc do Next, "Preventing flash before hydration").
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
