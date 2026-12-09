/**
 * CategoryHealthPanel — saúde da árvore de categorias.
 *
 * Fecha o buraco entre o backend e a UI: as RPCs `fn_categories_health_check`
 * e `fn_audit_category_health` existem no banco e não tinham consumidor.
 * Montado na aba Categorias do admin, acima do gerenciador.
 */
import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, Stethoscope, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useCategoryHealth,
  type CategoryHealthRow,
  type CategoryStructuralCheck,
} from '@/hooks/products/useCategoryHealth';

export const TIPO_LABELS: Record<string, string> = {
  ativa: 'ativa com produtos',
  vazia: 'vazia',
  navegacao: 'nó de navegação',
  tag_institucional: 'tag institucional',
};

const TIPO_CLASS: Record<string, string> = {
  ativa: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  vazia: 'border-destructive/40 bg-destructive/10 text-destructive',
  navegacao: 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  tag_institucional: 'border-muted-foreground/30 bg-muted text-muted-foreground',
};

const TIPO_ORDER = ['vazia', 'ativa', 'navegacao', 'tag_institucional'];

export function checkFalhou(check: CategoryStructuralCheck): boolean {
  return (check.result ?? '').toUpperCase() !== 'PASS';
}

export interface CategoriasResumo {
  total: number;
  porTipo: Record<string, number>;
  /** Categorias sem nenhum produto, nem no catálogo principal nem no PCA. */
  semProduto: number;
  /** Tipos presentes, na ordem de exibição. */
  tipos: string[];
}

export function resumirCategorias(rows: CategoryHealthRow[]): CategoriasResumo {
  const porTipo: Record<string, number> = {};
  let semProduto = 0;

  for (const row of rows) {
    const tipo = row.tipo ?? 'desconhecido';
    porTipo[tipo] = (porTipo[tipo] ?? 0) + 1;
    if ((row.produtos_main ?? 0) === 0 && (row.produtos_pca ?? 0) === 0) semProduto += 1;
  }

  const tipos = Object.keys(porTipo).sort((a, b) => {
    const ia = TIPO_ORDER.indexOf(a);
    const ib = TIPO_ORDER.indexOf(b);
    return (ia === -1 ? TIPO_ORDER.length : ia) - (ib === -1 ? TIPO_ORDER.length : ib);
  });

  return { total: rows.length, porTipo, semProduto, tipos };
}

function rotuloTipo(tipo: string): string {
  return TIPO_LABELS[tipo] ?? tipo;
}

export function CategoryHealthPanel() {
  const [search, setSearch] = useState('');
  const [tipos, setTipos] = useState<string[]>([]);
  const { checks, categorias, isLoading, error, refetch } = useCategoryHealth();

  const resumo = useMemo(() => resumirCategorias(categorias), [categorias]);
  const falhas = useMemo(() => checks.filter(checkFalhou), [checks]);

  const visiveis = useMemo(() => {
    const termo = search.trim().toLowerCase();
    return categorias.filter((row) => {
      if (tipos.length > 0 && !tipos.includes(row.tipo ?? 'desconhecido')) return false;
      if (!termo) return true;
      return (row.categoria_nome ?? '').toLowerCase().includes(termo);
    });
  }, [categorias, search, tipos]);

  function toggleTipo(tipo: string) {
    setTipos((atual) =>
      atual.includes(tipo) ? atual.filter((item) => item !== tipo) : [...atual, tipo],
    );
  }

  return (
    <Card data-testid="category-health-panel">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
          <Stethoscope className="h-4 w-4 text-muted-foreground" />
          Saúde da árvore de categorias
          <span className="text-[11px] font-normal text-muted-foreground">
            10 verificações estruturais e a situação de cada categoria
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Não foi possível carregar a auditoria: {error.message}
            </span>
            <Button size="sm" variant="outline" onClick={refetch} data-testid="saude-retry">
              <RefreshCw className="mr-1 h-3 w-3" /> Tentar de novo
            </Button>
          </div>
        ) : isLoading ? (
          <div className="space-y-2" data-testid="saude-loading">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : checks.length === 0 && categorias.length === 0 ? (
          <p className="text-xs text-muted-foreground" data-testid="saude-empty">
            A auditoria não devolveu nenhuma verificação nem categoria.
          </p>
        ) : (
          <>
            <div
              className={`flex items-center gap-2 rounded-lg border p-2 text-xs ${
                falhas.length === 0
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-destructive/40 bg-destructive/10 text-destructive'
              }`}
              data-testid="saude-estrutura"
            >
              {falhas.length === 0 ? (
                <>
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Estrutura íntegra — {checks.length} verificações passaram (sem órfão, contador
                  fora de sincronia, slug duplicado ou referência circular).
                </>
              ) : (
                <>
                  <XCircle className="h-4 w-4 shrink-0" />
                  {falhas.length} de {checks.length} verificações falharam — a navegação do site
                  pode estar quebrada.
                </>
              )}
            </div>

            {falhas.length > 0 && (
              <ul className="space-y-1" data-testid="saude-falhas">
                {falhas.map((check) => (
                  <li
                    key={check.check_id ?? check.check_name}
                    className="rounded-lg border border-destructive/40 bg-destructive/5 p-2 text-xs"
                  >
                    <span className="font-medium">{check.check_name}</span>
                    {check.affected_rows ? (
                      <Badge variant="outline" className="ml-2 text-[10px]">
                        {check.affected_rows} linha(s)
                      </Badge>
                    ) : null}
                    <p className="text-muted-foreground">{check.details}</p>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span data-testid="saude-total">{resumo.total} categorias auditadas</span>
              {resumo.tipos.map((tipo) => (
                <button
                  key={tipo}
                  type="button"
                  onClick={() => toggleTipo(tipo)}
                  aria-pressed={tipos.includes(tipo)}
                  className={`rounded-full border px-2 py-0.5 transition-opacity hover:opacity-80 ${
                    tipos.includes(tipo) ? (TIPO_CLASS[tipo] ?? '') : 'border-border/60'
                  }`}
                >
                  {rotuloTipo(tipo)}: {resumo.porTipo[tipo]}
                </button>
              ))}
            </div>

            {(resumo.porTipo.vazia ?? 0) > 0 && (
              <p
                className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive"
                data-testid="saude-alerta-vazias"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {resumo.porTipo.vazia} categorias estão visíveis no site e não têm nenhum produto —
                o cliente clica e não encontra nada.
              </p>
            )}

            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Filtrar por nome da categoria…"
              className="h-8 text-xs"
              aria-label="Filtrar categorias da auditoria"
              data-testid="saude-busca"
            />

            {visiveis.length === 0 ? (
              <p className="text-xs text-muted-foreground" data-testid="saude-sem-resultado">
                Nenhuma categoria bate com esse filtro.
              </p>
            ) : (
              <div className="max-h-[420px] overflow-auto">
                <table
                  className="w-full text-xs"
                  aria-label="Situação de cada categoria"
                  data-testid="saude-rows"
                >
                  <thead className="sticky top-0 bg-background text-left text-muted-foreground">
                    <tr className="border-b">
                      <th scope="col" className="py-1 pr-3 font-medium">
                        Categoria
                      </th>
                      <th scope="col" className="py-1 pr-3 text-right font-medium">
                        Nível
                      </th>
                      <th scope="col" className="py-1 pr-3 text-right font-medium">
                        Produtos
                      </th>
                      <th scope="col" className="py-1 pr-3 text-right font-medium">
                        Subcategorias
                      </th>
                      <th scope="col" className="py-1 pr-3 font-medium">
                        Situação
                      </th>
                      <th scope="col" className="py-1 font-medium">
                        Ação recomendada
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visiveis.map((row) => {
                      const tipo = row.tipo ?? 'desconhecido';
                      const produtos = (row.produtos_main ?? 0) + (row.produtos_pca ?? 0);
                      return (
                        <tr
                          key={row.categoria_id}
                          className="border-b border-border/40 last:border-0"
                        >
                          <td className="max-w-[220px] truncate py-1 pr-3">
                            {row.categoria_nome ?? '—'}
                          </td>
                          <td className="py-1 pr-3 text-right font-mono text-muted-foreground">
                            {row.nivel ?? '—'}
                          </td>
                          <td className="py-1 pr-3 text-right font-mono">{produtos}</td>
                          <td className="py-1 pr-3 text-right font-mono text-muted-foreground">
                            {row.descendentes ?? 0}
                          </td>
                          <td className="py-1 pr-3">
                            <Badge
                              variant="outline"
                              className={`text-[10px] ${TIPO_CLASS[tipo] ?? ''}`}
                            >
                              {rotuloTipo(tipo)}
                            </Badge>
                          </td>
                          <td className="py-1 text-muted-foreground">
                            {row.acao_recomendada ?? '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
