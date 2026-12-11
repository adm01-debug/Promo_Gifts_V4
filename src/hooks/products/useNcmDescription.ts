import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useDebounce } from '@/hooks/common/useDebounce';
import { logger } from '@/lib/logger';

/** Normaliza o que foi digitado: só dígitos; um NCM válido tem exatamente 8. */
export function normalizeNcmInput(raw: string | null | undefined): string | null {
  const digits = (raw ?? '').replace(/\D/g, '');
  return digits.length === 8 ? digits : null;
}

/**
 * Descrição oficial do NCM (ncm_codes.description) via RPC fn_get_ncm_description.
 * Só consulta com 8 dígitos (debounce 400 ms). `notFound` = NCM ausente/inativo na tabela oficial.
 * Erro de rede/RLS é logado e tratado como "sem resposta" (não bloqueia o formulário).
 */
export function useNcmDescription(rawCode: string | null | undefined) {
  const debounced = useDebounce(rawCode ?? '', 400);
  const code = normalizeNcmInput(debounced);

  const query = useQuery({
    queryKey: ['ncm-description', code],
    enabled: code !== null,
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase.rpc('fn_get_ncm_description', {
        p_ncm_code: code!,
      });
      if (error) {
        logger.warn('fn_get_ncm_description falhou', { code, error: error.message });
        throw error;
      }
      return data ?? null;
    },
  });

  return {
    code,
    description: query.data ?? null,
    isLoading: code !== null && query.isLoading,
    isError: query.isError,
    notFound: code !== null && query.isSuccess && !query.data,
  };
}
