import { z } from 'zod';
import {
  isNormalizedCpf,
  validateCpf,
  isNormalizedCep,
  validateCep,
  isNormalizedPhoneBr,
  validatePhoneBr,
} from './masks';

/**
 * Schemas Zod BR (CPF / CEP / telefone) — mesmo contrato de `cnpj-schema.ts`:
 * qualquer valor enviado a persistência é `null` OU dígitos normalizados
 * (sem máscara/espaços/símbolos).
 *
 * Aceita input com máscara para conveniência: normaliza antes de validar.
 * SSOT — usar em todo create/update que persistir CPF, CEP ou telefone.
 *
 * NOTA: o strip de não-dígitos aqui NÃO trunca (diferente dos normalize* de
 * masks.ts, que limitam o campo em edição). Persistência valida o comprimento
 * real — '529982247259' é rejeitado, não salvo como '52998224725'.
 */

const digitsOnly = (v: string | null | undefined): string | null => {
  const raw = v?.trim() ?? '';
  if (raw === '') return null;
  return raw.replace(/\D/g, '');
};

export const cpfOptionalSchema = z
  .string()
  .nullable()
  .optional()
  .transform(digitsOnly)
  .refine((v) => v === null || isNormalizedCpf(v), {
    message: 'CPF deve conter exatamente 11 dígitos (sem máscara).',
  })
  .refine((v) => v === null || validateCpf(v), {
    message: 'CPF inválido (dígitos verificadores não conferem).',
  });

export const cepOptionalSchema = z
  .string()
  .nullable()
  .optional()
  .transform(digitsOnly)
  .refine((v) => v === null || isNormalizedCep(v), {
    message: 'CEP deve conter exatamente 8 dígitos (sem máscara).',
  })
  .refine((v) => v === null || validateCep(v), {
    message: 'CEP inválido.',
  });

/** A consulta de CNPJ traz o DDI: "+55 11 …" é o mesmo telefone brasileiro. */
const phoneDigits = (v: string | null | undefined): string | null => {
  const digits = digitsOnly(v);
  return digits && digits.length >= 12 && digits.length <= 13 && digits.startsWith('55')
    ? digits.slice(2)
    : digits;
};

export const phoneBrOptionalSchema = z
  .string()
  .nullable()
  .optional()
  .transform(phoneDigits)
  .refine((v) => v === null || isNormalizedPhoneBr(v), {
    message: 'Telefone deve ter 10 ou 11 dígitos com DDD (sem máscara).',
  })
  .refine((v) => v === null || validatePhoneBr(v), {
    message: 'Telefone inválido (verifique DDD e formato).',
  });

/** Helpers imperativos para code paths que ainda não usam Zod diretamente. */
export function assertPersistableCpf(value: string | null | undefined): string | null {
  const parsed = cpfOptionalSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? 'CPF inválido');
  }
  return parsed.data;
}

export function assertPersistableCep(value: string | null | undefined): string | null {
  const parsed = cepOptionalSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? 'CEP inválido');
  }
  return parsed.data;
}

export function assertPersistablePhoneBr(value: string | null | undefined): string | null {
  const parsed = phoneBrOptionalSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? 'Telefone inválido');
  }
  return parsed.data;
}

export function isBrazil(country: string | null | undefined): boolean {
  return !country?.trim() || /^bra[sz]il$/i.test(country.trim());
}

/** Formato BR só para fornecedor do Brasil e só quando o telefone foi alterado. */
export function assertPersistablePhoneFor(
  value: string | null | undefined,
  { country, previous }: { country?: string | null; previous?: string | null },
): string | null {
  const next = value?.trim() || null;
  if (next && (next === previous?.trim() || !isBrazil(country))) return next;
  return assertPersistablePhoneBr(value);
}

export function assertPersistableCepFor(
  value: string | null | undefined,
  country: string | null | undefined,
): string | null {
  return isBrazil(country) ? assertPersistableCep(value) : value?.trim() || null;
}
