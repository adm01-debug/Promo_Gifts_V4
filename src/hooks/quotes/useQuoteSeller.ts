/**
 * useQuoteSeller — nome e e-mail de quem é dono do orçamento, para a proposta.
 *
 * Quem abre a proposta pode ser a coordenação ou a administração. Usar o usuário logado
 * assinava o documento com o nome da pessoa errada.
 */
import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

const SEM_NOME = 'Vendedor';

export interface QuoteSeller {
  name: string;
  email: string | undefined;
}

interface PerfilLido extends QuoteSeller {
  sellerId: string;
}

export function useQuoteSeller(sellerId: string | null | undefined): QuoteSeller {
  const { user, profile } = useAuth();
  const [lido, setLido] = useState<PerfilLido | null>(null);
  const outroVendedor = sellerId && sellerId !== user?.id ? sellerId : null;

  useEffect(() => {
    if (!outroVendedor) return undefined;
    let cancelado = false;
    (async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('full_name, email')
        .eq('user_id', outroVendedor)
        .maybeSingle();
      if (cancelado) return;
      if (error) logger.warn('Falha ao ler o vendedor do orçamento:', error);
      setLido({
        sellerId: outroVendedor,
        name: data?.full_name || data?.email || SEM_NOME,
        email: data?.email || undefined,
      });
    })();
    return () => {
      cancelado = true;
    };
  }, [outroVendedor]);

  if (outroVendedor) {
    // Sem permissão ou ainda carregando: rótulo neutro, nunca o nome de quem está vendo.
    return lido?.sellerId === outroVendedor
      ? { name: lido.name, email: lido.email }
      : { name: SEM_NOME, email: undefined };
  }
  return {
    name: profile?.full_name || user?.email || SEM_NOME,
    email: user?.email || undefined,
  };
}
