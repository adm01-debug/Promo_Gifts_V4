/**
 * CategoryConfigManager — configuração por categoria (aba Categorias de /admin/cadastros).
 *
 * Escolhe a categoria e edita, em abas, o que antes só existia no banco:
 *   - Copywriting IA  → category_copywriting_config   (lida pela edge `word-magic`)
 *   - Marketing       → category_commemorative_dates + category_target_audiences
 *   - Variações       → category_variation_types
 * A lista mostra o selo "sem copy" nas categorias sem configuração de copywriting ativa.
 * Escrita só para owner/admin (RLS); sem exclusão (só dev): desativar.
 */
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useExternalCategoriesQuery, type ExternalCategory } from '@/hooks/products';
import { useCopywritingCategoryIds } from '@/hooks/admin/useCategoryCopywriting';
import { CategoryCopywritingForm } from './CategoryCopywritingForm';
import { CategoryMarketingLinksPanel } from './CategoryMarketingLinksPanel';
import { CategoryVariationTypesPanel } from './CategoryVariationTypesPanel';
import { CategoryPrintAreasPanel } from './CategoryPrintAreasPanel';

/** Caminho "Pai › Filho" de cada categoria (com guarda contra ciclo). */
function buildPaths(categories: readonly ExternalCategory[]): Map<string, string> {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const paths = new Map<string, string>();
  for (const c of categories) {
    const parts: string[] = [];
    const seen = new Set<string>();
    let cur: ExternalCategory | undefined = c;
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      parts.unshift(cur.name);
      cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
    }
    paths.set(c.id, parts.join(' › '));
  }
  return paths;
}

export function CategoryConfigManager() {
  const { data: categories = [], isLoading, isError, refetch } = useExternalCategoriesQuery();
  const withCopy = useCopywritingCategoryIds();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');

  const paths = useMemo(() => buildPaths(categories), [categories]);
  const parentOf = useMemo(
    () => new Map<string, string | null>(categories.map((c) => [c.id, c.parent_id ?? null])),
    [categories],
  );
  const nameOf = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return categories
      .map((c) => ({ id: c.id, path: paths.get(c.id) ?? c.name }))
      .filter((r) => !term || r.path.toLowerCase().includes(term))
      .sort((a, b) => a.path.localeCompare(b.path, 'pt-BR'));
  }, [categories, paths, search]);

  const copyKnown = withCopy.isSuccess;
  const selectedMissingCopy = copyKnown && selectedId !== '' && !withCopy.data.has(selectedId);

  return (
    <Card data-testid="category-config-manager">
      <CardHeader>
        <CardTitle className="text-base">Configuração por categoria</CardTitle>
        <CardDescription>
          Copywriting da IA, padrões de marketing e tipos de variação de cada categoria. Quem edita:
          owner/admin da organização.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading && <Skeleton className="h-10 w-full" />}
        {isError && (
          <div className="flex items-center gap-3 text-sm" data-testid="category-config-error">
            <span className="text-destructive">
              Não foi possível carregar a lista de categorias.
            </span>
            <Button size="sm" variant="outline" onClick={() => refetch()}>
              Tentar novamente
            </Button>
          </div>
        )}
        {!isLoading && !isError && (
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar categoria…"
              aria-label="Buscar categoria"
              className="max-w-xs"
            />
            <select
              aria-label="Categoria"
              className="h-10 min-w-[16rem] max-w-full flex-1 rounded-md border border-input bg-background px-3 text-sm"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
            >
              <option value="">Escolha uma categoria…</option>
              {rows.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.path}
                  {copyKnown && !withCopy.data.has(r.id) ? ' — sem copy' : ''}
                </option>
              ))}
            </select>
            {selectedMissingCopy && (
              <Badge variant="outline" data-testid="badge-sem-copy">
                Sem copy
              </Badge>
            )}
          </div>
        )}
        {withCopy.isError && (
          <p className="text-xs text-muted-foreground">
            Não foi possível conferir quais categorias já têm copywriting.
          </p>
        )}

        {!isLoading && !isError && categories.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhuma categoria cadastrada.</p>
        )}

        {selectedId && (
          <Tabs defaultValue="copywriting" className="space-y-4" key={selectedId}>
            <TabsList>
              <TabsTrigger value="copywriting">Copywriting IA</TabsTrigger>
              <TabsTrigger value="marketing">Marketing</TabsTrigger>
              <TabsTrigger value="variacoes">Variações</TabsTrigger>
              <TabsTrigger value="gravacao">Áreas de gravação</TabsTrigger>
            </TabsList>
            <TabsContent value="copywriting">
              <CategoryCopywritingForm categoryId={selectedId} />
            </TabsContent>
            <TabsContent value="marketing">
              <CategoryMarketingLinksPanel categoryId={selectedId} />
            </TabsContent>
            <TabsContent value="variacoes">
              <CategoryVariationTypesPanel
                categoryId={selectedId}
                parentOf={parentOf}
                nameOf={nameOf}
              />
            </TabsContent>
            <TabsContent value="gravacao">
              <CategoryPrintAreasPanel categoryId={selectedId} />
            </TabsContent>
          </Tabs>
        )}
      </CardContent>
    </Card>
  );
}
