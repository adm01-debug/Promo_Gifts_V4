import { describe, it, expect } from "vitest";
import { validateSecret, MIN_SUFFIX_LENGTH } from "@/components/admin/connections/secretValidators";

describe("validateSecret — guarda de sufixo mínimo (4 chars)", () => {
  it("expõe MIN_SUFFIX_LENGTH = 4", () => {
    expect(MIN_SUFFIX_LENGTH).toBe(4);
  });

  it("rejeita valor vazio sem mensagem (apenas hint)", () => {
    const r = validateSecret("ANY_SECRET", "");
    expect(r.ok).toBe(false);
    expect(r.message).toBeUndefined();
  });

  it("rejeita 1 char com mensagem específica de sufixo (singular)", () => {
    const r = validateSecret("ANY_SECRET", "a");
    expect(r.ok).toBe(false);
    expect(r.message).toContain("1 caractere");
    expect(r.message).toContain("••••XXXX");
    expect(r.message).toContain("4 caracteres");
  });

  it("rejeita 3 chars com mensagem específica (plural)", () => {
    const r = validateSecret("ANY_SECRET", "abc");
    expect(r.ok).toBe(false);
    expect(r.message).toContain("3 caracteres");
    expect(r.message).toContain("••••XXXX");
  });

  it("aceita 4 chars genéricos via DEFAULT_RULE", () => {
    expect(validateSecret("RANDOM_GENERIC_NAME", "abcd").ok).toBe(true);
  });

  it("guarda de 4 chars vence sobre validador especifico (QUOTE_SYNC_API_KEY exige 16+)", () => {
    // QUOTE_SYNC_API_KEY exige >=16 chars — valor "ab" (2 chars) deve cair
    // primeiro na guarda inviolavel de 4 chars, com mensagem de sufixo, e nao
    // na mensagem do validador especifico.
    const r = validateSecret("QUOTE_SYNC_API_KEY", "ab");
    expect(r.ok).toBe(false);
    expect(r.message).toContain("sufixo mascarado");
    expect(r.message).not.toContain("16 chars");
  });

  it("validador especifico ainda funciona quando valor passa do minimo de 4", () => {
    // 5 chars: passa da guarda mas ainda e invalido para QUOTE_SYNC_API_KEY (exige 16+)
    const r = validateSecret("QUOTE_SYNC_API_KEY", "abcde");
    expect(r.ok).toBe(false);
    expect(r.message).toContain("16 chars");
  });
});
