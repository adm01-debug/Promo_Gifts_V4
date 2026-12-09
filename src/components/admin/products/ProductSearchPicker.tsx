/**
 * ProductSearchPicker — busca produtos ativos por nome ou SKU e devolve o escolhido.
 * Usado nas telas admin que vinculam produtos a coleções B2B e a exclusões de datas comemorativas.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Search } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useDebounce } from '@/hooks/common/useDebounce';
import { Input } from '@/components/ui/input';

export interface PickedProduct {
  id: string;
  name: string;
  sku: string;
}

interface ProductSearchPickerProps {
  onSelect: (product: PickedProduct) => void;
  /** Produtos já vinculados: aparecem desabilitados. */
  excludeIds?: ReadonlySet<string>;
  disabled?: boolean;
  placeholder?: string;
}

const MIN_CHARS = 2;

/** Remove caracteres que quebram o filtro `.or()` do PostgREST (vírgula, parênteses, aspas). */
export function sanitizeProductSearchTerm(term: string): string {
  return term.replace(/[%,()"\\]/g, ' ').trim();
}

export function ProductSearchPicker({
  onSelect,
  excludeIds,
  disabled,
  placeholder = 'Buscar produto por nome ou SKU...',
}: ProductSearchPickerProps) {
  const [term, setTerm] = useState('');
  const debounced = useDebounce(sanitizeProductSearchTerm(term), 300);
  const enabled = debounced.length >= MIN_CHARS;

  const { data, isFetching, isError } = useQuery({
    queryKey: ['product-search-picker', debounced],
    queryFn: async (): Promise<PickedProduct[]> => {
      const { data: rows, error } = await supabase
        .from('products')
        .select('id,name,sku')
        .eq('is_active', true)
        .or(`name.ilike.%${debounced}%,sku.ilike.%${debounced}%`)
        .order('name', { ascending: true })
        .limit(20);
      if (error) throw error;
      return (rows ?? []) as PickedProduct[];
    },
    enabled,
    staleTime: 60 * 1000,
  });

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder={placeholder}
          aria-label="Buscar produto"
          disabled={disabled}
          className="pl-9"
        />
        {isFetching && (
          <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
        )}
      </div>
      {enabled && isError && (
        <p className="text-xs text-destructive">Não foi possível buscar produtos.</p>
      )}
      {enabled && !isError && !isFetching && (data?.length ?? 0) === 0 && (
        <p className="text-xs text-muted-foreground">Nenhum produto ativo encontrado.</p>
      )}
      {(data?.length ?? 0) > 0 && enabled && (
        <ul className="max-h-56 divide-y overflow-auto rounded-md border" role="listbox">
          {data!.map((p) => {
            const already = excludeIds?.has(p.id) ?? false;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  disabled={disabled || already}
                  onClick={() => onSelect(p)}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="truncate">{p.name}</span>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">
                    {already ? 'já na lista' : p.sku}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
