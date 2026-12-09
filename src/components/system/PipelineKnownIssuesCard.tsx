/**
 * PipelineKnownIssuesCard — "Problemas conhecidos do pipeline" em /admin/status (DevRoute):
 * registro manual de bugs (pipeline_known_issues) lido por RPC dev-only. Filtro por status e
 * severidade; clicar numa linha mostra causa raiz e instruções de correção.
 */
import { useState } from 'react';
import { AlertTriangle, Bug, ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { usePipelineKnownIssues } from '@/hooks/admin/usePipelineKnownIssues';
import { ALL, countOpenBySeverity, filterKnownIssues } from '@/lib/system/pipeline-observability';
import { cn } from '@/lib/utils';

const SEVERITY_LABEL: Record<string, string> = { high: 'Alta', medium: 'Média', low: 'Baixa' };
const SEVERITY_CLASS: Record<string, string> = {
  high: 'border-destructive/30 bg-destructive/15 text-destructive',
  medium: 'border-yellow-500/40 bg-yellow-500/10 text-yellow-600',
  low: 'border-muted bg-muted/40 text-muted-foreground',
};
const STATUS_LABEL: Record<string, string> = { open: 'Aberto', fixed: 'Corrigido' };

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR');
}

export function PipelineKnownIssuesCard() {
  const { data, isLoading, isError, error, refetch, isRefetching } = usePipelineKnownIssues();
  const [status, setStatus] = useState<string>('open');
  const [severity, setSeverity] = useState<string>(ALL);
  const [expanded, setExpanded] = useState<string | null>(null);

  const visible = data ? filterKnownIssues(data, status, severity) : [];
  const openBySeverity = data ? countOpenBySeverity(data) : {};

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Bug className="h-5 w-5" />
            Problemas conhecidos do pipeline
            {(openBySeverity.high ?? 0) > 0 && (
              <Badge className={SEVERITY_CLASS.high}>{openBySeverity.high} alta(s) aberta(s)</Badge>
            )}
          </CardTitle>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
            <RefreshCw className={cn('mr-2 h-4 w-4', isRefetching && 'animate-spin')} />
            Atualizar
          </Button>
        </div>
        <div className="flex flex-wrap gap-2 pt-2">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-[150px]" aria-label="Filtrar por status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos os status</SelectItem>
              <SelectItem value="open">Abertos</SelectItem>
              <SelectItem value="fixed">Corrigidos</SelectItem>
            </SelectContent>
          </Select>
          <Select value={severity} onValueChange={setSeverity}>
            <SelectTrigger className="w-[160px]" aria-label="Filtrar por severidade">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas as severidades</SelectItem>
              <SelectItem value="high">Alta</SelectItem>
              <SelectItem value="medium">Média</SelectItem>
              <SelectItem value="low">Baixa</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="space-y-1">
        {isLoading && (
          <div className="space-y-2" data-testid="known-issues-loading">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-2/3" />
          </div>
        )}

        {isError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Falha ao ler os problemas conhecidos:{' '}
              {error instanceof Error ? error.message : 'erro desconhecido'}
            </span>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Tentar de novo
            </Button>
          </div>
        )}

        {data && visible.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {data.length === 0
              ? 'Nenhum problema registrado.'
              : 'Nenhum problema com esses filtros.'}
          </p>
        )}

        {visible.map((issue) => {
          const isOpen = expanded === issue.id;
          const Chevron = isOpen ? ChevronDown : ChevronRight;
          return (
            <div key={issue.id} className="border-b border-muted/40 py-2 last:border-0">
              <button
                type="button"
                className="flex w-full items-start justify-between gap-3 text-left"
                aria-expanded={isOpen}
                onClick={() => setExpanded(isOpen ? null : issue.id)}
              >
                <span className="flex min-w-0 items-start gap-2">
                  <Chevron className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">
                      {issue.bug_id} · {issue.title}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {issue.layer}
                      {issue.table_affected &&
                        ` · ${issue.table_affected}${issue.column_affected ? `.${issue.column_affected}` : ''}`}
                      {issue.supplier_name && ` · ${issue.supplier_name}`} · detectado em{' '}
                      {fmtDate(issue.detected_at)}
                    </span>
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <Badge className={SEVERITY_CLASS[issue.severity] ?? SEVERITY_CLASS.low}>
                    {SEVERITY_LABEL[issue.severity] ?? issue.severity}
                  </Badge>
                  <Badge variant="outline">{STATUS_LABEL[issue.status] ?? issue.status}</Badge>
                </span>
              </button>
              {isOpen && (
                <div className="mt-2 space-y-2 pl-6 text-sm">
                  <p>{issue.description}</p>
                  {issue.root_cause && (
                    <p>
                      <span className="font-medium">Causa raiz: </span>
                      {issue.root_cause}
                    </p>
                  )}
                  {issue.fix_instructions && (
                    <p>
                      <span className="font-medium">Como corrigir: </span>
                      {issue.fix_instructions}
                    </p>
                  )}
                  {issue.fixed_at && (
                    <p className="text-xs text-muted-foreground">
                      Corrigido em {fmtDate(issue.fixed_at)}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
