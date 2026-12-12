/**
 * Testes — useEcoMaterialConfig
 * Mocka o client do Supabase: prova o formato das chamadas (upsert ao ligar, update is_active=false
 * ao desligar, nunca delete) e a leitura do retorno de fn_backfill_eco_links.
 */
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  fetchEcoMaterials,
  useBackfillEcoLinks,
  useSetEcoMaterial,
} from '@/hooks/admin/useEcoMaterialConfig';

const h = vi.hoisted(() => ({
  materials: { data: null as unknown, error: null as unknown },
  configs: { data: null as unknown, error: null as unknown },
  upsert: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: h.rpc,
    from: (table: string) => {
      if (table === 'material_types') {
        return {
          select: () => ({ eq: () => ({ order: () => Promise.resolve(h.materials) }) }),
        };
      }
      return {
        select: () => Promise.resolve(h.configs),
        upsert: h.upsert,
        update: (payload: unknown) => {
          h.update(payload);
          return { eq: h.eq };
        },
      };
    },
  },
}));

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return React.createElement(QueryClientProvider, { client }, children);
}

describe('useEcoMaterialConfig', () => {
  beforeEach(() => {
    h.upsert.mockReset().mockResolvedValue({ error: null });
    h.update.mockReset();
    h.eq.mockReset().mockResolvedValue({ error: null });
    h.rpc.mockReset();
    h.materials = {
      data: [
        { id: 'm1', name: 'Bambu' },
        { id: 'm2', name: 'Plástico' },
        { id: 'm3', name: 'Cortiça' },
      ],
      error: null,
    };
    h.configs = {
      data: [
        { material_id: 'm1', is_active: true, notes: 'renovável' },
        { material_id: 'm3', is_active: false, notes: null },
      ],
      error: null,
    };
  });

  it('cruza materiais com a configuracao (ligado, desligado e sem linha)', async () => {
    const rows = await fetchEcoMaterials();
    expect(rows).toEqual([
      { materialId: 'm1', name: 'Bambu', isEco: true, hasConfig: true, notes: 'renovável' },
      { materialId: 'm2', name: 'Plástico', isEco: false, hasConfig: false, notes: null },
      { materialId: 'm3', name: 'Cortiça', isEco: false, hasConfig: true, notes: null },
    ]);
  });

  it('propaga o erro de leitura', async () => {
    h.configs = { data: null, error: new Error('rls') };
    await expect(fetchEcoMaterials()).rejects.toThrow('rls');
  });

  it('liga com upsert por material_id', async () => {
    const { result } = renderHook(() => useSetEcoMaterial(), { wrapper });
    await result.current.mutateAsync({ materialId: 'm2', materialName: 'Plástico', isEco: true });
    expect(h.upsert).toHaveBeenCalledWith(
      { material_id: 'm2', material_name: 'Plástico', is_active: true },
      { onConflict: 'material_id' },
    );
  });

  it('desliga com update is_active=false e nunca apaga', async () => {
    const { result } = renderHook(() => useSetEcoMaterial(), { wrapper });
    await result.current.mutateAsync({ materialId: 'm1', materialName: 'Bambu', isEco: false });
    expect(h.update).toHaveBeenCalledWith({ is_active: false });
    expect(h.eq).toHaveBeenCalledWith('material_id', 'm1');
  });

  it('propaga o erro de escrita (RLS)', async () => {
    h.eq.mockResolvedValue({ error: new Error('permission denied') });
    const { result } = renderHook(() => useSetEcoMaterial(), { wrapper });
    await expect(
      result.current.mutateAsync({ materialId: 'm1', materialName: 'Bambu', isEco: false }),
    ).rejects.toThrow('permission denied');
  });

  it('le o retorno de fn_backfill_eco_links', async () => {
    h.rpc.mockResolvedValue({
      data: [{ produtos_processados: 120, links_categoria_criados: 3, links_data_criados: 4 }],
      error: null,
    });
    const { result } = renderHook(() => useBackfillEcoLinks(), { wrapper });
    const res = await result.current.mutateAsync();
    expect(h.rpc).toHaveBeenCalledWith('fn_backfill_eco_links');
    expect(res).toEqual({
      produtosProcessados: 120,
      linksCategoriaCriados: 3,
      linksDataCriados: 4,
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it('zera os contadores quando a RPC volta vazia', async () => {
    h.rpc.mockResolvedValue({ data: [], error: null });
    const { result } = renderHook(() => useBackfillEcoLinks(), { wrapper });
    const res = await result.current.mutateAsync();
    expect(res.produtosProcessados).toBe(0);
  });
});
