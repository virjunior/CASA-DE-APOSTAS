import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  CLIENT_SEED_RE,
  fairFloats,
  fairInt,
  hashSeed,
  newClientSeed,
  newServerSeed,
} from "./fair";

describe("provably fair", () => {
  it("mesma semente e nonce dão o mesmo resultado; nonce diferente muda", () => {
    const a = fairFloats("servidor", "jogador", 1, 3);
    expect(fairFloats("servidor", "jogador", 1, 3)).toEqual(a);
    expect(fairFloats("servidor", "jogador", 2, 3)).not.toEqual(a);
    expect(fairFloats("servidor", "outro", 1, 3)).not.toEqual(a);
  });

  it("confere com a conta feita à mão (HMAC-SHA256, 4 bytes por número)", () => {
    const bytes = createHmac("sha256", "s").update("c:7:0").digest();
    expect(fairFloats("s", "c", 7, 1)[0]).toBe(bytes.readUInt32BE(0) / 2 ** 32);
  });

  it("passa de 8 números puxando um bloco novo, sem repetir o primeiro", () => {
    const f = fairFloats("s", "c", 1, 12);
    expect(f).toHaveLength(12);
    expect(f[8]).not.toBe(f[0]);
    expect(f.slice(0, 8)).toEqual(fairFloats("s", "c", 1, 8));
  });

  it("números ficam em [0, 1) e fairInt em [0, n)", () => {
    for (let nonce = 0; nonce < 200; nonce++)
      for (const f of fairFloats("s", "c", nonce, 8)) {
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThan(1);
        const i = fairInt(f, 37);
        expect(i).toBeGreaterThanOrEqual(0);
        expect(i).toBeLessThan(37);
      }
  });

  it("hash é o SHA-256 em hex, e sementes novas não se repetem", () => {
    expect(hashSeed("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(newServerSeed()).toMatch(/^[0-9a-f]{64}$/);
    expect(newServerSeed()).not.toBe(newServerSeed());
    expect(newClientSeed()).toMatch(CLIENT_SEED_RE);
  });

  it("semente do jogador: recusa vazia, longa, com espaço ou com dois-pontos", () => {
    expect(CLIENT_SEED_RE.test("minha-sorte_42")).toBe(true);
    expect(CLIENT_SEED_RE.test("")).toBe(false);
    expect(CLIENT_SEED_RE.test("a".repeat(65))).toBe(false);
    expect(CLIENT_SEED_RE.test("com espaço")).toBe(false);
    expect(CLIENT_SEED_RE.test("a:b")).toBe(false);
  });
});
