/**
 * Sorteio verificável (provably fair) do cassino, fase 16c.
 *
 * - O servidor sorteia uma semente secreta (`serverSeed`) e mostra antes só o SHA-256 dela.
 * - O jogador escolhe a semente dele (`clientSeed`); cada rodada usa um `nonce` que sobe de 1 em 1.
 * - O resultado sai de HMAC-SHA256(chave = serverSeed, mensagem = `clientSeed:nonce:bloco`), 4 bytes por número.
 * - Ao trocar de semente, a antiga é revelada: com ela, o jogador refaz a conta e confere todas as rodadas.
 *
 * Função pura (mesma entrada, mesmo resultado em qualquer máquina): é o que permite a conferência.
 */
import { createHash, createHmac, randomBytes } from "node:crypto";

/** Semente nova do servidor: 32 bytes aleatórios do `crypto`, em hex. */
export const newServerSeed = () => randomBytes(32).toString("hex");
/** Semente padrão do jogador (ele pode trocar): 8 bytes em hex. */
export const newClientSeed = () => randomBytes(8).toString("hex");

export const hashSeed = (serverSeed: string) =>
  createHash("sha256").update(serverSeed).digest("hex");

/** Semente do jogador aceita: 1 a 64 caracteres visíveis, sem `:` (o separador da mensagem). */
export const CLIENT_SEED_RE = /^[\x21-\x39\x3b-\x7e]{1,64}$/;

/** `count` números em [0, 1), cada um de 4 bytes do HMAC. Um bloco de 32 bytes dá 8 números. */
export function fairFloats(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  count: number,
): number[] {
  const out: number[] = [];
  for (let block = 0; out.length < count; block++) {
    const bytes = createHmac("sha256", serverSeed)
      .update(`${clientSeed}:${nonce}:${block}`)
      .digest();
    for (let i = 0; i + 4 <= bytes.length && out.length < count; i += 4) {
      // 4 bytes como fração: b0/256 + b1/256² + b2/256³ + b3/256⁴, sempre < 1.
      out.push(bytes.readUInt32BE(i) / 2 ** 32);
    }
  }
  return out;
}

/** Inteiro em [0, n) a partir de um número de `fairFloats`. */
export const fairInt = (f: number, n: number) => Math.floor(f * n);
