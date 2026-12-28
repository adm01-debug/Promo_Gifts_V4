/**
 * CategoryPrintAreasPanel — aba "Áreas de gravação" da configuração de categoria.
 *
 * Edita o modelo de gravação (`category_print_areas`): locais, medidas máximas e formato.
 * Sem exclusão: o local que não vale mais é desativado. Escrita só admin (RLS).
 */
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { dbInvoke } from '@/lib/db/postgrest';
import { sanitizeError } from '@/lib/security/sanitize-error';

const COLUMNS =
  'id,location_code,location_name,location_order,max_width,max_height,is_curved,shape,ativo,notes';
const DENIED = 'Só o administrador altera o modelo de gravação.';

interface AreaRow {
  id: string;
  location_code: string;
  location_name: string;
  location_order: number | null;
  max_width: number;
  max_height: number;
  is_curved: boolean | null;
  shape: string | null;
  ativo: boolean | null;
  notes: string | null;
}

interface AreaForm {
  id: string | null;
  code: string;
  name: string;
  order: string;
  width: string;
  height: string;
  isCurved: boolean;
  shape: string;
  notes: string;
}

const EMPTY: AreaForm = {
  id: null,
  code: '',
  name: '',
  order: '1',
  width: '',
  height: '',
  isCurved: false,
  shape: 'rectangle',
  notes: '',
};

const decimal = (value: string) => Number(value.replace(',', '.'));

function problem(form: AreaForm): string | null {
  if (!form.code.trim() || !form.name.trim()) return 'Informe o código e o nome do local.';
  if (!(decimal(form.width) > 0) || !(decimal(form.height) > 0)) {
    return 'Largura e altura máximas precisam ser maiores que zero.';
  }
  return null;
}

export function CategoryPrintAreasPanel({ categoryId }: { categoryId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ['category-print-areas', categoryId];
  const [form, setForm] = useState<AreaForm | null>(null);
  const [error, setError] = useState<string | null>(null);

  const areas = useQuery({
    queryKey,
    queryFn: async () => {
      const { records } = await dbInvoke<AreaRow>({
        table: 'category_print_areas',
        operation: 'select',
        select: COLUMNS,
        filters: { category_id: categoryId },
        orderBy: { column: 'location_order', ascending: true },
      });
      return records;
    },
  });

  const onDone = (message: string) => {
    toast.success(message);
    queryClient.invalidateQueries({ queryKey });
  };
  const onError = (err: unknown) =>
    toast.error('Erro ao salvar', { description: sanitizeError(err) });

  const save = useMutation({
    mutationFn: async (input: AreaForm) => {
      const payload = {
        location_code: input.code.trim(),
        location_name: input.name.trim(),
        location_order: Number(input.order) || 0,
        max_width: decimal(input.width),
        max_height: decimal(input.height),
        is_curved: input.isCurved,
        shape: input.shape.trim() || null,
        notes: input.notes.trim() || null,
      };
      const { records } = input.id
        ? await dbInvoke({
            table: 'category_print_areas',
            operation: 'update',
            id: input.id,
            data: payload,
          })
        : await dbInvoke({
            table: 'category_print_areas',
            operation: 'insert',
            data: { ...payload, category_id: categoryId },
          });
      if (records.length === 0) throw new Error(DENIED);
    },
    onSuccess: () => {
      setForm(null);
      onDone('Local salvo');
    },
    onError,
  });

  const toggle = useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { records } = await dbInvoke({
        table: 'category_print_areas',
        operation: 'update',
        id,
        data: { ativo },
      });
      if (records.length === 0) throw new Error(DENIED);
    },
    onSuccess: () => onDone('Local atualizado'),
    onError,
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    const found = problem(form);
    setError(found);
    if (!found) save.mutate(form);
  }

  if (areas.isLoading) return <Skeleton className="h-32 w-full" />;
  if (areas.isError) {
    return (
      <div role="alert" className="flex items-center gap-3 text-sm">
        <span className="text-destructive">Não foi possível carregar as áreas de gravação.</span>
        <Button size="sm" variant="outline" onClick={() => areas.refetch()}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  const field = (
    key: 'code' | 'height' | 'name' | 'notes' | 'order' | 'shape' | 'width',
    label: string,
  ) => (
    <label className="space-y-1 text-xs font-semibold">
      {label}
      <Input
        className="h-9 font-normal"
        value={form?.[key] ?? ''}
        onChange={(e) => form && setForm({ ...form, [key]: e.target.value })}
      />
    </label>
  );

  return (
    <div className="space-y-3">
      {areas.data?.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Esta categoria ainda não tem modelo de gravação.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {(areas.data ?? []).map((area) => (
            <li key={area.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">
                {area.location_name}{' '}
                <span className="text-xs text-muted-foreground">
                  {area.location_code} · {area.max_width} × {area.max_height}
                  {area.is_curved ? ' · curvo' : ''}
                </span>
              </span>
              {area.ativo === false && <Badge variant="outline">Inativo</Badge>}
              <Switch
                aria-label={`Ativo: ${area.location_name}`}
                checked={area.ativo !== false}
                disabled={toggle.isPending}
                onCheckedChange={(ativo) => toggle.mutate({ id: area.id, ativo })}
              />
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setForm({
                    id: area.id,
                    code: area.location_code,
                    name: area.location_name,
                    order: String(area.location_order ?? 0),
                    width: String(area.max_width),
                    height: String(area.max_height),
                    isCurved: area.is_curved === true,
                    shape: area.shape ?? '',
                    notes: area.notes ?? '',
                  })
                }
              >
                Editar
              </Button>
            </li>
          ))}
        </ul>
      )}

      {form ? (
        <form onSubmit={submit} className="space-y-3 rounded-lg border p-3" noValidate>
          <div className="grid gap-3 sm:grid-cols-3">
            {field('code', 'Código do local')}
            {field('name', 'Nome do local')}
            {field('order', 'Ordem')}
            {field('width', 'Largura máxima')}
            {field('height', 'Altura máxima')}
            {field('shape', 'Formato')}
          </div>
          {field('notes', 'Observações')}
          <label className="flex items-center gap-2 text-sm">
            <Switch
              checked={form.isCurved}
              onCheckedChange={(isCurved) => setForm({ ...form, isCurved })}
            />
            Superfície curva
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setForm(null)}>
              Voltar
            </Button>
            <Button type="submit" size="sm" disabled={save.isPending}>
              {save.isPending ? 'Salvando…' : 'Salvar'}
            </Button>
          </div>
        </form>
      ) : (
        <Button size="sm" onClick={() => setForm(EMPTY)}>
          Novo local
        </Button>
      )}
    </div>
  );
}
