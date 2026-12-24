import { describe, expect, it } from "vitest";
import { discountAmountFor, fromCents, roundMoney, sumMoney, toCents } from "../money";

describe("roundMoney — paridade com round(numeric, 2) do Postgres", () => {
  it("meio centavo arredonda para longe do zero (0,335 -> 0,34)", () => {
    expect(roundMoney(0.335)).toBe(0.34);
    expect(roundMoney(-0.335)).toBe(-0.34);
    expect(roundMoney(1.115)).toBe(1.12);
  });

  it("nao herda o ruido binario do float (1,115 x 3 = 3,35)", () => {
    // Em float puro 1.115*3 = 3.3449999999999998; o utilitario devolve 3,35,
    // que e o que round(numeric, 2) calcula no banco.
    expect(roundMoney(1.115 * 3)).toBe(3.35);
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
  });

  it("rejeita NaN e infinito em vez de devolver 0 silencioso", () => {
    expect(() => roundMoney(Number.NaN)).toThrow(RangeError);
    expect(() => roundMoney(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe("toCents / fromCents", () => {
  it("ida e volta preserva o valor", () => {
    for (const v of [0, 0.01, 19.99, 1234.56, -7.5]) {
      expect(fromCents(toCents(v))).toBe(v);
    }
  });

  it("soma longa nao acumula erro", () => {
    const parcela = 0.1;
    const naive = Array.from({ length: 10 }, () => parcela).reduce((a, b) => a + b, 0);
    expect(naive).not.toBe(1);
    expect(sumMoney(Array.from({ length: 10 }, () => parcela))).toBe(1);
  });
});

describe("discountAmountFor", () => {
  it("10% de 99,99 = 10,00 (e nao 9,999 -> 9,99 por float)", () => {
    expect(discountAmountFor(99.99, 10)).toBe(10);
    expect(discountAmountFor(100, 10)).toBe(10);
  });

  it("percentual zero ou subtotal zero resultam em zero", () => {
    expect(discountAmountFor(500, 0)).toBe(0);
    expect(discountAmountFor(0, 15)).toBe(0);
  });

  it("desconto sobre subtotal ja arredondado bate com o banco", () => {
    // Cada linha de 0,335 vira 0,34 no Postgres; somadas dao 0,68.
    const fullSubtotal = sumMoney([0.335, 0.335]);
    expect(fullSubtotal).toBe(0.68);
    expect(discountAmountFor(fullSubtotal, 10)).toBe(0.07);
  });
});
