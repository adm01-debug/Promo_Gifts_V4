/**
 * Completude do cadastro dos componentes de kit por fornecedor
 * (view `v_kit_enrichment_dashboard`).
 */
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { supabase } from '@/integrations/supabase/client';

const numero = (valor: number | null) => (valor ?? 0).toLocaleString('pt-BR');
const percentual = (valor: number | null) => `${numero(valor)}%`;

export function KitEnrichmentPanel() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-kit-enrichment-dashboard'],
    queryFn: async () => {
      const { data: rows, error } = await supabase
        .from('v_kit_enrichment_dashboard')
        .select(
          'supplier_name, supplier_code, total_components, complete, partial, missing, pct_complete, pct_useful',
        )
        .order('pct_complete', { ascending: false });
      if (error) throw error;
      return rows ?? [];
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Cadastro dos componentes de kit</CardTitle>
        <CardDescription>
          Quanto de cada fornecedor já tem as informações dos componentes: completas, parciais ou
          faltando.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : isError ? (
          <div role="alert" className="flex items-center justify-between gap-2 text-sm">
            <span>Não foi possível carregar o cadastro dos componentes.</span>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : !data?.length ? (
          <p className="text-sm text-muted-foreground">Nenhum componente de kit cadastrado.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fornecedor</TableHead>
                <TableHead className="text-right">Componentes</TableHead>
                <TableHead className="text-right">Completos</TableHead>
                <TableHead className="text-right">Parciais</TableHead>
                <TableHead className="text-right">Faltando</TableHead>
                <TableHead className="text-right">% completo</TableHead>
                <TableHead className="text-right">% aproveitável</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((row) => (
                <TableRow key={row.supplier_code ?? row.supplier_name}>
                  <TableCell className="font-medium">
                    {row.supplier_name ?? row.supplier_code}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {numero(row.total_components)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{numero(row.complete)}</TableCell>
                  <TableCell className="text-right tabular-nums">{numero(row.partial)}</TableCell>
                  <TableCell className="text-right tabular-nums">{numero(row.missing)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {percentual(row.pct_complete)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {percentual(row.pct_useful)}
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
