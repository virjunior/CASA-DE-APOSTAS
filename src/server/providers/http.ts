import "server-only";

export type ProviderResponse<T> =
  { ok: true; data: T; headers: Headers } | { ok: false; error: string; headers?: Headers };

/** GET com tempo limite. Nunca lança: falha de rede, HTTP e JSON inválido viram `{ ok: false }`. */
export async function getJson<T>(
  url: string,
  init: { headers?: Record<string, string>; timeoutMs?: number; fetchImpl?: typeof fetch } = {},
): Promise<ProviderResponse<T>> {
  const doFetch = init.fetchImpl ?? fetch;
  try {
    const res = await doFetch(url, {
      headers: init.headers,
      signal: AbortSignal.timeout(init.timeoutMs ?? 10_000),
      cache: "no-store",
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}`, headers: res.headers };
    return { ok: true, data: (await res.json()) as T, headers: res.headers };
  } catch (e) {
    // A chave da Odds API vai na URL (a API não aceita cabeçalho); a mensagem não pode levá-la adiante.
    const msg = e instanceof Error ? e.name + ": " + e.message : "falha de rede";
    return { ok: false, error: msg.replace(/apiKey=[^&\s]+/gi, "apiKey=***") };
  }
}

export const intHeader = (h: Headers | undefined, name: string): number | null => {
  const v = h?.get(name);
  const n = v === null || v === undefined ? NaN : Number(v);
  return Number.isFinite(n) ? Math.floor(n) : null;
};
