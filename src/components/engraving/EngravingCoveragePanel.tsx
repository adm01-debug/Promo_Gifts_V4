/**
 * Painel de cobertura de gravação (/admin/auditoria-propriedade).
 *
 * Lê três views de auditoria que o banco já agrega e que nenhuma tela
 * consumia: `v_gravacao_cobertura`, `v_audit_cobertura_tecnicas` e
 * `v_audit_paradoxos_gravacao`.
 *
 * O número que decide: quantos produtos ativos não têm nenhuma técnica de
 * gravação configurada. Numa loja de brindes personalizados, produto sem
 * técnica não pode ser personalizado — e o paradoxo P2 da view conta
 * exatamente isso.
 */
import { useState } from 'react';
import { AlertTriangle, Search, Stamp } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
  PARADOXOS_LIMIT,
  useEngravingCoverage,
  type CoberturaRow,
  type Numerico,
  type ParadoxoRow,
} from '@/hooks/gravacao/useEngravingCoverage';

/** `numeric` do PostgREST chega como string ou número. */
export function paraNumero(valor: Numerico): number | null {
  if (valor === null) return null;
  const n = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(n) ? n : null;
}

export interface ResumoCobertura {
  tabelas: number;
  ativas: number;
  inativas: number;
  semProduto: number;
  /** Técnica ligada que nenhum produto usa: existe no catálogo e não vende. */
  ativasSemProduto: number;
  /** Técnica desligada que ainda tem produto apontando para ela. */
  inativasComProduto: number;
  grupos: number;
}

export function resumirCobertura(rows: CoberturaRow[]): ResumoCobertura {
  const grupos = new Set<string>();
  let ativas = 0;
  let inativas = 0;
  let semProduto = 0;
  let ativasSemProduto = 0;
  let inativasComProduto = 0;

  for (const row of rows) {
    if (row.grupo_tecnica) grupos.add(row.grupo_tecnica);
    const produtos = row.produtos_configurados ?? 0;
    const ativa = row.tecnica_ativa === true;
    if (ativa) ativas += 1;
    else inativas += 1;
    if (produtos === 0) semProduto += 1;
    if (ativa && produtos === 0) ativasSemProduto += 1;
    if (!ativa && produtos > 0) inativasComProduto += 1;
  }

  return {
    tabelas: rows.length,
    ativas,
    inativas,
    semProduto,
    ativasSemProduto,
    inativasComProduto,
    grupos: grupos.size,
  };
}

export interface ParadoxoAgrupado {
  codigo: string;
  descricao: string;
  severidade: string;
  linhas: number;
}

/**
 * Agrupa os paradoxos carregados por código. A contagem é das linhas em mão,
 * não do total da view: quando a lista está truncada o painel diz isso ao lado.
 */
export function agruparParadoxos(rows: ParadoxoRow[]): ParadoxoAgrupado[] {
  const mapa = new Map<string, ParadoxoAgrupado>();
  for (const row of rows) {
    const codigo = row.codigo_paradoxo ?? 'sem código';
    const atual = mapa.get(codigo);
    if (atual) {
      atual.linhas += 1;
      continue;
    }
    mapa.set(codigo, {
      codigo,
      descricao: row.descricao ?? 'sem descrição',
      severidade: (row.severidade ?? 'sem severidade').toUpperCase(),
      linhas: 1,
    });
  }
  return Array.from(mapa.values()).sort(
    (a, b) => b.linhas - a.linhas || a.codigo.localeCompare(b.codigo),
  );
}

export function classeDaSeveridade(severidade: string | null): string {
  const s = (severidade ?? '').toUpperCase();
  if (s === 'ALTO' || s === 'CRITICO' || s === 'CRÍTICO') return 'bg-red-100 text-red-900';
  if (s === 'MEDIO' || s === 'MÉDIO') return 'bg-amber-100 text-amber-900';
  return 'bg-muted text-muted-foreground';
}

export function formatarPct(valor: Numerico): string {
  const n = paraNumero(valor);
  if (n === null) return '—';
  return `${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

export function formatarLargura(min: Numerico, max: Numerico): string {
  const a = paraNumero(min);
  const b = paraNumero(max);
  if (a === null && b === null) return '—';
  if (a !== null && b !== null && a !== b) return `${a}–${b} cm`;
  return `${a ?? b} cm`;
}

function Kpi({
  rotulo,
  valor,
  testid,
  alerta = false,
}: {
  rotulo: string;
  valor: string;
  testid: string;
  alerta?: boolean;
}) {
  return (
    <div className="rounded-lg border p-3" data-testid={testid}>
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className={alerta ? 'text-xl font-semibold text-red-700' : 'text-xl font-semibold'}>
        {valor}
      </p>
    </div>
  );
}

export function EngravingCoveragePanel() {
  const { data, isLoading, isError, error, refetch } = useEngravingCoverage();
  const [busca, setBusca] = useState('');

  if (isLoading) {
    return (
      <Card data-testid="gravacao-cobertura-panel">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Stamp className="h-5 w-5" /> Cobertura de gravação
          </CardTitle>
        </CardHeader>
        <CardContent data-testid="gravacao-cobertura-loading">
          <Skeleton className="h-6 w-56" />
          <Skeleton className="mt-2 h-24 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card data-testid="gravacao-cobertura-panel">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Stamp className="h-5 w-5" /> Cobertura de gravação
          </CardTitle>
        </CardHeader>
        <CardContent data-testid="gravacao-cobertura-erro">
          <p className="text-sm text-red-700">
            Não foi possível carregar a auditoria de gravação
            {error?.message ? `: ${error.message}` : '.'}
          </p>
          <Button
            className="mt-2"
            size="sm"
            variant="outline"
            onClick={refetch}
            data-testid="gravacao-cobertura-retry"
          >
            Tentar de novo
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!data || (data.cobertura.length === 0 && data.totalParadoxos === 0)) {
    return (
      <Card data-testid="gravacao-cobertura-panel">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Stamp className="h-5 w-5" /> Cobertura de gravação
          </CardTitle>
        </CardHeader>
        <CardContent data-testid="gravacao-cobertura-empty">
          <p className="text-sm text-muted-foreground">
            Nenhuma tabela de gravação e nenhum paradoxo registrado.
          </p>
        </CardContent>
      </Card>
    );
  }

  const resumo = resumirCobertura(data.cobertura);
  const agrupados = agruparParadoxos(data.paradoxos);
  const termo = busca.trim().toLowerCase();
  const filtradas = termo
    ? data.cobertura.filter((row) =>
        [row.codigo_tabela, row.tecnica_nome, row.grupo_tecnica]
          .filter((v): v is string => typeof v === 'string')
          .some((v) => v.toLowerCase().includes(termo)),
      )
    : data.cobertura;

  return (
    <Card data-testid="gravacao-cobertura-panel">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Stamp className="h-5 w-5" /> Cobertura de gravação
        </CardTitle>
        <CardDescription>
          {resumo.tabelas} tabelas de preço em {resumo.grupos} grupos de técnica, e os defeitos de
          configuração que a auditoria do banco encontrou.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi
            rotulo="Defeitos de configuração"
            valor={data.totalParadoxos.toLocaleString('pt-BR')}
            testid="gravacao-total-paradoxos"
            alerta={data.totalParadoxos > 0}
          />
          <Kpi
            rotulo="Tabelas ativas"
            valor={resumo.ativas.toLocaleString('pt-BR')}
            testid="gravacao-ativas"
          />
          <Kpi
            rotulo="Ativas sem nenhum produto"
            valor={resumo.ativasSemProduto.toLocaleString('pt-BR')}
            testid="gravacao-ativas-sem-produto"
            alerta={resumo.ativasSemProduto > 0}
          />
          <Kpi
            rotulo="Desligadas com produto"
            valor={resumo.inativasComProduto.toLocaleString('pt-BR')}
            testid="gravacao-inativas-com-produto"
            alerta={resumo.inativasComProduto > 0}
          />
        </div>

        {agrupados.length > 0 && (
          <div className="space-y-2" data-testid="gravacao-paradoxos">
            {agrupados.map((p) => (
              <div
                key={p.codigo}
                className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    <Badge className={classeDaSeveridade(p.severidade)}>{p.severidade}</Badge>{' '}
                    <span className="ml-1">{p.codigo}</span> — {p.descricao}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {p.linhas.toLocaleString('pt-BR')} linhas entre as carregadas
                  </p>
                </div>
              </div>
            ))}
            {data.truncado && (
              <p className="text-xs text-muted-foreground" data-testid="gravacao-truncada">
                Mostrando as {PARADOXOS_LIMIT.toLocaleString('pt-BR')} primeiras de{' '}
                {data.totalParadoxos.toLocaleString('pt-BR')} linhas; o total acima vem da contagem
                no banco, o agrupamento vem das linhas carregadas.
              </p>
            )}
          </div>
        )}

        <div className="flex items-center gap-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Filtrar por tabela, técnica ou grupo"
            className="max-w-sm"
            data-testid="gravacao-busca"
          />
        </div>

        {filtradas.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="gravacao-sem-resultado">
            Nenhuma tabela de gravação corresponde ao filtro.
          </p>
        ) : (
          <Table data-testid="gravacao-tabelas">
            <TableHeader>
              <TableRow>
                <TableHead>Tabela</TableHead>
                <TableHead>Técnica</TableHead>
                <TableHead>Grupo</TableHead>
                <TableHead className="text-right">Produtos</TableHead>
                <TableHead className="text-right">Áreas</TableHead>
                <TableHead className="text-right">% do catálogo</TableHead>
                <TableHead>Largura</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtradas.map((row) => (
                <TableRow key={row.codigo_tabela ?? row.tecnica_nome ?? ''}>
                  <TableCell className="font-mono text-xs">{row.codigo_tabela ?? '—'}</TableCell>
                  <TableCell>
                    {row.tecnica_nome ?? '—'}
                    {row.tecnica_ativa === false && (
                      <Badge className="ml-2 bg-muted text-muted-foreground">desligada</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">{row.grupo_tecnica ?? '—'}</TableCell>
                  <TableCell className="text-right">
                    {(row.produtos_configurados ?? 0).toLocaleString('pt-BR')}
                  </TableCell>
                  <TableCell className="text-right">
                    {(row.total_areas_configuradas ?? 0).toLocaleString('pt-BR')}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatarPct(row.pct_produtos_ativos)}
                  </TableCell>
                  <TableCell className="text-xs">
                    {formatarLargura(row.min_largura_cm, row.max_largura_cm)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
