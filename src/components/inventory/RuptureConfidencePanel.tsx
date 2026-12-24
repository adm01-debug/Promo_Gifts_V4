/**
 * RuptureConfidencePanel — o quanto o alerta de ruptura dá para confiar.
 *
 * Duas views sem tela até agora (`vw_rupture_confidence_audit` e
 * `vw_rupture_live_divergence`). O painel responde duas perguntas de negócio:
 *
 * 1. em quantos itens a classificação de ruptura se apoia em dados fracos —
 *    porque um "RUPTURA" com confiança insuficiente manda comprar sem motivo,
 *    e um "OK" com confiança insuficiente deixa vender o que não tem;
 * 2. em quais itens a classificação mudou desde o último retrato, que é onde
 *    a decisão de compra de ontem já não vale.
 */
import { useMemo, useState } from 'react';

import { AlertTriangle, RefreshCw, ShieldQuestion } from 'lucide-react';

import {
  useRuptureConfidence,
  type RuptureConfidenceRow,
  type RuptureDivergenceRow,
} from '@/hooks/stock/useRuptureConfidence';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function paraNumero(valor: number | string | null | undefined): number | null {
  if (valor === null || valor === undefined) return null;
  const n = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(n) ? n : null;
}

/** Confiança que não sustenta decisão de compra. */
export function confiancaFraca(nivel: string | null): boolean {
  const n = (nivel ?? '').toUpperCase();
  return n === 'BAIXA' || n === 'INSUFICIENTE';
}

export interface ResumoConfianca {
  itens: number;
  fracos: number;
  rupturaFraca: number;
  okFraco: number;
  criticoFraco: number;
}

/**
 * Soma os grupos. Cada linha da view já é um grupo com sua contagem em
 * `total_vss`, então somar as linhas dá o total de itens classificados.
 */
export function resumirConfianca(rows: RuptureConfidenceRow[]): ResumoConfianca {
  return rows.reduce<ResumoConfianca>(
    (acumulado, row) => {
      const n = paraNumero(row.total_vss) ?? 0;
      const nivel = (row.nivel_alerta ?? '').toUpperCase();
      const fraca = confiancaFraca(row.confidence_level);

      return {
        itens: acumulado.itens + n,
        fracos: acumulado.fracos + (fraca ? n : 0),
        rupturaFraca: acumulado.rupturaFraca + (fraca && nivel === 'RUPTURA' ? n : 0),
        okFraco: acumulado.okFraco + (fraca && nivel === 'OK' ? n : 0),
        criticoFraco: acumulado.criticoFraco + (fraca && nivel === 'CRÍTICO' ? n : 0),
      };
    },
    { itens: 0, fracos: 0, rupturaFraca: 0, okFraco: 0, criticoFraco: 0 },
  );
}

const NIVEL_CLASSE: Record<string, string> = {
  ATENÇÃO: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  ALERTA: 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300',
  CRÍTICO: 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300',
  OK: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  RUPTURA: 'border-red-600/50 bg-red-600/15 text-red-700 dark:text-red-300',
};

export function classeDoNivel(nivel: string | null): string {
  return NIVEL_CLASSE[(nivel ?? '').toUpperCase()] ?? 'border-border text-muted-foreground';
}

export function formatarDia(ts: string | null): string {
  if (!ts) return 'sem data';
  const data = new Date(ts.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'));
  if (Number.isNaN(data.getTime())) return 'sem data';
  return data.toLocaleDateString('pt-BR');
}

export function diasDesde(ts: string | null, hoje: string): number | null {
  if (!ts) return null;
  const inicio = new Date(ts.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'));
  const fim = new Date(hoje);
  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime())) return null;
  return Math.floor((fim.getTime() - inicio.getTime()) / 86400000);
}

/**
 * Texto curto do que mudou, em português de negócio.
 *
 * Mostra sempre cobertura e prazo de entrega quando os dois existem: a
 * comparação entre eles é o que explica o nível, e o corte que o classificador
 * usa não é 1:1 (o SKU 30504-108-G vira ALERTA com 10,5 dias de cobertura para
 * 7 de entrega), então o painel dá os dois números em vez de afirmar a regra.
 */
export function explicarDrift(row: RuptureDivergenceRow): string {
  const de = row.nivel_snapshot ?? 'sem nível';
  const para = row.nivel_live ?? 'sem nível';
  const cobertura = paraNumero(row.cobertura_live);
  const lead = row.lead_time_efetivo;

  if (cobertura !== null && lead !== null) {
    return `${de} → ${para} · cobertura ${cobertura} dias, entrega em ${lead}`;
  }
  return `${de} → ${para}`;
}

export interface RuptureConfidencePanelProps {
  /** Injetado nos testes para a contagem de dias não depender do relógio. */
  hoje?: string;
}

export function RuptureConfidencePanel({ hoje }: RuptureConfidencePanelProps = {}) {
  const { confianca, divergencias, isLoading, isError, error, refetch } = useRuptureConfidence();
  const [soFracos, setSoFracos] = useState(false);

  const resumo = useMemo(() => resumirConfianca(confianca), [confianca]);
  const agora = hoje ?? new Date().toISOString();

  const gruposFracos = useMemo(
    () =>
      confianca
        .filter((row) => confiancaFraca(row.confidence_level))
        .sort((a, b) => (paraNumero(b.total_vss) ?? 0) - (paraNumero(a.total_vss) ?? 0)),
    [confianca],
  );

  const grupos = soFracos ? gruposFracos : confianca;

  if (isLoading) {
    return (
      <Card data-testid="ruptura-confianca-loading">
        <CardHeader>
          <CardTitle className="text-base">Confiança do alerta de ruptura</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-32 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card data-testid="ruptura-confianca-erro">
        <CardHeader>
          <CardTitle className="text-base">Confiança do alerta de ruptura</CardTitle>
          <CardDescription>{error?.message ?? 'Erro ao carregar a auditoria.'}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            size="sm"
            variant="outline"
            onClick={refetch}
            data-testid="ruptura-confianca-retry"
          >
            <RefreshCw className="mr-2 h-3.5 w-3.5" />
            Tentar de novo
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (confianca.length === 0 && divergencias.length === 0) {
    return (
      <Card data-testid="ruptura-confianca-empty">
        <CardHeader>
          <CardTitle className="text-base">Confiança do alerta de ruptura</CardTitle>
          <CardDescription>
            Nenhum item classificado ainda — a auditoria de ruptura não tem dados.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card data-testid="ruptura-confianca-panel">
      <CardHeader className="gap-1">
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldQuestion className="h-4 w-4" />
          Confiança do alerta de ruptura
        </CardTitle>
        <CardDescription>
          Quando o sistema diz &quot;vai faltar&quot; ou &quot;tem de sobra&quot;, aqui está o
          quanto essa conta se apoia em histórico de verdade. Confiança fraca significa decidir
          compra no escuro.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg border p-2" data-testid="ruptura-itens">
            <p className="text-lg font-semibold">{resumo.itens}</p>
            <p className="text-[11px] text-muted-foreground">itens classificados</p>
          </div>
          <button
            type="button"
            onClick={() => setSoFracos((atual) => !atual)}
            className={`rounded-lg border p-2 text-left transition ${soFracos ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'}`}
            data-testid="ruptura-fracos"
          >
            <p className="text-lg font-semibold text-destructive">{resumo.fracos}</p>
            <p className="text-[11px] text-muted-foreground">confiança fraca</p>
          </button>
          <div className="rounded-lg border p-2" data-testid="ruptura-ruptura-fraca">
            <p className="text-lg font-semibold">{resumo.rupturaFraca}</p>
            <p className="text-[11px] text-muted-foreground">&quot;vai faltar&quot; sem base</p>
          </div>
          <div className="rounded-lg border p-2" data-testid="ruptura-ok-fraco">
            <p className="text-lg font-semibold">{resumo.okFraco}</p>
            <p className="text-[11px] text-muted-foreground">&quot;tem de sobra&quot; sem base</p>
          </div>
        </div>

        {resumo.criticoFraco > 0 && (
          <p
            className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive"
            data-testid="ruptura-alerta-critico"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              {resumo.criticoFraco} item(ns) estão marcados como CRÍTICO sem histórico que sustente
              a conta. Confirmar o estoque na mão antes de comprar.
            </span>
          </p>
        )}

        <div>
          <p className="mb-1 text-xs font-medium">
            Por fornecedor e nível{' '}
            {soFracos && <span className="text-muted-foreground">(só confiança fraca)</span>}
          </p>
          {grupos.length === 0 ? (
            <p
              className="py-4 text-center text-xs text-muted-foreground"
              data-testid="ruptura-grupos-vazio"
            >
              Nenhum grupo com confiança fraca.
            </p>
          ) : (
            <div
              className="divide-y divide-border/60 rounded-lg border"
              data-testid="ruptura-grupos"
            >
              {grupos.map((row) => (
                <div
                  key={`${row.supplier_name}-${row.nivel_alerta}-${row.confidence_level}`}
                  className="flex flex-wrap items-center gap-2 px-3 py-1.5 text-xs"
                >
                  <Badge variant="outline" className={classeDoNivel(row.nivel_alerta)}>
                    {row.nivel_alerta ?? 'sem nível'}
                  </Badge>
                  <span className="font-medium">{row.supplier_name ?? 'sem fornecedor'}</span>
                  <span
                    className={
                      confiancaFraca(row.confidence_level)
                        ? 'font-medium text-destructive'
                        : 'text-muted-foreground'
                    }
                  >
                    confiança {row.confidence_level ?? 'desconhecida'}
                  </span>
                  <span className="ml-auto font-mono font-medium">
                    {paraNumero(row.total_vss) ?? 0}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <p className="mb-1 text-xs font-medium">
            Mudou de nível desde o último retrato ({divergencias.length})
          </p>
          {divergencias.length === 0 ? (
            <p
              className="py-4 text-center text-xs text-muted-foreground"
              data-testid="ruptura-divergencias-vazio"
            >
              Nenhuma classificação mudou — o retrato e o estoque de agora concordam.
            </p>
          ) : (
            <div
              className="divide-y divide-border/60 rounded-lg border"
              data-testid="ruptura-divergencias"
            >
              {divergencias.map((row) => {
                const dias = diasDesde(row.last_synced_at, agora);
                return (
                  <div key={row.vss_id} className="space-y-0.5 px-3 py-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className={classeDoNivel(row.nivel_live)}>
                        {row.nivel_live ?? 'sem nível'}
                      </Badge>
                      <span className="font-mono font-medium">
                        {row.supplier_sku ?? 'sem código'}
                      </span>
                      <span className="text-muted-foreground">
                        {row.supplier_name ?? 'sem fornecedor'}
                      </span>
                      <span className="ml-auto text-muted-foreground">
                        sincronizado em {formatarDia(row.last_synced_at)}
                        {dias !== null && dias > 30 && (
                          <span className="ml-1 font-medium text-destructive">
                            ({dias} dias atrás)
                          </span>
                        )}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {explicarDrift(row)} · estoque {row.stock_live ?? '—'}
                      {row.delta_stock !== null &&
                        row.delta_stock !== 0 &&
                        ` (${row.delta_stock > 0 ? '+' : ''}${row.delta_stock} desde o retrato)`}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
