/**
 * Prazo por técnica de gravação (cada tabela de preço oficial). Alimenta o
 * prazo de produção do orçamento e do kit; o prazo cadastrado no produto
 * continua valendo por cima.
 */
import { useMemo, useState } from 'react';
import { Clock, Pencil } from 'lucide-react';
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
import { useEngravingLeadTimes } from '@/hooks/gravacao/useEngravingLeadTimes';
import { useTabelasPrecoOficiais } from '@/hooks/gravacao/useTabelasPrecoOficiais';
import {
  groupLeadTimeRanges,
  NO_LEAD_TIME,
  summarizeLeadTime,
  type LeadTimeBandRow,
} from '@/lib/lead-time/tableLeadTimes';
import { EngravingLeadTimeDialog } from './EngravingLeadTimeDialog';

export function EngravingLeadTimesPanel() {
  const tables = useTabelasPrecoOficiais();
  const { bands, save } = useEngravingLeadTimes();
  const [term, setTerm] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  const rangesByTable = useMemo(() => {
    const byTable = new Map<string, LeadTimeBandRow[]>();
    for (const row of bands.data ?? []) {
      byTable.set(row.tableId, [...(byTable.get(row.tableId) ?? []), row]);
    }
    return new Map([...byTable].map(([id, rows]) => [id, groupLeadTimeRanges(rows)]));
  }, [bands.data]);

  const needle = term.trim().toLowerCase();
  const visible = tables.rows.filter(
    (table) =>
      !needle ||
      [table.codigo, table.nome, table.grupo_tecnica]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(needle)),
  );
  const editing = tables.rows.find((table) => table.id === editingId);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Clock className="h-4 w-4 text-muted-foreground" />
          Prazo de gravação por técnica
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Usado no prazo de produção do orçamento e do kit. Prazo cadastrado no produto vale por
          cima deste.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {tables.error || bands.isError ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              Não foi possível carregar os prazos.
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                tables.refetch();
                void bands.refetch();
              }}
            >
              Tentar de novo
            </Button>
          </div>
        ) : tables.isLoading || bands.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : (
          <>
            <Input
              aria-label="Buscar técnica"
              placeholder="Buscar por código, nome ou grupo"
              className="max-w-xs"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
            {visible.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma técnica encontrada.</p>
            ) : (
              <Table aria-label="Prazo por técnica">
                <TableHeader>
                  <TableRow>
                    <TableHead>Código</TableHead>
                    <TableHead>Técnica</TableHead>
                    <TableHead>Grupo</TableHead>
                    <TableHead>Prazo</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((table) => {
                    const ranges = rangesByTable.get(table.id) ?? [];
                    const summary = summarizeLeadTime(ranges);
                    return (
                      <TableRow key={table.id}>
                        <TableCell className="font-mono text-xs">{table.codigo}</TableCell>
                        <TableCell className="text-sm">{table.nome}</TableCell>
                        <TableCell className="text-xs">{table.grupo_tecnica}</TableCell>
                        <TableCell
                          className={summary === NO_LEAD_TIME ? 'text-sm text-warning' : 'text-sm'}
                        >
                          {summary}
                        </TableCell>
                        <TableCell className="text-right">
                          {ranges.length > 0 ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Editar prazo de ${table.nome}`}
                              onClick={() => setEditingId(table.id)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              sem faixa de preço
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </>
        )}
      </CardContent>
      {editing && (
        <EngravingLeadTimeDialog
          tableName={editing.nome ?? editing.codigo ?? 'Técnica'}
          ranges={rangesByTable.get(editing.id) ?? []}
          saving={save.isPending}
          onSave={(changes) => save.mutate(changes, { onSuccess: () => setEditingId(null) })}
          onClose={() => setEditingId(null)}
        />
      )}
    </Card>
  );
}
