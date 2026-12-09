/**
 * CategoryMarketingLinksPanel — aba "Marketing" da configuração de categoria.
 *
 * Edita os padrões de marketing da categoria: datas comemorativas (category_commemorative_dates) e
 * públicos-alvo (category_target_audiences). A aba Marketing do produto oferece estes vínculos como
 * sugestão ("Aplicar sugestões da categoria"). Sem exclusão (só dev): remover é desativar.
 */
import { useState } from 'react';
import { toast } from 'sonner';
import { sanitizeError } from '@/lib/security/sanitize-error';
import { Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  RELEVANCE_MAX,
  RELEVANCE_MIN,
  clampRelevance,
  useCategoryMarketingLinks,
  useCategoryMarketingMutations,
  useMarketingOptions,
  type CategoryMarketingKind,
} from '@/hooks/admin/useCategoryMarketingLinks';

const TITLES: Record<CategoryMarketingKind, { title: string; empty: string; addLabel: string }> = {
  datasComemorativas: {
    title: 'Datas comemorativas',
    empty: 'Nenhuma data vinculada a esta categoria.',
    addLabel: 'Adicionar data…',
  },
  publicoAlvo: {
    title: 'Públicos-alvo',
    empty: 'Nenhum público vinculado a esta categoria.',
    addLabel: 'Adicionar público…',
  },
};

function KindSection({ kind, categoryId }: { kind: CategoryMarketingKind; categoryId: string }) {
  const links = useCategoryMarketingLinks(kind, categoryId);
  const options = useMarketingOptions(kind);
  const { add, update } = useCategoryMarketingMutations(kind, categoryId);
  const [pick, setPick] = useState('');
  const text = TITLES[kind];

  const run = (action: () => Promise<unknown>, success: string): void => {
    action()
      .then(() => toast.success(success))
      .catch((err: unknown) => toast.error('Erro ao salvar', { description: sanitizeError(err) }));
  };

  if (links.isLoading)
    return <Skeleton className="h-24 w-full" data-testid={`mkt-loading-${kind}`} />;
  if (links.isError) {
    return (
      <div className="flex items-center gap-3 text-sm" data-testid={`mkt-error-${kind}`}>
        <span className="text-destructive">
          Não foi possível carregar {text.title.toLowerCase()}.
        </span>
        <Button size="sm" variant="outline" onClick={() => links.refetch()}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  const rows = links.data ?? [];
  const linkedIds = new Set(rows.map((r) => r.optionId));
  const available = (options.data ?? []).filter((o) => !linkedIds.has(o.id));
  const busy = add.isPending || update.isPending;

  return (
    <section className="space-y-2" data-testid={`mkt-section-${kind}`}>
      <h4 className="text-sm font-semibold">{text.title}</h4>
      {rows.length === 0 && <p className="text-sm text-muted-foreground">{text.empty}</p>}
      <ul className="space-y-1.5">
        {rows.map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-center gap-3 rounded-md border px-3 py-1.5 text-sm"
            data-testid={`mkt-row-${row.id}`}
          >
            <span className="min-w-[8rem] flex-1 font-medium">
              {row.name}
              {!row.isActive && (
                <Badge variant="outline" className="ml-2">
                  desativado
                </Badge>
              )}
            </span>
            <label className="flex items-center gap-1.5 text-xs">
              Relevância
              <Input
                type="number"
                min={RELEVANCE_MIN}
                max={RELEVANCE_MAX}
                defaultValue={row.relevanceScore}
                className="h-8 w-16"
                disabled={busy}
                onBlur={(e) => {
                  const next = clampRelevance(Number(e.target.value));
                  if (next !== row.relevanceScore) {
                    run(
                      () => update.mutateAsync({ linkId: row.id, patch: { relevanceScore: next } }),
                      'Relevância atualizada',
                    );
                  }
                }}
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs">
              <Checkbox
                checked={row.isPrimary}
                disabled={busy}
                onCheckedChange={(checked) =>
                  run(
                    () =>
                      update.mutateAsync({
                        linkId: row.id,
                        patch: { isPrimary: checked === true },
                      }),
                    'Principal atualizado',
                  )
                }
              />
              Principal
            </label>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() =>
                run(
                  () => update.mutateAsync({ linkId: row.id, patch: { isActive: !row.isActive } }),
                  row.isActive ? 'Vínculo desativado' : 'Vínculo reativado',
                )
              }
            >
              {row.isActive ? 'Desativar' : 'Reativar'}
            </Button>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-2">
        <select
          aria-label={text.addLabel}
          className="h-9 min-w-[12rem] rounded-md border border-input bg-background px-2 text-sm"
          value={pick}
          disabled={busy || options.isLoading}
          onChange={(e) => setPick(e.target.value)}
        >
          <option value="">{text.addLabel}</option>
          {available.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          disabled={!pick || busy}
          onClick={() => {
            const optionId = pick;
            setPick('');
            run(() => add.mutateAsync(optionId), 'Vínculo adicionado');
          }}
        >
          {add.isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
          Adicionar
        </Button>
        {options.isError && (
          <span className="text-xs text-destructive">
            Não foi possível carregar a lista de opções.
          </span>
        )}
      </div>
    </section>
  );
}

export function CategoryMarketingLinksPanel({ categoryId }: { categoryId: string }) {
  return (
    <div className="space-y-6" data-testid="category-marketing-panel">
      <KindSection kind="datasComemorativas" categoryId={categoryId} />
      <KindSection kind="publicoAlvo" categoryId={categoryId} />
    </div>
  );
}
