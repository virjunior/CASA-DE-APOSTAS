/**
 * Simulador ao vivo (D04, D17): função pura de (semente, início, agora). O placar final vem de `finalOutcome`; aqui
 * ele é espalhado no tempo. Por isso o que se vê ao vivo sempre termina no resultado que a liquidação usa, e
 * qualquer servidor (ou uma reconexão) calcula o mesmo estado sem guardar nada.
 */
import { finalOutcome, type MatchInput } from "@/server/domain/events/outcome";
import { durationMs, type SportSlug } from "@/server/domain/events/status";
import { createRng, type Rng } from "@/server/domain/random/rng";

const MIN = 60_000;
const SEC = 1000;

export type LiveSide = "HOME" | "AWAY";
export type LiveIncidentType = "GOAL" | "YELLOW_CARD" | "RED_CARD" | "CORNER" | "SCORE" | "SET";
export type LiveIncident = {
  /** Milissegundos desde o início do evento. */
  atMs: number;
  type: LiveIncidentType;
  side: LiveSide;
  /** Rótulo do relógio na hora do lance: "67'", "3º quarto", "2º set". */
  clock: string;
  /** Pontos do lance (basquete) ou placar do set ("6-4"). */
  value?: number | string;
};

export type Period = { label: string; fromMs: number; toMs: number; gameFrom?: number };

export type Timeline = {
  sportSlug: Exclude<SportSlug, "turfe">;
  durationMs: number;
  periods: Period[];
  incidents: LiveIncident[];
  final: { home: number; away: number };
  /** Lances que suspendem os mercados por um tempo (gol, cartão vermelho). */
  suspendMs: number;
  /** MMA: mercados fechados durante a luta toda. */
  suspendWhileLive: boolean;
  /** Placar contado por sets/mapas (tênis, vôlei, eSports). */
  bySets: boolean;
};

export type TimelineInput = MatchInput & { startsAt: Date; rounds?: number };

/** Semente própria do simulador: diferente da que sorteia o placar, para os lances não "copiarem" o resultado. */
const simRng = (seed: number) => createRng((seed ^ 0x5bd1e995) >>> 0);

export function buildTimeline(input: TimelineInput): Timeline {
  const out = finalOutcome(input);
  if (out.kind !== "MATCH") throw new Error("timeline só para partidas");
  const final = { home: out.home, away: out.away };
  const rng = simRng(input.simSeed);
  const duration = durationMs(input.sportSlug);
  const base = {
    sportSlug: input.sportSlug,
    durationMs: duration,
    final,
    suspendMs: 0,
    suspendWhileLive: false,
    bySets: false,
  };

  switch (input.sportSlug) {
    case "futebol":
      return { ...base, ...football(rng, final), suspendMs: 60 * SEC };
    case "basquete":
      return { ...base, ...basketball(rng, final) };
    case "tenis":
    case "volei":
    case "esports":
      return { ...base, ...sets(rng, final, input.sportSlug, duration), bySets: true };
    case "mma":
      return { ...base, ...mma(input.rounds ?? 3, duration), suspendWhileLive: true };
  }
}

// ── Futebol: 1 minuto real = 1 minuto de jogo. 1º tempo até 47', intervalo de 15, 2º tempo até 90+3. ──

const FB_FIRST = { from: 0, to: 47 * MIN };
const FB_SECOND = { from: 62 * MIN, to: 110 * MIN };

/** Minuto de jogo (1..93) → instante real desde o início. */
function footballAt(gameMinute: number, rng: Rng): number {
  const sec = rng.int(0, 59) * SEC;
  if (gameMinute <= 47) return (gameMinute - 1) * MIN + sec;
  return FB_SECOND.from + (gameMinute - 46) * MIN + sec;
}

export function footballClock(atMs: number): string {
  if (atMs < FB_FIRST.to) {
    const m = Math.floor(atMs / MIN) + 1;
    return m > 45 ? `45+${m - 45}'` : `${m}'`;
  }
  if (atMs < FB_SECOND.from) return "Intervalo";
  if (atMs < FB_SECOND.to) {
    const m = 46 + Math.floor((atMs - FB_SECOND.from) / MIN);
    return m > 90 ? `90+${m - 90}'` : `${m}'`;
  }
  return "Fim de jogo";
}

function football(rng: Rng, final: { home: number; away: number }) {
  const incidents: LiveIncident[] = [];
  const add = (type: LiveIncidentType, side: LiveSide) => {
    const atMs = footballAt(rng.int(1, 93), rng);
    incidents.push({ atMs, type, side, clock: footballClock(atMs) });
  };
  for (let i = 0; i < final.home; i++) add("GOAL", "HOME");
  for (let i = 0; i < final.away; i++) add("GOAL", "AWAY");
  const side = (): LiveSide => (rng.next() < 0.5 ? "HOME" : "AWAY");
  for (let i = rng.poisson(3.6); i > 0; i--) add("YELLOW_CARD", side());
  if (rng.next() < 0.12) add("RED_CARD", side());
  for (let i = rng.poisson(9.5); i > 0; i--) add("CORNER", side());
  incidents.sort((a, b) => a.atMs - b.atMs);
  return {
    periods: [
      { label: "1º tempo", fromMs: FB_FIRST.from, toMs: FB_FIRST.to },
      { label: "Intervalo", fromMs: FB_FIRST.to, toMs: FB_SECOND.from },
      { label: "2º tempo", fromMs: FB_SECOND.from, toMs: FB_SECOND.to },
    ],
    incidents,
  };
}

// ── Basquete: 4 quartos de 30 min reais, intervalo de 15 no meio. ──

const BK_QUARTERS = [
  { from: 0, to: 30 * MIN },
  { from: 30 * MIN, to: 60 * MIN },
  { from: 75 * MIN, to: 105 * MIN },
  { from: 105 * MIN, to: 135 * MIN },
];

function basketball(rng: Rng, final: { home: number; away: number }) {
  const incidents: LiveIncident[] = [];
  const baskets = (total: number, side: LiveSide) => {
    let left = total;
    while (left > 0) {
      const pts = Math.min(left, rng.next() < 0.3 ? 3 : rng.next() < 0.2 ? 1 : 2);
      left -= pts;
      const q = rng.int(0, 3);
      const quarter = BK_QUARTERS[q]!;
      const atMs = quarter.from + Math.floor(rng.next() * (quarter.to - quarter.from));
      incidents.push({ atMs, type: "SCORE", side, clock: `${q + 1}º quarto`, value: pts });
    }
  };
  baskets(final.home, "HOME");
  baskets(final.away, "AWAY");
  incidents.sort((a, b) => a.atMs - b.atMs);
  return {
    periods: [
      ...BK_QUARTERS.slice(0, 2).map((q, i) => ({
        label: `${i + 1}º quarto`,
        fromMs: q.from,
        toMs: q.to,
      })),
      { label: "Intervalo", fromMs: 60 * MIN, toMs: 75 * MIN },
      ...BK_QUARTERS.slice(2).map((q, i) => ({
        label: `${i + 3}º quarto`,
        fromMs: q.from,
        toMs: q.to,
      })),
    ],
    incidents,
  };
}

// ── Sets (tênis, vôlei) e mapas (eSports): o vencedor leva o último. Sets de mesma duração. ──

function sets(
  rng: Rng,
  final: { home: number; away: number },
  sportSlug: "tenis" | "volei" | "esports",
  duration: number,
) {
  const winner: LiveSide = final.home > final.away ? "HOME" : "AWAY";
  const loserSets = Math.min(final.home, final.away);
  const total = final.home + final.away;
  // Ordem dos sets: o último é do vencedor; os outros, embaralhados.
  const order = rng.shuffle([
    ...Array<LiveSide>(Math.max(final.home, final.away) - 1).fill(winner),
    ...Array<LiveSide>(loserSets).fill(winner === "HOME" ? "AWAY" : "HOME"),
  ]);
  order.push(winner);
  const play = duration - 5 * MIN;
  const each = Math.floor(play / total);
  const unit = sportSlug === "esports" ? "mapa" : "set";
  const setScore = (): string => {
    if (sportSlug === "tenis") return rng.pick(["6-4", "6-3", "7-5", "6-2", "7-6"]);
    if (sportSlug === "volei") return rng.pick(["25-21", "25-23", "25-18", "26-24", "25-19"]);
    return rng.pick(["13-9", "13-11", "16-14", "13-7"]);
  };
  const incidents: LiveIncident[] = order.map((side, i) => ({
    atMs: (i + 1) * each,
    type: "SET",
    side,
    clock: `${i + 1}º ${unit}`,
    value: setScore(),
  }));
  return {
    periods: order.map((_, i) => ({
      label: `${i + 1}º ${unit}`,
      fromMs: i * each,
      toMs: (i + 1) * each,
    })),
    incidents,
  };
}

// ── MMA: rounds iguais com 1 min de descanso, cabendo na duração; o resultado só aparece no fim. ──

function mma(rounds: number, duration: number) {
  const slot = Math.floor((duration - MIN) / rounds);
  const periods: Period[] = [];
  for (let r = 0; r < rounds; r++)
    periods.push({ label: `${r + 1}º round`, fromMs: r * slot, toMs: (r + 1) * slot - MIN });
  return { periods, incidents: [] };
}

// ── Estado num instante ──

export type LiveState = {
  /** "67'", "Intervalo", "3º quarto", "2º set", "Fim de jogo". */
  clock: string;
  /** 0 no início, 1 quando o jogo acabou (sem contar o tempo de "Fim de jogo"). */
  progress: number;
  home: number;
  away: number;
  /** Sets já fechados, com placar de cada um. */
  sets: { side: LiveSide; score: string }[];
  /** Lances até agora, do mais recente para o mais antigo (só os que contam para a tela). */
  recent: LiveIncident[];
  /** Mercados suspensos (logo depois de gol, ou luta em andamento). */
  suspended: boolean;
  ended: boolean;
};

export function liveStateAt(t: Timeline, startsAt: Date, now: Date): LiveState {
  const elapsed = Math.max(0, now.getTime() - startsAt.getTime());
  const happened = t.incidents.filter((i) => i.atMs <= elapsed);
  const lastPeriod = t.periods[t.periods.length - 1]!;
  const ended = elapsed >= lastPeriod.toMs;
  const playTotal = t.periods.reduce(
    (s, p) => s + (p.label === "Intervalo" ? 0 : p.toMs - p.fromMs),
    0,
  );
  const played = t.periods.reduce((s, p) => {
    if (p.label === "Intervalo") return s;
    return s + Math.max(0, Math.min(elapsed, p.toMs) - p.fromMs);
  }, 0);

  let home = 0;
  let away = 0;
  const sets: LiveState["sets"] = [];
  for (const i of happened) {
    if (i.type === "GOAL" || i.type === "SET") {
      if (i.side === "HOME") home++;
      else away++;
    }
    if (i.type === "SCORE") {
      if (i.side === "HOME") home += Number(i.value);
      else away += Number(i.value);
    }
    if (i.type === "SET") {
      sets.push({ side: i.side, score: String(i.value) });
    }
  }
  if (t.suspendWhileLive && ended) ({ home, away } = t.final);

  const current = t.periods.find((p) => elapsed >= p.fromMs && elapsed < p.toMs);
  let clock: string;
  if (ended) clock = "Fim de jogo";
  else if (t.sportSlug === "futebol") clock = footballClock(elapsed);
  else if (current) clock = current.label;
  else clock = "Intervalo";

  const lastSuspending = [...happened]
    .reverse()
    .find((i) => i.type === "GOAL" || i.type === "RED_CARD");
  const suspended =
    ended ||
    t.suspendWhileLive ||
    (lastSuspending !== undefined && elapsed - lastSuspending.atMs < t.suspendMs);

  return {
    clock,
    progress: playTotal ? Math.min(1, played / playTotal) : 1,
    home,
    away,
    sets,
    recent: happened
      .filter((i) => i.type !== "SCORE" && i.type !== "CORNER")
      .reverse()
      .slice(0, 8),
    suspended,
    ended,
  };
}
