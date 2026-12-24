/**
 * EngravingAuditLogPanel — histórico de alterações nas tabelas oficiais de
 * preço de gravação (`public.audit_log_gravacao`).
 *
 * A tabela registra INSERT/UPDATE/DELETE desde abril/2026 e não aparecia em
 * nenhuma tela: era possível mudar o preço de uma técnica de gravação sem que
 * ninguém no admin conseguisse ver quando, em qual tabela ou o que mudou.
 *
 * `campos_alterados` está vazio em todos os registros (o trigger nunca
 * preencheu), então o "o que mudou" é calculado aqui, comparando os snapshots
 * `valor_antes` e `valor_depois` — carregados só quando a linha é aberta.
 */
import { useMemo, useState } from 'react';

import { AlertTriangle, ChevronDown, ChevronRight, History, RefreshCw } from 'lucide-react';

import {
  useEngravingAuditEntry,
  useEngravingAuditLog,
  type EngravingAuditRow,
} from '@/hooks/gravacao/useEngravingAuditLog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

export interface CampoAlterado {
  campo: string;
  antes: string;
  depois: string;
}

const MAX_TEXTO = 160;

function comoTexto(valor: unknown): string {
  if (valor === null || valor === undefined) return '—';
  if (typeof valor === 'string')
    return valor.length > MAX_TEXTO ? `${valor.slice(0, MAX_TEXTO)}…` : valor;
  if (typeof valor === 'number' || typeof valor === 'boolean') return String(valor);
  const serializado = JSON.stringify(valor);
  return serializado.length > MAX_TEXTO ? `${serializado.slice(0, MAX_TEXTO)}…` : serializado;
}

/**
 * Campos cujo valor difere entre os dois snapshots. Um snapshot ausente
 * (INSERT não tem `antes`, DELETE não tem `depois`) conta como objeto vazio,
 * então todo campo do outro lado aparece como mudança.
 */
export function diffSnapshots(
  antes: Record<string, unknown> | null,
  depois: Record<string, unknown> | null,
): CampoAlterado[] {
  const a = antes ?? {};
  const d = depois ?? {};
  const campos = Array.from(new Set([...Object.keys(a), ...Object.keys(d)])).sort();

  return campos
    .filter((campo) => JSON.stringify(a[campo] ?? null) !== JSON.stringify(d[campo] ?? null))
    .map((campo) => ({ campo, antes: comoTexto(a[campo]), depois: comoTexto(d[campo]) }));
}

export function formatarData(ts: string | null): string {
  if (!ts) return 'sem data';
  // O Postgres devolve `2026-12-06 18:01:46.256123+00`: espaço no lugar do T e
  // fuso com duas casas. Os dois quebram o `new Date()` do navegador.
  const iso = ts.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00');
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return 'sem data';
  return data.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function rotuloTabela(tabela: string): string {
  if (tabela === 'tabela_preco_gravacao_oficial') return 'Tabela';
  if (tabela === 'tabela_preco_gravacao_oficial_faixa') return 'Faixa de quantidade';
  return tabela;
}

const OPERACAO_CLASSE: Record<string, string> = {
  INSERT: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  UPDATE: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  DELETE: 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300',
};

function DetalheLinha({ id }: { id: number }) {
  const { snapshots, isLoading, isError, error } = useEngravingAuditEntry(id);

  if (isLoading) {
    return (
      <div className="px-4 py-3" data-testid="gravacao-auditoria-detalhe-loading">
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <p
        className="px-4 py-3 text-xs text-destructive"
        data-testid="gravacao-auditoria-detalhe-erro"
      >
        Não foi possível carregar o antes/depois: {error?.message ?? 'erro desconhecido'}
      </p>
    );
  }

  const campos = diffSnapshots(snapshots?.valor_antes ?? null, snapshots?.valor_depois ?? null);

  if (campos.length === 0) {
    return (
      <p
        className="px-4 py-3 text-xs text-muted-foreground"
        data-testid="gravacao-auditoria-detalhe-vazio"
      >
        Os dois snapshots são iguais — nada mudou de fato neste registro.
      </p>
    );
  }

  return (
    <div className="space-y-1 px-4 py-3" data-testid="gravacao-auditoria-detalhe">
      {campos.map((campo) => (
        <div
          key={campo.campo}
          className="grid grid-cols-1 gap-1 border-b border-border/40 py-1 text-xs last:border-0 sm:grid-cols-[180px_1fr_1fr]"
        >
          <span className="font-mono font-medium">{campo.campo}</span>
          <span className="break-words text-muted-foreground line-through">{campo.antes}</span>
          <span className="break-words font-medium">{campo.depois}</span>
        </div>
      ))}
    </div>
  );
}

export function EngravingAuditLogPanel() {
  const {
    rows,
    total,
    inserts,
    updates,
    deletes,
    semCamposAlterados,
    isLoading,
    isError,
    error,
    refetch,
  } = useEngravingAuditLog();
  const [busca, setBusca] = useState('');
  const [operacao, setOperacao] = useState<string | null>(null);
  const [aberta, setAberta] = useState<number | null>(null);

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return rows.filter((row) => {
      if (operacao && row.operacao !== operacao) return false;
      if (!termo) return true;
      return (
        (row.codigo_tabela ?? '').toLowerCase().includes(termo) ||
        rotuloTabela(row.tabela_origem).toLowerCase().includes(termo)
      );
    });
  }, [rows, busca, operacao]);

  const ultima = rows[0]?.ts ?? null;

  if (isLoading) {
    return (
      <Card data-testid="gravacao-auditoria-loading">
        <CardHeader>
          <CardTitle className="text-base">Histórico de preços de gravação</CardTitle>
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
      <Card data-testid="gravacao-auditoria-erro">
        <CardHeader>
          <CardTitle className="text-base">Histórico de preços de gravação</CardTitle>
          <CardDescription>{error?.message ?? 'Erro ao carregar o histórico.'}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            size="sm"
            variant="outline"
            onClick={refetch}
            data-testid="gravacao-auditoria-retry"
          >
            <RefreshCw className="mr-2 h-3.5 w-3.5" />
            Tentar de novo
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (total === 0) {
    return (
      <Card data-testid="gravacao-auditoria-empty">
        <CardHeader>
          <CardTitle className="text-base">Histórico de preços de gravação</CardTitle>
          <CardDescription>
            Nenhuma alteração registrada nas tabelas oficiais de preço de gravação.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card data-testid="gravacao-auditoria-panel">
      <CardHeader className="gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4" />
            Histórico de preços de gravação
          </CardTitle>
          <span className="text-xs text-muted-foreground" data-testid="gravacao-auditoria-ultima">
            última alteração: {formatarData(ultima)}
          </span>
        </div>
        <CardDescription>
          Toda mudança registrada nas tabelas oficiais de preço de gravação e nas faixas de
          quantidade. Clique numa linha para ver campo por campo o que mudou.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => setOperacao(null)}
            className={`rounded-lg border p-2 text-left transition ${operacao === null ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'}`}
            data-testid="gravacao-auditoria-total"
          >
            <p className="text-lg font-semibold">{total}</p>
            <p className="text-[11px] text-muted-foreground">alterações</p>
          </button>
          <button
            type="button"
            onClick={() => setOperacao(operacao === 'UPDATE' ? null : 'UPDATE')}
            className={`rounded-lg border p-2 text-left transition ${operacao === 'UPDATE' ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'}`}
            data-testid="gravacao-auditoria-updates"
          >
            <p className="text-lg font-semibold">{updates}</p>
            <p className="text-[11px] text-muted-foreground">preços editados</p>
          </button>
          <button
            type="button"
            onClick={() => setOperacao(operacao === 'INSERT' ? null : 'INSERT')}
            className={`rounded-lg border p-2 text-left transition ${operacao === 'INSERT' ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'}`}
            data-testid="gravacao-auditoria-inserts"
          >
            <p className="text-lg font-semibold">{inserts}</p>
            <p className="text-[11px] text-muted-foreground">criados</p>
          </button>
          <button
            type="button"
            onClick={() => setOperacao(operacao === 'DELETE' ? null : 'DELETE')}
            className={`rounded-lg border p-2 text-left transition ${operacao === 'DELETE' ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'}`}
            data-testid="gravacao-auditoria-deletes"
          >
            <p className="text-lg font-semibold">{deletes}</p>
            <p className="text-[11px] text-muted-foreground">apagados</p>
          </button>
        </div>

        {semCamposAlterados === total && (
          <p
            className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-800 dark:text-amber-200"
            data-testid="gravacao-auditoria-alerta-campos"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              O registro de auditoria nunca gravou a lista de campos alterados nos {total} eventos.
              O antes/depois abaixo é calculado comparando os dois retratos da linha.
            </span>
          </p>
        )}

        <Input
          value={busca}
          onChange={(event) => setBusca(event.target.value)}
          placeholder="Buscar por código da tabela (ex.: SERI-UMB-01)"
          className="h-8 text-xs"
          data-testid="gravacao-auditoria-busca"
        />

        {rows.length < total && (
          <p
            className="text-[11px] text-muted-foreground"
            data-testid="gravacao-auditoria-truncada"
          >
            Mostrando as {rows.length} alterações mais recentes de {total}.
          </p>
        )}

        {filtradas.length === 0 ? (
          <p
            className="py-6 text-center text-xs text-muted-foreground"
            data-testid="gravacao-auditoria-sem-resultado"
          >
            Nenhuma alteração para esse filtro.
          </p>
        ) : (
          <div
            className="divide-y divide-border/60 rounded-lg border"
            data-testid="gravacao-auditoria-rows"
          >
            {filtradas.map((row: EngravingAuditRow) => {
              const abertaAgora = aberta === row.id;
              return (
                <div key={row.id}>
                  <button
                    type="button"
                    onClick={() => setAberta(abertaAgora ? null : row.id)}
                    className="flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left text-xs hover:bg-muted/50"
                  >
                    {abertaAgora ? (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <Badge
                      variant="outline"
                      className={OPERACAO_CLASSE[row.operacao] ?? 'border-border'}
                    >
                      {row.operacao}
                    </Badge>
                    <span className="font-mono font-medium">
                      {row.codigo_tabela ?? 'sem código'}
                    </span>
                    <span className="text-muted-foreground">{rotuloTabela(row.tabela_origem)}</span>
                    <span className="ml-auto text-muted-foreground">{formatarData(row.ts)}</span>
                  </button>
                  {abertaAgora && <DetalheLinha id={row.id} />}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
