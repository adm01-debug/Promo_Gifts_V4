/**
 * useSupplierPropertyMappings — regras de mapeamento de propriedades brutas de um fornecedor
 * (tabela supplier_property_mappings) via RPC `fn_get_supplier_mappings(p_supplier_code)`
 * (SECURITY INVOKER, leitura para authenticated). Somente leitura: explica por que um produto
 * ficou (ou não) com determinada propriedade. Consumido pelo SupplierPropertyMappingsCard na
 * aba Qualidade de /admin/cadastros.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface SupplierPropertyMapping {
  id: string;
  raw_pattern: string;
  property_code: string;
  property_name: string;
  category: string;
  priority: number;
  is_thermal: boolean;
}

/** Rótulos dos códigos usados na tabela (supplier_code é texto livre em minúsculas, não suppliers.code). */
const SUPPLIER_LABELS: Record<string, string> = {
  spot: 'SPOT / Stricker',
  xbz: 'XBZ',
  asia: 'Asia Import',
  '88brindes': '88 Brindes',
  somarcas: 'Só Marcas',
};

export interface MappingSupplier {
  code: string;
  label: string;
}

export function labelForMappingSupplier(code: string): string {
  return SUPPLIER_LABELS[code] ?? code.toUpperCase();
}

/** Fornecedores que têm ao menos uma regra ativa (distinct de supplier_property_mappings.supplier_code). */
export function useMappingSuppliers() {
  return useQuery({
    queryKey: ['mapping-suppliers'],
    queryFn: async (): Promise<MappingSupplier[]> => {
      const { data, error } = await supabase
        .from('supplier_property_mappings')
        .select('supplier_code')
        .eq('active', true)
        .limit(1000);
      if (error) throw new Error(error.message);
      const codes = [...new Set((data ?? []).map((r) => r.supplier_code))].sort();
      return codes.map((code) => ({ code, label: labelForMappingSupplier(code) }));
    },
    staleTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

export function useSupplierPropertyMappings(supplierCode: string | null) {
  return useQuery({
    queryKey: ['supplier-property-mappings', supplierCode],
    enabled: !!supplierCode,
    queryFn: async (): Promise<SupplierPropertyMapping[]> => {
      const { data, error } = await supabase.rpc('fn_get_supplier_mappings', {
        p_supplier_code: supplierCode!,
      });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
    staleTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
