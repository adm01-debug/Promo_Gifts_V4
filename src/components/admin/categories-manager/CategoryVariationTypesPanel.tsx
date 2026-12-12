/**
 * CategoryVariationTypesPanel — aba "Variações" da configuração de categoria.
 *
 * Edita `category_variation_types`: quais tipos de variação valem para a categoria, se são
 * obrigatórios, se valem também para as subcategorias e a ordem. Mostra os tipos efetivos
 * (próprios + herdados do pai). Sem exclusão (só dev): remover é desativar.
 */
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { sanitizeError } from '@/lib/security/sanitize-error';
import { Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  resolveEffectiveVariationTypes,
  useAllCategoryVariationLinks,
  useCategoryVariationMutations,
  useVariationTypeOptions,
} from '@/hooks/admin/useCategoryVariationTypes';

interface Props {
  categoryId: string;
  /** categoria → pai (null = raiz), para resolver a herança. */
  parentOf: ReadonlyMap<string, string | null>;
  /** categoria → nome, para mostrar "herdado de X". */
  nameOf: ReadonlyMap<string, string>;
}

export function CategoryVariationTypesPanel({ categoryId, parentOf, nameOf }: Props) {
  const all = useAllCategoryVariationLinks();
  const types = useVariationTypeOptions();
  const { add, update } = useCategoryVariationMutations(categoryId);
  const [pick, setPick] = useState('');

  const effective = useMemo(
    () => resolveEffectiveVariationTypes(categoryId, parentOf, all.data ?? []),
    [categoryId, parentOf, all.data],
  );
  const own = useMemo(
    () => (all.data ?? []).filter((l) => l.categoryId === categoryId),
    [all.data, categoryId],
  );

  const run = (action: () => Promise<unknown>, success: string): void => {
    action()
      .then(() => toast.success(success))
      .catch((err: unknown) => toast.error('Erro ao salvar', { description: sanitizeError(err) }));
  };

  if (all.isLoading) return <Skeleton className="h-32 w-full" data-testid="vt-loading" />;
  if (all.isError) {
    return (
      <div className="flex items-center gap-3 text-sm" data-testid="vt-error">
        <span className="text-destructive">Não foi possível carregar os tipos de variação.</span>
        <Button size="sm" variant="outline" onClick={() => all.refetch()}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  const linkedTypeIds = new Set(own.map((l) => l.variationTypeId));
  const available = (types.data ?? []).filter((t) => !linkedTypeIds.has(t.id));
  const busy = add.isPending || update.isPending;

  return (
    <div className="space-y-4" data-testid="category-variation-panel">
      <section className="space-y-1.5">
        <h4 className="text-sm font-semibold">Valem para esta categoria</h4>
        {effective.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="vt-effective-empty">
            Nenhum tipo de variação definido (nem herdado do pai).
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5" data-testid="vt-effective">
            {effective.map(({ link, inheritedFromCategoryId }) => (
              <Badge key={link.variationTypeId} variant={link.isRequired ? 'default' : 'secondary'}>
                {link.name}
                {link.isRequired && ' · obrigatório'}
                {inheritedFromCategoryId &&
                  ` · herdado de ${nameOf.get(inheritedFromCategoryId) ?? 'categoria pai'}`}
              </Badge>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h4 className="text-sm font-semibold">Vínculos desta categoria</h4>
        {own.length === 0 && (
          <p className="text-sm text-muted-foreground">Esta categoria não tem vínculo próprio.</p>
        )}
        <ul className="space-y-1.5">
          {own.map((link) => (
            <li
              key={link.id}
              className="flex flex-wrap items-center gap-3 rounded-md border px-3 py-1.5 text-sm"
              data-testid={`vt-row-${link.id}`}
            >
              <span className="min-w-[8rem] flex-1 font-medium">
                {link.name}
                {!link.isActive && (
                  <Badge variant="outline" className="ml-2">
                    desativado
                  </Badge>
                )}
              </span>
              <label className="flex items-center gap-1.5 text-xs">
                Ordem
                <Input
                  type="number"
                  min={0}
                  defaultValue={link.displayOrder}
                  className="h-8 w-16"
                  disabled={busy}
                  onBlur={(e) => {
                    const next = Math.max(0, Math.trunc(Number(e.target.value)) || 0);
                    if (next !== link.displayOrder) {
                      run(
                        () =>
                          update.mutateAsync({ linkId: link.id, patch: { displayOrder: next } }),
                        'Ordem atualizada',
                      );
                    }
                  }}
                />
              </label>
              <label className="flex items-center gap-1.5 text-xs">
                <Checkbox
                  checked={link.isRequired}
                  disabled={busy}
                  onCheckedChange={(checked) =>
                    run(
                      () =>
                        update.mutateAsync({
                          linkId: link.id,
                          patch: { isRequired: checked === true },
                        }),
                      'Obrigatoriedade atualizada',
                    )
                  }
                />
                Obrigatório
              </label>
              <label className="flex items-center gap-1.5 text-xs">
                <Checkbox
                  checked={link.inheritFromParent}
                  disabled={busy}
                  onCheckedChange={(checked) =>
                    run(
                      () =>
                        update.mutateAsync({
                          linkId: link.id,
                          patch: { inheritFromParent: checked === true },
                        }),
                      'Herança atualizada',
                    )
                  }
                />
                Vale também para subcategorias
              </label>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  run(
                    () =>
                      update.mutateAsync({ linkId: link.id, patch: { isActive: !link.isActive } }),
                    link.isActive ? 'Vínculo desativado' : 'Vínculo reativado',
                  )
                }
              >
                {link.isActive ? 'Desativar' : 'Reativar'}
              </Button>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2">
          <select
            aria-label="Adicionar tipo de variação"
            className="h-9 min-w-[12rem] rounded-md border border-input bg-background px-2 text-sm"
            value={pick}
            disabled={busy || types.isLoading}
            onChange={(e) => setPick(e.target.value)}
          >
            <option value="">Adicionar tipo…</option>
            {available.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            disabled={!pick || busy}
            onClick={() => {
              const typeId = pick;
              setPick('');
              run(() => add.mutateAsync(typeId), 'Tipo adicionado');
            }}
          >
            {add.isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
            Adicionar
          </Button>
          {types.isError && (
            <span className="text-xs text-destructive">Não foi possível carregar os tipos.</span>
          )}
        </div>
      </section>
    </div>
  );
}
