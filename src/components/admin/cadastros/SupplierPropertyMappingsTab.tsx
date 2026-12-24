/**
 * SupplierPropertyMappingsTab — "Mapeamento de propriedades" (aba dentro de Fornecedores em /admin/cadastros).
 * Cadastra e desativa o de-para "texto bruto do fornecedor -> propriedade normalizada" que alimenta
 * fn_extract_properties_by_supplier. Escrita só admin (RLS); pedido de nova regra: ILIKE com %.
 */
import { useMemo, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Plus, RefreshCw } from 'lucide-react';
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
  useAddSupplierPropertyMapping,
  useDeactivateSupplierPropertyMapping,
  usePropertyDefinitionOptions,
  useSupplierPropertyMappings,
} from '@/hooks/admin/useSupplierPropertyMappings';
import { useSuppliers } from '@/hooks/products/useSuppliers';
import {
  findExistingPattern,
  propertyMappingFormSchema,
  summarizeMappings,
  toMappingSupplierCode,
} from '@/lib/suppliers/property-mappings';
import { toErrorMessage } from '@/lib/to-error-message';

const SELECT_CLASS = 'h-10 w-full rounded-md border bg-background px-3 text-sm';

export function SupplierPropertyMappingsTab() {
  const { suppliers, isLoading: loadingSuppliers } = useSuppliers();
  const supplierOptions = useMemo(
    () =>
      suppliers
        .filter((supplier) => supplier.code)
        .map((supplier) => ({
          code: toMappingSupplierCode(supplier.code),
          name: supplier.name,
        })),
    [suppliers],
  );

  const [supplierCode, setSupplierCode] = useState('');
  const [rawPattern, setRawPattern] = useState('');
  const [propertyCode, setPropertyCode] = useState('');
  const [priority, setPriority] = useState('80');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<string[]>([]);

  const mappings = useSupplierPropertyMappings(supplierCode);
  const properties = usePropertyDefinitionOptions();
  const add = useAddSupplierPropertyMapping();
  const deactivate = useDeactivateSupplierPropertyMapping(supplierCode);

  const rows = mappings.data ?? [];
  const summary = summarizeMappings(rows);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = propertyMappingFormSchema.safeParse({
      supplier_code: supplierCode,
      raw_pattern: rawPattern,
      property_code: propertyCode,
      priority: priority.trim() === '' ? Number.NaN : Number(priority),
      notes,
    });
    if (!parsed.success) {
      setErrors(parsed.error.issues.map((issue) => issue.message));
      return;
    }
    setErrors([]);
    const existed = findExistingPattern(rows, parsed.data.raw_pattern) !== undefined;
    add.mutate(parsed.data, {
      onSuccess: () => {
        toast.success(existed ? 'Mapeamento atualizado' : 'Mapeamento criado', {
          description: existed
            ? 'Esse texto já existia: propriedade, prioridade e nota foram sobrescritas.'
            : undefined,
        });
        setRawPattern('');
        setNotes('');
      },
      onError: (error) => {
        toast.error('Não foi possível salvar o mapeamento', {
          description: toErrorMessage(error),
        });
      },
    });
  };

  return (
    <div className="space-y-4" data-testid="supplier-property-mappings-tab">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Novo mapeamento</CardTitle>
          <p className="text-sm text-muted-foreground">
            Liga um texto que o fornecedor escreve (aceita % como curinga, como em ILIKE) a uma
            propriedade do catálogo. Cadastrar o mesmo texto de novo sobrescreve propriedade,
            prioridade e nota.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-2" noValidate>
            <div className="space-y-1">
              <label htmlFor="spm-supplier" className="text-sm font-medium">
                Fornecedor
              </label>
              <select
                id="spm-supplier"
                className={SELECT_CLASS}
                value={supplierCode}
                disabled={loadingSuppliers}
                onChange={(event) => setSupplierCode(event.target.value)}
              >
                <option value="">Escolha o fornecedor</option>
                {supplierOptions.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="spm-property" className="text-sm font-medium">
                Propriedade
              </label>
              <select
                id="spm-property"
                className={SELECT_CLASS}
                value={propertyCode}
                disabled={properties.isLoading}
                onChange={(event) => setPropertyCode(event.target.value)}
              >
                <option value="">Escolha a propriedade</option>
                {(properties.data ?? []).map((property) => (
                  <option key={property.code} value={property.code}>
                    {property.name_pt} ({property.code})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="spm-pattern" className="text-sm font-medium">
                Texto do fornecedor
              </label>
              <Input
                id="spm-pattern"
                value={rawPattern}
                placeholder="ex.: %bluetooth%"
                onChange={(event) => setRawPattern(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="spm-priority" className="text-sm font-medium">
                Prioridade (0 a 100)
              </label>
              <Input
                id="spm-priority"
                inputMode="numeric"
                value={priority}
                onChange={(event) => setPriority(event.target.value)}
              />
            </div>
            <div className="space-y-1 md:col-span-2">
              <label htmlFor="spm-notes" className="text-sm font-medium">
                Nota (opcional)
              </label>
              <Input
                id="spm-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </div>
            {errors.length > 0 && (
              <ul role="alert" className="space-y-1 text-sm text-destructive md:col-span-2">
                {errors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            )}
            <div className="md:col-span-2">
              <Button type="submit" disabled={add.isPending}>
                <Plus className="mr-2 h-4 w-4" />
                {add.isPending ? 'Salvando…' : 'Salvar mapeamento'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Mapeamentos ativos</CardTitle>
            {supplierCode !== '' && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => mappings.refetch()}
                disabled={mappings.isFetching}
              >
                <RefreshCw className="mr-2 h-4 w-4" />
                Atualizar
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {supplierCode === '' && (
            <p className="text-sm text-muted-foreground">
              Escolha um fornecedor para ver os mapeamentos.
            </p>
          )}

          {supplierCode !== '' && mappings.isLoading && (
            <div className="space-y-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-2/3" />
            </div>
          )}

          {supplierCode !== '' && mappings.isError && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Falha ao carregar os mapeamentos: {toErrorMessage(mappings.error)}
              </span>
              <Button variant="outline" size="sm" onClick={() => mappings.refetch()}>
                Tentar de novo
              </Button>
            </div>
          )}

          {supplierCode !== '' && mappings.data && (
            <>
              <div className="grid grid-cols-3 gap-3 text-sm">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Mapeamentos</p>
                  <p className="text-xl font-semibold tabular-nums">{summary.total}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Propriedades únicas</p>
                  <p className="text-xl font-semibold tabular-nums">{summary.uniqueProperties}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Térmicas</p>
                  <p className="text-xl font-semibold tabular-nums">{summary.thermal}</p>
                </div>
              </div>

              {rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Sem mapeamentos para este fornecedor.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Texto do fornecedor</TableHead>
                      <TableHead>Propriedade</TableHead>
                      <TableHead className="text-right">Prioridade</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="font-mono text-xs">{row.raw_pattern}</TableCell>
                        <TableCell>
                          {row.property_name ?? row.property_code}{' '}
                          <span className="text-xs text-muted-foreground">
                            ({row.property_code})
                          </span>
                          {row.is_thermal && (
                            <Badge className="ml-2" variant="outline">
                              térmica
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{row.priority}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={deactivate.isPending}
                            onClick={() =>
                              deactivate.mutate(row.id, {
                                onSuccess: () => toast.success('Mapeamento desativado'),
                                onError: (error) =>
                                  toast.error('Não foi possível desativar', {
                                    description: toErrorMessage(error),
                                  }),
                              })
                            }
                          >
                            Desativar
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
