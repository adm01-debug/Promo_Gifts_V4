/** Etiquetas do orçamento: mostrar, incluir e tirar. */
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import {
  ETIQUETA_MAXIMA,
  MAXIMO_DE_ETIQUETAS,
  gravarEtiquetas,
  lerEtiquetas,
} from '@/lib/quotes/quoteTags';
import { sanitizeError } from '@/lib/security/sanitize-error';

async function buscarTags(quoteId: string): Promise<Json> {
  // rls-allow: lookup por id; RLS (quotes_select_scope) valida o acesso
  const { data, error } = await supabase.from('quotes').select('tags').eq('id', quoteId).single();
  if (error) throw error;
  return data.tags;
}

interface Props {
  quoteId: string;
  status?: string | null;
}

export function QuoteTagsEditor({ quoteId, status }: Props) {
  const queryClient = useQueryClient();
  const [nova, setNova] = useState('');
  const chave = ['quote-tags', quoteId];
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: chave,
    queryFn: () => buscarTags(quoteId),
  });
  // O banco não deixa alterar orçamento aprovado ou convertido.
  const bloqueado = status === 'approved' || status === 'converted';

  const salvar = useMutation({
    mutationFn: async (mudar: (atuais: string[]) => string[]) => {
      // Relê antes de gravar para não passar por cima de outra alteração.
      const tags = await buscarTags(quoteId);
      const { data: linhas, error } = await supabase
        // rls-allow: update por id; RLS (quotes_update_scope) valida o acesso
        .from('quotes')
        .update({ tags: gravarEtiquetas(tags, mudar(lerEtiquetas(tags))) })
        .eq('id', quoteId)
        .select('id');
      if (error) throw error;
      if (!linhas.length) throw new Error('Sem permissão para alterar este orçamento.');
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: chave }),
        queryClient.invalidateQueries({ queryKey: ['quotes'] }),
      ]),
    onError: (err) => {
      toast.error('Não foi possível salvar a etiqueta', { description: sanitizeError(err) });
    },
  });

  const etiquetas = lerEtiquetas(data);
  const incluir = (evento: FormEvent) => {
    evento.preventDefault();
    const texto = nova.trim();
    if (!texto) return;
    salvar.mutate((atuais) => [...atuais, texto], { onSuccess: () => setNova('') });
  };

  if (isError) {
    return (
      <div role="alert" className="flex items-center gap-2 text-xs text-destructive">
        Não foi possível carregar as etiquetas.
        <Button variant="outline" size="sm" className="h-7" onClick={() => refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }
  if (isLoading) return <p className="text-xs text-muted-foreground">Carregando etiquetas…</p>;

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="quote-tags">
      <span className="text-xs font-medium text-muted-foreground">Etiquetas</span>
      {etiquetas.map((etiqueta) => (
        <Badge key={etiqueta} variant="secondary" className="gap-1">
          {etiqueta}
          {!bloqueado && (
            <button
              type="button"
              aria-label={`Tirar etiqueta ${etiqueta}`}
              disabled={salvar.isPending}
              onClick={() => salvar.mutate((atuais) => atuais.filter((t) => t !== etiqueta))}
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </Badge>
      ))}
      {bloqueado ? (
        <span className="text-xs text-muted-foreground">
          {etiquetas.length === 0 && 'Nenhuma. '}
          Orçamento aprovado ou convertido não pode ser alterado.
        </span>
      ) : (
        etiquetas.length < MAXIMO_DE_ETIQUETAS && (
          <form onSubmit={incluir} className="flex items-center gap-1">
            <Input
              aria-label="Nova etiqueta"
              placeholder="Nova etiqueta"
              value={nova}
              maxLength={ETIQUETA_MAXIMA}
              onChange={(e) => setNova(e.target.value)}
              className="h-7 w-40 text-xs"
            />
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              disabled={!nova.trim() || salvar.isPending}
            >
              Incluir
            </Button>
          </form>
        )
      )}
    </div>
  );
}
