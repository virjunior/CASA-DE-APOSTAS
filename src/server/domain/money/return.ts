/**
 * Retorno potencial de uma aposta, em centavos.
 * Stake em centavos (Int > 0); odd decimal em milésimos (Int ≥ 1000, ex.: 2.150 → 2150).
 * Retorno = floor(stake × odd / 1000). Conta em BigInt para nunca passar do inteiro seguro.
 */
export function potentialReturnCents(stakeCents: number, oddMilli: number): number {
  if (!Number.isSafeInteger(stakeCents) || stakeCents <= 0) {
    throw new RangeError(`stake inválida: ${stakeCents}`);
  }
  if (!Number.isSafeInteger(oddMilli) || oddMilli < 1000) {
    throw new RangeError(`odd inválida: ${oddMilli}`);
  }
  const result = (BigInt(stakeCents) * BigInt(oddMilli)) / 1000n;
  if (result > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError("retorno fora do limite");
  return Number(result);
}
