/**
 * Hooks do de-para de propriedades por fornecedor (supplier_property_mappings):
 *  - useSupplierPropertyMappings(code): lista ativa via RPC fn_get_supplier_mappings;
 *  - usePropertyDefinitionOptions(): propriedades ativas para o select;
 *  - useAddSupplierPropertyMapping(): upsert via RPC fn_add_supplier_mapping (admin);
 *  - useDeactivateSupplierPropertyMapping(): UPDATE active = false (nunca DELETE).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  parseSupplierMappings,
  type PropertyMappingForm,
  type SupplierPropertyMapping,
} from '@/lib/suppliers/property-mappings';

export interface PropertyDefinitionOption {
  code: string;
  name_pt: string;
  category: string;
}

const MAPPINGS_KEY = 'supplier-property-mappings';

export function useSupplierPropertyMappings(supplierCode: string) {
  return useQuery({
    queryKey: [MAPPINGS_KEY, supplierCode],
    enabled: supplierCode !== '',
    queryFn: async (): Promise<SupplierPropertyMapping[]> => {
      const { data, error } = await supabase.rpc('fn_get_supplier_mappings', {
        p_supplier_code: supplierCode,
      });
      if (error) throw new Error(error.message);
      return parseSupplierMappings(data);
    },
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

export function usePropertyDefinitionOptions() {
  return useQuery({
    queryKey: ['property-definition-options'],
    queryFn: async (): Promise<PropertyDefinitionOption[]> => {
      const { data, error } = await supabase
        .from('property_definitions')
        .select('code,name_pt,category')
        .eq('active', true)
        .order('name_pt', { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []) as PropertyDefinitionOption[];
    },
    staleTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

export function useAddSupplierPropertyMapping() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (form: PropertyMappingForm) => {
      const { data, error } = await supabase.rpc('fn_add_supplier_mapping', {
        p_supplier_code: form.supplier_code,
        p_raw_pattern: form.raw_pattern,
        p_property_code: form.property_code,
        p_priority: form.priority,
        p_notes: form.notes && form.notes !== '' ? form.notes : undefined,
      });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (_data, form) => {
      return queryClient.invalidateQueries({ queryKey: [MAPPINGS_KEY, form.supplier_code] });
    },
  });
}

export function useDeactivateSupplierPropertyMapping(supplierCode: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('supplier_property_mappings')
        .update({ active: false })
        .eq('id', id)
        .select('id');
      if (error) throw new Error(error.message);
      // RLS sem permissão devolve 0 linhas sem erro: trate como falta de permissão.
      if (!data || data.length === 0) {
        throw new Error('Sem permissão para desativar este mapeamento (exige admin).');
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [MAPPINGS_KEY, supplierCode] }),
  });
}
