/**
 * SeoAuditSnapshotPanel — nota de SEO de cada produto do catálogo
 * (`public.product_seo`, via `useSeoAuditSnapshot`).
 *
 * A auditoria nunca apareceu em tela. Dois fatos que o painel precisa deixar
 * na cara:
 *
 * 1. os números são da ÚLTIMA rodada, não de hoje — e a última rodada foi em
 *    16/07/2026, ou seja, a auditoria agendada parou de rodar. O painel mostra
 *    a data e quantos dias se passaram, em vermelho quando passa de 30;
 * 2. a lista é a fila de trabalho (pior nota primeiro), então o ranking de
 *    problemas é calculado só sobre as linhas carregadas e o rótulo diz isso.
 */
import { useMemo, useState } from 'react';

import { AlertTriangle, RefreshCw, Search } from 'lucide-react';

import { useSeoAuditSnapshot, type SeoAuditRow } from '@/hooks/products/useSeoAuditSnapshot';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

export type FaixaNota = 'bom' | 'critico' | 'melhorar' | 'sem_nota';

export function faixaDaNota(nota: number | null): FaixaNota {
  if (nota === null || !Number.isFinite(nota)) return 'sem_nota';
  if (nota < 50) return 'critico';
  if (nota < 80) return 'melhorar';
  return 'bom';
}

const FAIXA_CLASSE: Record<FaixaNota, string> = {
  bom: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  critico: 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300',
  melhorar: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  sem_nota: 'border-border text-muted-foreground',
};

/**
 * Um item do array pode ser texto ou um objeto `{ code, message, severity }`.
 * Ler só o texto descartava justamente os problemas `critical` gravados como
 * objeto (ex.: `MISSING_PRIMARY_IMAGE`), que sumiam do painel em silêncio.
 */
function textoDoProblema(item: unknown): string | null {
  if (typeof item === 'string') return item;
  if (typeof item !== 'object' || item === null || Array.isArray(item)) return null;
  const mensagem = (item as { message?: unknown }).message;
  if (typeof mensagem === 'string') return mensagem;
  const codigo = (item as { code?: unknown }).code;
  return typeof codigo === 'string' ? codigo : null;
}

/** Lista de problemas em texto. O jsonb pode vir como array, string ou nulo. */
export function lerProblemas(issues: unknown): string[] {
  if (Array.isArray(issues))
    return issues.map(textoDoProblema).filter((item): item is string => item !== null);
  if (typeof issues === 'string') {
    try {
      const parsed: unknown = JSON.parse(issues);
      return Array.isArray(parsed)
        ? parsed.map(textoDoProblema).filter((item): item is string => item !== null)
        : [];
    } catch {
      return [];
    }
  }
  return [];
}

export interface TituloDaLinha {
  titulo: string;
  slug: string | null;
}

export function tituloDaLinha(row: SeoAuditRow): TituloDaLinha {
  const snapshot = row.meta_snapshot;
  const campo = (nome: string): string | null => {
    if (typeof snapshot !== 'object' || snapshot === null || Array.isArray(snapshot)) return null;
    const valor = Object.entries(snapshot).find(([chave]) => chave === nome)?.at(1);
    return typeof valor === 'string' ? valor : null;
  };
  const metaTitle = campo('meta_title');
  const slug = campo('slug');

  return { titulo: metaTitle ?? slug ?? row.entity_id, slug };
}

export function diasDesde(ts: string | null, hoje: string): number | null {
  if (!ts) return null;
  const inicio = new Date(ts.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'));
  const fim = new Date(hoje);
  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime())) return null;
  return Math.floor((fim.getTime() - inicio.getTime()) / 86400000);
}

export function formatarDia(ts: string | null): string {
  if (!ts) return 'sem data';
  const data = new Date(ts.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'));
  if (Number.isNaN(data.getTime())) return 'sem data';
  return data.toLocaleDateString('pt-BR');
}

export interface ProblemaContado {
  problema: string;
  n: number;
}

/** Problemas mais frequentes nas linhas carregadas, do mais comum ao menos. */
export function contarProblemas(rows: SeoAuditRow[], maximo = 6): ProblemaContado[] {
  const contagem = new Map<string, number>();
  rows.forEach((row) => {
    lerProblemas(row.issues).forEach((problema) => {
      contagem.set(problema, (contagem.get(problema) ?? 0) + 1);
    });
  });

  return Array.from(contagem.entries())
    .map(([problema, n]) => ({ problema, n }))
    .sort((a, b) => b.n - a.n || a.problema.localeCompare(b.problema))
    .slice(0, maximo);
}

export interface SeoAuditSnapshotPanelProps {
  /** Injetado nos testes para a contagem de dias não depender do relógio. */
  hoje?: string;
}

export function SeoAuditSnapshotPanel({ hoje }: SeoAuditSnapshotPanelProps = {}) {
  const { rows, total, criticos, aMelhorar, bons, rodadaEm, isLoading, isError, error, refetch } =
    useSeoAuditSnapshot();
  const [busca, setBusca] = useState('');
  const [faixa, setFaixa] = useState<FaixaNota | null>(null);

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return rows.filter((row) => {
      if (faixa && faixaDaNota(row.seo_score) !== faixa) return false;
      if (!termo) return true;
      const { titulo, slug } = tituloDaLinha(row);
      return titulo.toLowerCase().includes(termo) || (slug ?? '').toLowerCase().includes(termo);
    });
  }, [rows, busca, faixa]);

  const problemas = useMemo(() => contarProblemas(rows), [rows]);
  const dias = diasDesde(rodadaEm, hoje ?? new Date().toISOString());
  const desatualizada = dias !== null && dias > 30;

  if (isLoading) {
    return (
      <Card data-testid="seo-auditoria-loading">
        <CardHeader>
          <CardTitle className="text-base">Nota de SEO do catálogo</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-40 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card data-testid="seo-auditoria-erro">
        <CardHeader>
          <CardTitle className="text-base">Nota de SEO do catálogo</CardTitle>
          <CardDescription>{error?.message ?? 'Erro ao carregar a auditoria.'}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button size="sm" variant="outline" onClick={refetch} data-testid="seo-auditoria-retry">
            <RefreshCw className="mr-2 h-3.5 w-3.5" />
            Tentar de novo
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (total === 0) {
    return (
      <Card data-testid="seo-auditoria-empty">
        <CardHeader>
          <CardTitle className="text-base">Nota de SEO do catálogo</CardTitle>
          <CardDescription>
            A auditoria de SEO nunca rodou — nenhum produto tem nota registrada.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card data-testid="seo-auditoria-panel">
      <CardHeader className="gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">Nota de SEO do catálogo</CardTitle>
          <span
            className={`text-xs ${desatualizada ? 'font-medium text-destructive' : 'text-muted-foreground'}`}
            data-testid="seo-auditoria-rodada"
          >
            última auditoria: {formatarDia(rodadaEm)}
            {dias !== null && ` (${dias} dias)`}
          </span>
        </div>
        <CardDescription>
          Nota de 0 a 100 calculada pela auditoria automática, com o que falta no cadastro de cada
          produto. Nota baixa = o produto aparece pior na busca do Google.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3">
        {desatualizada && (
          <p
            className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive"
            data-testid="seo-auditoria-alerta-parada"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              A auditoria agendada não roda há {dias} dias. Os números abaixo são do retrato de{' '}
              {formatarDia(rodadaEm)} — produtos criados ou editados depois disso não estão aqui.
            </span>
          </p>
        )}

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => setFaixa(null)}
            className={`rounded-lg border p-2 text-left transition ${faixa === null ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'}`}
            data-testid="seo-auditoria-total"
          >
            <p className="text-lg font-semibold">{total}</p>
            <p className="text-[11px] text-muted-foreground">produtos auditados</p>
          </button>
          <button
            type="button"
            onClick={() => setFaixa(faixa === 'critico' ? null : 'critico')}
            className={`rounded-lg border p-2 text-left transition ${faixa === 'critico' ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'}`}
            data-testid="seo-auditoria-criticos"
          >
            <p className="text-lg font-semibold text-destructive">{criticos}</p>
            <p className="text-[11px] text-muted-foreground">nota abaixo de 50</p>
          </button>
          <button
            type="button"
            onClick={() => setFaixa(faixa === 'melhorar' ? null : 'melhorar')}
            className={`rounded-lg border p-2 text-left transition ${faixa === 'melhorar' ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'}`}
            data-testid="seo-auditoria-melhorar"
          >
            <p className="text-lg font-semibold">{aMelhorar}</p>
            <p className="text-[11px] text-muted-foreground">entre 50 e 79</p>
          </button>
          <button
            type="button"
            onClick={() => setFaixa(faixa === 'bom' ? null : 'bom')}
            className={`rounded-lg border p-2 text-left transition ${faixa === 'bom' ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'}`}
            data-testid="seo-auditoria-bons"
          >
            <p className="text-lg font-semibold">{bons}</p>
            <p className="text-[11px] text-muted-foreground">80 ou mais</p>
          </button>
        </div>

        {problemas.length > 0 && (
          <div className="rounded-lg border p-2" data-testid="seo-auditoria-problemas">
            <p className="mb-1 text-[11px] text-muted-foreground">
              O que mais falta entre os {rows.length} produtos de pior nota:
            </p>
            <ul className="space-y-0.5">
              {problemas.map((item) => (
                <li
                  key={item.problema}
                  className="flex items-baseline justify-between gap-2 text-xs"
                >
                  <span>{item.problema}</span>
                  <span className="font-mono font-medium">{item.n}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="relative">
          <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          <Input
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
            placeholder="Buscar produto por título ou slug"
            className="h-8 pl-7 text-xs"
            data-testid="seo-auditoria-busca"
          />
        </div>

        {rows.length < total && (
          <p className="text-[11px] text-muted-foreground" data-testid="seo-auditoria-truncada">
            Mostrando os {rows.length} produtos de pior nota, de {total} auditados.
          </p>
        )}

        {filtradas.length === 0 ? (
          <p
            className="py-6 text-center text-xs text-muted-foreground"
            data-testid="seo-auditoria-sem-resultado"
          >
            Nenhum produto para esse filtro.
          </p>
        ) : (
          <div
            className="divide-y divide-border/60 rounded-lg border"
            data-testid="seo-auditoria-rows"
          >
            {filtradas.map((row) => {
              const { titulo, slug } = tituloDaLinha(row);
              const faixaLinha = faixaDaNota(row.seo_score);
              const problemasLinha = lerProblemas(row.issues);
              return (
                <div key={row.entity_id} className="space-y-1 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="outline" className={FAIXA_CLASSE[faixaLinha]}>
                      {row.seo_score ?? 'sem nota'}
                    </Badge>
                    <span className="font-medium">{titulo}</span>
                    {slug && <span className="font-mono text-muted-foreground">/{slug}</span>}
                  </div>
                  {problemasLinha.length > 0 && (
                    <p className="text-[11px] text-muted-foreground">
                      {problemasLinha.join(' · ')}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
