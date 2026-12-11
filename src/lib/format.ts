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
