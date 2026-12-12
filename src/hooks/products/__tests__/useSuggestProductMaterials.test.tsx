import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import {
  parseMaterialExtraction,
  resolveMaterialSuggestions,
  useSuggestProductMaterials,
} from '../useSuggestProductMaterials';
import type { MaterialType } from '@/services/materialService';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));

const type = (id: string, name: string, slug: string): MaterialType => ({
  id,
  name,
  slug,
  description: null,
  properties: null,
  display_order: 0,
  is_active: true,
  group_id: 'g',
});
const TYPES = [
  type('t-alu', 'Alumínio', 'aluminio'),
  type('t-inox', 'Aço Inox', 'aco-inox'),
  type('t-pla', 'Plástico', 'plastico'),
];

describe('parseMaterialExtraction', () => {
  it('lê o JSON da RPC', () => {
    const e = parseMaterialExtraction({
      primary_material: 'ALUMINIO',
      all_materials: ['ALUMINIO', 'PLASTICO'],
      material_type_id: 't-alu',
      material_type_slug: 'aluminio',
      attributes: { is_eco: false, is_thermal: true, x: 'não-bool' },
    });
    expect(e).toMatchObject({ primaryMaterial: 'ALUMINIO', materialTypeId: 't-alu' });
    expect(e.attributes).toEqual({ is_eco: false, is_thermal: true });
  });

  it('rejeita resposta inválida', () => {
    expect(() => parseMaterialExtraction(null)).toThrow();
  });
});

describe('resolveMaterialSuggestions', () => {
  it('primário pelo id e demais por slug/nome; ignora INDEFINIDO e códigos sem tipo', () => {
    const s = resolveMaterialSuggestions(
      {
        primaryMaterial: 'ALUMINIO',
        allMaterials: ['ALUMINIO', 'ACO_INOX', 'PLASTICO', 'TRITAN', 'INDEFINIDO'],
        materialTypeId: 't-alu',
        materialTypeSlug: 'aluminio',
        attributes: {},
      },
      TYPES,
    );
    expect(s.map((x) => x.materialId)).toEqual(['t-alu', 't-inox', 't-pla']);
    expect(s[0].isPrimary).toBe(true);
    expect(s[1].isPrimary).toBe(false);
  });

  it('só INDEFINIDO não gera sugestão', () => {
    expect(
      resolveMaterialSuggestions(
        {
          primaryMaterial: 'INDEFINIDO',
          allMaterials: ['INDEFINIDO'],
          materialTypeId: null,
          materialTypeSlug: null,
          attributes: {},
        },
        TYPES,
      ),
    ).toEqual([]);
  });
});

describe('useSuggestProductMaterials', () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
  );

  it('chama a RPC com nome e descrição', async () => {
    rpc.mockResolvedValueOnce({
      data: { primary_material: 'PET', all_materials: ['PET'], material_type_id: null },
      error: null,
    });
    const { result } = renderHook(() => useSuggestProductMaterials(), { wrapper });
    act(() => {
      result.current.mutate({ productName: 'Garrafa', productDescription: 'em PET' });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(rpc).toHaveBeenCalledWith('extract_product_material', {
      product_name: 'Garrafa',
      product_description: 'em PET',
    });
  });

  it('propaga erro', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: new Error('x') });
    const { result } = renderHook(() => useSuggestProductMaterials(), { wrapper });
    act(() => {
      result.current.mutate({ productName: 'a', productDescription: '' });
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
