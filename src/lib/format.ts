// Formatação pt-BR feita com inteiros (sem float e sem depender do ICU do ambiente).

const groupThousands = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** Odd em milésimos → "2,15"; mostra a 3ª casa só quando existe ("1,909"). */
export function formatOdd(oddMilli: number): string {
  const whole = Math.floor(oddMilli / 1000);
  const frac = oddMilli % 1000;
  const decimals =
    frac % 10 === 0 ? String(frac / 10).padStart(2, "0") : String(frac).padStart(3, "0");
  return `${groupThousands(whole)},${decimals}`;
}

/** Créditos em centavos → "1.000,00" (negativo com o sinal de menos tipográfico). */
export function formatCredits(cents: number): string {
  const abs = Math.abs(cents);
  const text = `${groupThousands(Math.floor(abs / 100))},${String(abs % 100).padStart(2, "0")}`;
  return cents < 0 ? `−${text}` : text;
}

export type OddTrend = "up" | "down" | "same";

export function oddTrend(current: number, previous: number | undefined): OddTrend {
  if (previous === undefined || previous === current) return "same";
  return current > previous ? "up" : "down";
}

/** Linha de mercado ×100 → "2,5", "−0,25", "168,5". */
export function formatLine(lineX100: number): string {
  const abs = Math.abs(lineX100);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const text =
    frac === 0
      ? String(whole)
      : frac % 10 === 0
        ? `${whole},${frac / 10}`
        : `${whole},${String(frac).padStart(2, "0")}`;
  return lineX100 < 0 ? `−${text}` : text;
}

// ── Datas: sempre no fuso de Brasília, para servidor e navegador mostrarem a mesma hora. ──

export const TIME_ZONE = "America/Sao_Paulo";

const timeFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});
const dayKeyFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const weekdayFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TIME_ZONE,
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
});
const longDayFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** "2026-12-11" no fuso de Brasília: chave para agrupar jogos por dia. */
export function dayKey(d: Date): string {
  return dayKeyFmt.format(d);
}

export function formatTime(d: Date): string {
  return timeFmt.format(d);
}

function dayDiff(d: Date, now: Date): number {
  const a = Date.parse(dayKey(d));
  const b = Date.parse(dayKey(now));
  return Math.round((a - b) / 86_400_000);
}

/** "Hoje", "Amanhã", "Ontem" ou "sáb., 14/12". */
export function formatDayLabel(d: Date, now: Date): string {
  const diff = dayDiff(d, now);
  if (diff === 0) return "Hoje";
  if (diff === 1) return "Amanhã";
  if (diff === -1) return "Ontem";
  return weekdayFmt.format(d);
}

const shortDayFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
});

/** Para a coluna estreita de horário: "Hoje", "Amanhã", "Ontem" ou "14/12". */
export function formatDayShort(d: Date, now: Date): string {
  const label = formatDayLabel(d, now);
  return label === "Hoje" || label === "Amanhã" || label === "Ontem"
    ? label
    : shortDayFmt.format(d);
}

/** Cabeçalho de grupo: "Hoje · quinta-feira, 11 de dezembro". */
export function formatDayHeading(d: Date, now: Date): string {
  const label = formatDayLabel(d, now);
  const long = longDayFmt.format(d);
  return label === "Hoje" || label === "Amanhã" || label === "Ontem" ? `${label} · ${long}` : long;
}

/** "Hoje 21:00", "Amanhã 19:30", "sáb., 14/12 20:00". */
export function formatKickoff(d: Date, now: Date): string {
  return `${formatDayLabel(d, now)} ${formatTime(d)}`;
}

const fullDateFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** "09/06/2027 20:00": data com ano, para prazos longos. */
export function formatDateTime(d: Date): string {
  return `${fullDateFmt.format(d)} ${formatTime(d)}`;
}

/** Valor digitado → centavos: "10", "10,5", "1.234,56". Null se não for um valor válido. */
export function parseCredits(text: string): number | null {
  const t = text.trim().replace(/\s/g, "");
  if (!t) return null;
  if (!/^\d{1,3}(\.\d{3})*(,\d{0,2})?$|^\d+(,\d{0,2})?$/.test(t)) return null;
  const [intPart, frac = ""] = t.replace(/\./g, "").split(",");
  const cents = Number(intPart) * 100 + Number(frac.padEnd(2, "0") || "0");
  return Number.isSafeInteger(cents) ? cents : null;
}
