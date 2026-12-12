import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  upsertResult: { data: [{ id: 'row' }], error: null } as {
    data: Array<{ id: string }> | null;
    error: { code?: string; message: string } | null;
  },
  upsertArgs: [] as unknown[][],
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      upsert: (...args: unknown[]) => {
        h.upsertArgs.push(args);
        return { select: () => Promise.resolve(h.upsertResult) };
      },
    }),
  },
}));
vi.mock('@/lib/security/rls-denial-logger', () => ({
  isRlsDenialError: (e: { code?: string } | null) => !!e && e.code === '42501',
}));

import {
  CategoryConfigDeniedError,
  TOM_VOZ_VALUES,
  emptyCopywritingForm,
  formToPayload,
  normalizeList,
  parseResolvedCopywriting,
  rowToForm,
  useSaveCategoryCopywriting,
  validateCopywritingForm,
} from '../useCategoryCopywriting';

beforeEach(() => {
  h.upsertResult = { data: [{ id: 'row' }], error: null };
  h.upsertArgs = [];
});

describe('validação do formulário de copywriting', () => {
  it('aceita os 6 tons do CHECK do banco e recusa outros', () => {
    expect(TOM_VOZ_VALUES).toHaveLength(6);
    for (const tom of TOM_VOZ_VALUES) {
      expect(validateCopywritingForm({ ...emptyCopywritingForm(), tom_voz: tom })).toBeNull();
    }
    const invalido = { ...emptyCopywritingForm(), tom_voz: 'formal' } as unknown as ReturnType<
      typeof emptyCopywritingForm
    >;
    expect(validateCopywritingForm(invalido)).toMatch(/tom de voz/i);
  });

  it('exige unidade preenchida e de até 5 caracteres (varchar(5))', () => {
    expect(validateCopywritingForm({ ...emptyCopywritingForm(), unidade_peso: '  ' })).toMatch(/peso/);
    expect(
      validateCopywritingForm({ ...emptyCopywritingForm(), unidade_capacidade: 'litros' }),
    ).toMatch(/até 5/);
  });
});

describe('normalizeList / formToPayload / rowToForm', () => {
  it('tira vazios e repetidos sem diferenciar maiúsculas', () => {
    expect(normalizeList([' RH ', 'rh', '', 'Compras'])).toEqual(['RH', 'Compras']);
  });

  it('payload leva a categoria, listas limpas e storytelling nulo quando vazio', () => {
    const payload = formToPayload('cat-1', {
      ...emptyCopywritingForm(),
      personas: ['RH', 'rh'],
      storytelling_template: '  ',
    });
    expect(payload).toMatchObject({
      category_id: 'cat-1',
      personas: ['RH'],
      storytelling_template: null,
      tom_voz: 'profissional',
    });
  });

  it('linha do banco com tom desconhecido volta ao padrão', () => {
    const form = rowToForm({
      tom_voz: 'estranho',
      personas: null,
      ocasioes: ['eventos'],
      keywords_seo: null,
      ctas: null,
      diferenciais: null,
      beneficios_emocionais: null,
      objecoes_comuns: null,
      storytelling_template: null,
      unidade_peso: null,
      unidade_capacidade: 'ml',
      unidade_dimensao: null,
      is_active: null,
    });
    expect(form.tom_voz).toBe('profissional');
    expect(form.ocasioes).toEqual(['eventos']);
    expect(form.unidade_peso).toBe('g');
    expect(form.is_active).toBe(true);
  });
});

describe('parseResolvedCopywriting (herança)', () => {
  it('lê de onde a config é herdada', () => {
    expect(
      parseResolvedCopywriting({ inherited_from: 'Canetas', tom_voz: 'premium' }),
    ).toEqual({ inheritedFrom: 'Canetas', isDefault: false, tomVoz: 'premium' });
    expect(parseResolvedCopywriting({ is_default: true, tom_voz: 'profissional' }).isDefault).toBe(true);
    expect(() => parseResolvedCopywriting(null)).toThrow();
  });
});

describe('useSaveCategoryCopywriting', () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
  );

  it('faz upsert por category_id', async () => {
    const { result } = renderHook(() => useSaveCategoryCopywriting('cat-1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync(emptyCopywritingForm());
    });
    expect(h.upsertArgs[0][1]).toEqual({ onConflict: 'category_id' });
    expect(h.upsertArgs[0][0]).toMatchObject({ category_id: 'cat-1' });
  });

  it('0 linhas afetadas (RLS) vira erro de permissão', async () => {
    h.upsertResult = { data: [], error: null };
    const { result } = renderHook(() => useSaveCategoryCopywriting('cat-1'), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync(emptyCopywritingForm())).rejects.toBeInstanceOf(
        CategoryConfigDeniedError,
      );
    });
  });

  it('erro 42501 do PostgREST vira erro de permissão', async () => {
    h.upsertResult = { data: null, error: { code: '42501', message: 'rls' } };
    const { result } = renderHook(() => useSaveCategoryCopywriting('cat-1'), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync(emptyCopywritingForm())).rejects.toBeInstanceOf(
        CategoryConfigDeniedError,
      );
    });
  });

  it('não grava com formulário inválido', async () => {
    const { result } = renderHook(() => useSaveCategoryCopywriting('cat-1'), { wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({ ...emptyCopywritingForm(), unidade_peso: '' }),
      ).rejects.toThrow(/peso/);
    });
    expect(h.upsertArgs).toHaveLength(0);
  });
});
