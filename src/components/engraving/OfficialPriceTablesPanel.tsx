/**
 * OfficialPriceTablesPanel — tabelas de preço de gravação oficiais em vigor.
 *
 * Primeiro consumidor de `v_tabela_preco_gravacao_oficial_public` no front.
 * Montado na aba "Preços" de EngravingRegistrationPage, ao lado do PricingPanel:
 * o PricingPanel simula o preço de UMA configuração; aqui é o cadastro das
 * tabelas em si (quais existem, por grupo, como cobram, piso e validade).
 *
 * Janela de validade: uma tabela pode estar `ativo = true` e, ainda assim, ter
 * `validade_inicio` no futuro ou `validade_fim` no passado. Isso é
 * inconsistência de cadastro e é destacada, porque o cálculo usa a flag `ativo`.
 */
import { useMemo, useState } from 'react';
import { AlertTriangle, DollarSign, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  useTabelasPrecoOficiais,
  type TabelaPrecoOficialRow,
} from '@/hooks/gravacao/useTabelasPrecoOficiais';

function texto(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return String(value);
}

function moeda(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/**
 * Tabela ativa cuja janela de validade não cobre hoje.
 * `hoje` entra por parâmetro para o teste não depender do relógio.
 */
export function janelaValidadeInconsistente(row: TabelaPrecoOficialRow, hoje: string): boolean {
  if (row.validade_fim && row.validade_fim < hoje) return true;
  if (row.validade_inicio && row.validade_inicio > hoje) return true;
  return false;
}

export interface GrupoResumo {
  grupo: string;
  tabelas: number;
  porCor: number;
  setupPorCor: number;
  faixaDimensional: number;
  pisoMinimo: number | null;
}

/** Resumo por grupo técnico, na ordem de mais tabelas para menos. */
export function resumirTabelas(rows: TabelaPrecoOficialRow[]): GrupoResumo[] {
  const mapa = new Map<string, GrupoResumo>();

  for (const row of rows) {
    const grupo = row.grupo_tecnica ?? 'SEM GRUPO';
    const atual: GrupoResumo = mapa.get(grupo) ?? {
      grupo,
      tabelas: 0,
      porCor: 0,
      setupPorCor: 0,
      faixaDimensional: 0,
      pisoMinimo: null,
    };

    atual.tabelas += 1;
    if (row.cobra_por_cor) atual.porCor += 1;
    if (row.custo_setup_por_cor) atual.setupPorCor += 1;
    if (row.usa_faixa_dimensional) atual.faixaDimensional += 1;

    const piso =
      row.preco_minimo_unitario === null || row.preco_minimo_unitario === ''
        ? null
        : Number(row.preco_minimo_unitario);
    if (piso !== null && Number.isFinite(piso)) {
      atual.pisoMinimo = atual.pisoMinimo === null ? piso : Math.min(atual.pisoMinimo, piso);
    }

    mapa.set(grupo, atual);
  }

  return [...mapa.values()].sort((a, b) => b.tabelas - a.tabelas || a.grupo.localeCompare(b.grupo));
}

export function OfficialPriceTablesPanel() {
  const { rows, isLoading, error, refetch, truncada } = useTabelasPrecoOficiais();
  const [busca, setBusca] = useState('');
  const [soInconsistentes, setSoInconsistentes] = useState(false);

  const hoje = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const grupos = useMemo(() => resumirTabelas(rows), [rows]);

  const inconsistentes = useMemo(
    () => rows.filter((row) => janelaValidadeInconsistente(row, hoje)),
    [rows, hoje],
  );

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const base = soInconsistentes ? inconsistentes : rows;
    if (!termo) return base;
    return base.filter((row) =>
      [row.codigo, row.codigo_curto, row.nome, row.grupo_tecnica]
        .filter(Boolean)
        .some((campo) => String(campo).toLowerCase().includes(termo)),
    );
  }, [rows, inconsistentes, busca, soInconsistentes]);

  return (
    <Card data-testid="official-price-tables-panel">
      <CardHeader className="pb-3">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <DollarSign className="h-4 w-4 text-muted-foreground" />
          Tabelas de preço oficiais
          {!isLoading && !error && (
            <Badge variant="secondary" className="text-xs" data-testid="tabelas-total">
              {rows.length} em vigor · {grupos.length} grupos
            </Badge>
          )}
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Cadastro das tabelas que o cálculo de gravação usa. Aparecem somente tabelas ativas — as
          desativadas não são visíveis para nenhum usuário logado.
        </p>
      </CardHeader>

      <CardContent className="space-y-4">
        {error ? (
          <div className="space-y-2">
            <p className="flex items-center gap-2 text-xs text-destructive">
              <AlertTriangle className="h-3.5 w-3.5" />
              Falha ao carregar tabelas de preço: {error.message}
            </p>
            <Button size="sm" variant="outline" onClick={refetch} data-testid="tabelas-retry">
              <RefreshCw className="mr-1 h-3.5 w-3.5" />
              Tentar de novo
            </Button>
          </div>
        ) : isLoading ? (
          <div className="space-y-2" data-testid="tabelas-loading">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : rows.length === 0 ? (
          <p className="text-xs text-muted-foreground" data-testid="tabelas-empty">
            Nenhuma tabela de preço oficial ativa.
          </p>
        ) : (
          <>
            {inconsistentes.length > 0 && (
              <p
                className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-xs text-amber-700 dark:text-amber-400"
                data-testid="tabelas-inconsistentes"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {inconsistentes.length} tabela(s) ativa(s) com janela de validade fora de hoje — o
                cálculo usa a tabela mesmo assim.
              </p>
            )}

            {truncada && (
              <p className="text-xs text-muted-foreground" data-testid="tabelas-truncada">
                Lista cortada no limite de carga; refine a busca.
              </p>
            )}

            <div className="overflow-x-auto" data-testid="tabelas-grupos">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Grupo técnico</TableHead>
                    <TableHead className="text-right">Tabelas</TableHead>
                    <TableHead className="text-right">Cobra por cor</TableHead>
                    <TableHead className="text-right">Setup por cor</TableHead>
                    <TableHead className="text-right">Faixa dimensional</TableHead>
                    <TableHead className="text-right">Piso mínimo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {grupos.map((g) => (
                    <TableRow key={g.grupo}>
                      <TableCell className="font-medium">{g.grupo}</TableCell>
                      <TableCell className="text-right">{g.tabelas}</TableCell>
                      <TableCell className="text-right">{g.porCor}</TableCell>
                      <TableCell className="text-right">{g.setupPorCor}</TableCell>
                      <TableCell className="text-right">{g.faixaDimensional}</TableCell>
                      <TableCell className="text-right">{moeda(g.pisoMinimo)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por código, nome ou grupo"
                className="h-8 max-w-xs text-xs"
                data-testid="tabelas-busca"
              />
              {inconsistentes.length > 0 && (
                <Button
                  size="sm"
                  variant={soInconsistentes ? 'default' : 'outline'}
                  onClick={() => setSoInconsistentes((v) => !v)}
                  data-testid="tabelas-toggle-inconsistentes"
                >
                  Só fora da validade
                </Button>
              )}
              <span className="ml-auto text-xs text-muted-foreground">
                {visiveis.length} de {rows.length}
              </span>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Código</TableHead>
                    <TableHead>Tabela</TableHead>
                    <TableHead>Grupo</TableHead>
                    <TableHead className="text-right">Máx. cores</TableHead>
                    <TableHead>Como cobra</TableHead>
                    <TableHead className="text-right">Piso</TableHead>
                    <TableHead className="text-right">Teto</TableHead>
                    <TableHead>Validade</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody data-testid="tabelas-rows">
                  {visiveis.map((row) => {
                    const cobra = [
                      row.cobra_por_cor ? 'por cor' : null,
                      row.cobra_por_area ? 'por área' : null,
                      row.cobra_por_pontos ? 'por pontos' : null,
                      row.cobra_aplicacao ? 'por aplicação' : null,
                      row.custo_setup_por_cor ? 'setup/cor' : null,
                      row.usa_faixa_dimensional ? 'faixa dim.' : null,
                    ].filter(Boolean);
                    const foraDaJanela = janelaValidadeInconsistente(row, hoje);

                    return (
                      <TableRow key={row.id}>
                        <TableCell className="font-mono text-xs">{texto(row.codigo)}</TableCell>
                        <TableCell className="max-w-[320px] text-xs">{texto(row.nome)}</TableCell>
                        <TableCell className="text-xs">{texto(row.grupo_tecnica)}</TableCell>
                        <TableCell className="text-right text-xs">{texto(row.max_cores)}</TableCell>
                        <TableCell className="text-xs">
                          {cobra.length > 0 ? cobra.join(' · ') : 'preço fixo por faixa'}
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {moeda(row.preco_minimo_unitario)}
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {moeda(row.preco_maximo_unitario)}
                        </TableCell>
                        <TableCell className="text-xs">
                          {row.validade_inicio || row.validade_fim ? (
                            <span className={foraDaJanela ? 'text-amber-600' : undefined}>
                              {texto(row.validade_inicio)} → {texto(row.validade_fim)}
                            </span>
                          ) : (
                            'sem prazo'
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {visiveis.length === 0 && (
                <p
                  className="py-2 text-xs text-muted-foreground"
                  data-testid="tabelas-sem-resultado"
                >
                  Nenhuma tabela para esse filtro.
                </p>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
