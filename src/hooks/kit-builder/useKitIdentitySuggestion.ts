/**
 * useKitIdentitySuggestion — invoca a edge function `kit-identity-suggest`
 * para gerar tag/cor/ícone a partir do nome + itens do kit.
 */
import { useState, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { sanitizeError } from '@/lib/security/sanitize-error';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';

export interface IdentitySuggestion {
  tag: string;
  color: string;
  icon: string;
  rationale?: string;
}

interface Input {
  name: string;
  items: Array<{ name?: string; sku?: string }>;
  description?: string | null;
}

export function useKitIdentitySuggestion() {
  const [isLoading, setIsLoading] = useState(false);
  const [suggestion, setSuggestion] = useState<IdentitySuggestion | null>(null);
  // Pedido descartado por `clear` não volta a preencher a sugestão.
  const generationRef = useRef(0);

  const suggest = useCallback(async (input: Input): Promise<IdentitySuggestion | null> => {
    if (!input.name && input.items.length === 0) return null;
    setIsLoading(true);
    setSuggestion(null);
    const generation = generationRef.current;
    try {
      const { data, error } = await invokeEdge<{ error?: string; suggestion?: IdentitySuggestion }>(
        'kit-identity-suggest',
        {
          body: input,
        },
      );
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
      const s = data?.suggestion as IdentitySuggestion | undefined;
      if (!s?.tag || !s?.color || !s?.icon) throw new Error('Sugestão incompleta');
      if (generation !== generationRef.current) return null;
      setSuggestion(s);
      return s;
    } catch (e) {
      toast.error('Falha ao sugerir identidade', { description: sanitizeError(e) });
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const clear = useCallback(() => {
    generationRef.current += 1;
    setSuggestion(null);
  }, []);

  return { suggest, suggestion, isLoading, clear };
}
