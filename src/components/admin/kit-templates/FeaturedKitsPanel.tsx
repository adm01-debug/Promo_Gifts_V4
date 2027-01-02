/**
 * Escolha e ordem dos "Kits em destaque" da vitrine do Kit Maker.
 */
import { useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { useFeaturedKitIds, useSaveFeaturedKits } from '@/hooks/kit-builder/useFeaturedKits';
import type { KitTemplateRow } from '@/hooks/kit-builder/useKitTemplates';
import { sanitizeError } from '@/lib/security/sanitize-error';

interface Draft {
  /** Lista lida do banco quando a edição começou: é contra ela que o banco compara. */
  base: string[];
  ids: string[];
}

const isConflict = (error: unknown) => (error as { code?: string } | null)?.code === 'PT409';

export function FeaturedKitsPanel({ templates }: { templates: KitTemplateRow[] }) {
  const { data: savedIds, isLoading, isError, refetch } = useFeaturedKitIds();
  const save = useSaveFeaturedKits();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [search, setSearch] = useState('');

  const ids = draft?.ids ?? savedIds ?? [];
  const byId = new Map(templates.map((template) => [template.id, template]));
  const term = search.trim().toLowerCase();
  const candidates = templates.filter(
    (t) => t.is_active && !ids.includes(t.id) && t.name.toLowerCase().includes(term),
  );

  const change = (next: string[]) => {
    save.reset();
    setDraft({ base: draft?.base ?? savedIds ?? [], ids: next });
  };
  const move = (index: number, step: -1 | 1) => {
    const next = [...ids];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    change(next);
  };
  const reload = () => {
    setDraft(null);
    save.reset();
    refetch().catch(() => undefined);
  };
  const handleSave = () => {
    if (!draft) return;
    save.mutate(
      { ids: draft.ids, expected: draft.base },
      {
        onSuccess: () => {
          setDraft(null);
          toast.success('Destaques salvos');
        },
      },
    );
  };

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div>
          <h2 className="font-display text-xl font-bold">Vitrine: kits em destaque</h2>
          <p className="text-sm text-muted-foreground">
            O Kit Maker mostra só os kits desta lista, nesta ordem.
          </p>
        </div>

        {isLoading ? (
          <div role="status" className="flex items-center gap-2 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando destaques…
          </div>
        ) : isError && !savedIds ? (
          <div role="alert" className="space-y-2 text-sm">
            <p>Não foi possível carregar os destaques.</p>
            <Button variant="outline" size="sm" onClick={reload}>
              Tentar novamente
            </Button>
          </div>
        ) : (
          <>
            {ids.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhum kit em destaque. A vitrine fica vazia.
              </p>
            ) : (
              <ol aria-label="Kits em destaque na ordem da vitrine" className="space-y-2">
                {ids.map((id, index) => {
                  const kit = byId.get(id);
                  const name = kit?.name ?? 'Kit não encontrado';
                  return (
                    <li key={id} className="flex items-center gap-2 rounded-md border p-2">
                      <span className="w-6 text-sm text-muted-foreground">{index + 1}.</span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
                      {kit && !kit.is_active && (
                        <Badge variant="secondary">Inativo: não aparece</Badge>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Subir ${name}`}
                        disabled={index === 0 || save.isPending}
                        onClick={() => move(index, -1)}
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Descer ${name}`}
                        disabled={index === ids.length - 1 || save.isPending}
                        onClick={() => move(index, 1)}
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remover ${name} dos destaques`}
                        disabled={save.isPending}
                        onClick={() => change(ids.filter((other) => other !== id))}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </li>
                  );
                })}
              </ol>
            )}

            <Input
              aria-label="Buscar kit para destacar"
              placeholder="Buscar kit para destacar…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {candidates.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhum outro kit ativo para adicionar.
              </p>
            ) : (
              <ul className="max-h-48 space-y-1 overflow-y-auto">
                {candidates.map((kit) => (
                  <li key={kit.id} className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm">{kit.name}</span>
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Destacar ${kit.name}`}
                      disabled={save.isPending}
                      onClick={() => change([...ids, kit.id])}
                    >
                      <Plus className="mr-1 h-4 w-4" /> Adicionar
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            {save.isError && (
              <div role="alert" className="space-y-2 text-sm text-destructive">
                {isConflict(save.error) ? (
                  <>
                    <p>Outra pessoa alterou os destaques. Recarregue antes de salvar.</p>
                    <Button variant="outline" size="sm" onClick={reload}>
                      Recarregar lista
                    </Button>
                  </>
                ) : (
                  <p>
                    Não foi possível salvar. Sua seleção continua na tela.{' '}
                    {sanitizeError(save.error)}
                  </p>
                )}
              </div>
            )}

            <Button onClick={handleSave} disabled={!draft || save.isPending}>
              {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Salvar destaques
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
