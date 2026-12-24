/**
 * SupplierPropertyMappingsCard — "Regras de mapeamento por fornecedor" (somente leitura).
 *
 * POR QUE EXISTE: o ETL transforma o texto bruto das propriedades de cada fornecedor em propriedades
 * do catálogo por regras (supplier_property_mappings, lidas pela RPC fn_get_supplier_mappings), mas
 * nenhuma tela mostrava essas regras. Aqui o gestor entende por que um produto ficou sem propriedade.
 * Edição das regras fica de fora (depende de decisão do dono e de policy de escrita).
 */
import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, Thermometer } from 'lucide-react';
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
import {
  useMappingSuppliers,
  useSupplierPropertyMappings,
  type SupplierPropertyMapping,
} from '@/hooks/products/useSupplierPropertyMappings';

export function SupplierMappingsTable({ rows }: { rows: SupplierPropertyMapping[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" data-testid="supplier-mappings-table">
        <thead>
          <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
            <th className="py-2 pr-2 font-medium">Texto do fornecedor contém</th>
            <th className="py-2 pr-2 font-medium">Propriedade</th>
            <th className="py-2 pr-2 font-medium">Categoria</th>
            <th className="py-2 text-right font-medium">Prioridade</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((m) => (
            <tr key={m.id} className="border-b border-muted/40 last:border-0">
              <td className="py-2 pr-2 font-mono text-xs">{m.raw_pattern}</td>
              <td className="py-2 pr-2">
                <span className="flex items-center gap-2">
                  {m.property_name ?? m.property_code}
                  {m.is_thermal && (
                    <Badge variant="outline" className="gap-1">
                      <Thermometer className="h-3 w-3" />
                      térmica
                    </Badge>
                  )}
                </span>
              </td>
              <td className="py-2 pr-2 text-muted-foreground">{m.category ?? '—'}</td>
              <td className="py-2 text-right tabular-nums">{m.priority}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SupplierPropertyMappingsCard() {
  const [open, setOpen] = useState(false);
  const [supplierCode, setSupplierCode] = useState<string | null>(null);
  const suppliers = useMappingSuppliers();
  const mappings = useSupplierPropertyMappings(open ? supplierCode : null);
  const Chevron = open ? ChevronDown : ChevronRight;

  return (
    <Card data-testid="supplier-mappings-card">
      <CardHeader>
        <button
          type="button"
          className="flex w-full items-center gap-2 text-left"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <Chevron className="h-4 w-4" />
          <CardTitle className="text-base">Regras de mapeamento por fornecedor</CardTitle>
        </button>
        <p className="text-sm text-muted-foreground">
          Como o texto bruto de cada fornecedor vira propriedade do produto (somente leitura).
        </p>
      </CardHeader>
      {open && (
        <CardContent className="space-y-3">
          {suppliers.isLoading && <Skeleton className="h-9 w-56" />}
          {suppliers.isError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 text-sm text-destructive"
            >
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" />
                Falha ao listar fornecedores: {suppliers.error.message}
              </span>
              <Button variant="outline" size="sm" onClick={() => suppliers.refetch()}>
                Tentar de novo
              </Button>
            </div>
          )}

          {suppliers.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">Nenhum fornecedor com regras ativas.</p>
          )}

          {suppliers.data && suppliers.data.length > 0 && (
            <Select value={supplierCode ?? undefined} onValueChange={setSupplierCode}>
              <SelectTrigger className="w-[260px]" aria-label="Fornecedor">
                <SelectValue placeholder="Escolha o fornecedor" />
              </SelectTrigger>
              <SelectContent>
                {suppliers.data.map((s) => (
                  <SelectItem key={s.code} value={s.code}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {supplierCode && mappings.isLoading && (
            <div className="space-y-2" data-testid="supplier-mappings-loading">
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-2/3" />
            </div>
          )}

          {supplierCode && mappings.isError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 text-sm text-destructive"
            >
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" />
                Falha ao ler a lista de regras: {mappings.error.message}
              </span>
              <Button variant="outline" size="sm" onClick={() => mappings.refetch()}>
                Tentar de novo
              </Button>
            </div>
          )}

          {mappings.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">Sem regras para este fornecedor.</p>
          )}

          {mappings.data && mappings.data.length > 0 && (
            <SupplierMappingsTable rows={mappings.data} />
          )}
        </CardContent>
      )}
    </Card>
  );
}
