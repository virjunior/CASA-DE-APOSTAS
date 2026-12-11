import "server-only";

/**
 * Configuração dos providers, lida do ambiente. Sem chave, o provider fica desligado e o site usa o seed (D05).
 * Orçamento: The Odds API grátis = 500 créditos/mês; cada liga custa (mercados × regiões) = 2 por busca.
 * Com 2 ligas a cada 12 h: 8 créditos/dia, ~240/mês.
 */
export const providerConfig = () => ({
  oddsApi: {
    key: process.env.ODDS_API_KEY || null,
    sports: (process.env.ODDS_API_SPORTS || "soccer_brazil_campeonato,soccer_epl")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^[a-z0-9_]{3,60}$/.test(s))
      .slice(0, 4),
    ttlSeconds: 12 * 3600,
    /** Abaixo disso, para de buscar até a cota renovar. */
    reserve: 40,
  },
  apiFootball: {
    key: process.env.API_FOOTBALL_KEY || null,
    ttlSeconds: 30 * 60,
    /** Plano grátis: 100 chamadas/dia. */
    reserve: 10,
    maxDatesPerRun: 3,
  },
});

export const anyProviderConfigured = () => {
  const c = providerConfig();
  return Boolean(c.oddsApi.key || c.apiFootball.key);
};
