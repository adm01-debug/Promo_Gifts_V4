import { useMemo, useState } from 'react';
import { Save, X, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { kitCategoryLabel, useKitComponentTypes } from '@/hooks/admin/useKitComponentTypes';
import { toast } from 'sonner';
import type { ComponentFormData } from './types';

const NO_TYPE = '__none__';

/** Campo numerico opcional (mm/g) do formulario: vazio vira null. */
function numberOrNull(raw: string): number | null {
  return raw ? parseFloat(raw) : null;
}

interface Props {
  initial: ComponentFormData;
  onSave: (data: ComponentFormData) => void;
  onCancel: () => void;
  isSaving: boolean;
}

export function ComponentForm({ initial, onSave, onCancel, isSaving }: Props) {
  const [form, setForm] = useState<ComponentFormData>(initial);
  const types = useKitComponentTypes();
  const typesData = types.data;

  const typeGroups = useMemo(() => {
    const groups = new Map<string, NonNullable<typeof typesData>>();
    for (const t of typesData ?? []) {
      const label = kitCategoryLabel(t.category);
      groups.set(label, [...(groups.get(label) ?? []), t]);
    }
    return Array.from(groups.entries());
  }, [typesData]);
  const knownTypes = typesData ?? [];
  const typeIsUnknown =
    form.component_type_code !== '' &&
    types.isSuccess &&
    !knownTypes.some((t) => t.code === form.component_type_code);

  const set = <K extends keyof ComponentFormData>(field: K, value: ComponentFormData[K]) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  // Ao escolher o tipo, medidas e peso tipicos entram so onde o campo esta vazio.
  const handleTypeChange = (value: string) => {
    if (value === NO_TYPE) {
      set('component_type_code', '');
      return;
    }
    const type = knownTypes.find((t) => t.code === value);
    setForm((prev) => ({
      ...prev,
      component_type_code: value,
      length_mm: prev.length_mm ?? type?.typicalLengthMm ?? null,
      width_mm: prev.width_mm ?? type?.typicalWidthMm ?? null,
      height_mm: prev.height_mm ?? type?.typicalHeightMm ?? null,
      weight_g: prev.weight_g ?? type?.typicalWeightG ?? null,
    }));
  };

  const handleSave = () => {
    if (!form.component_name.trim()) {
      toast.error('Nome do componente é obrigatório');
      return;
    }
    onSave(form);
  };

  return (
    <div className="space-y-3 rounded-lg border border-primary/30 bg-accent/30 p-3">
      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Nome *</Label>
          <Input
            value={form.component_name}
            onChange={(e) => set('component_name', e.target.value)}
            placeholder="Ex: Tábua de corte"
            className="h-8 text-sm"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Tipo</Label>
          {types.isLoading ? (
            <Skeleton className="h-8 w-full" data-testid="kit-type-loading" />
          ) : types.isError ? (
            <>
              <Input
                value={form.component_type_code}
                onChange={(e) => set('component_type_code', e.target.value)}
                placeholder="Ex: TABUA"
                className="h-8 font-mono text-sm uppercase"
                data-testid="kit-type-fallback"
              />
              <p className="text-[10px] text-destructive">
                Lista de tipos indisponível; digite o código.{' '}
                <button
                  type="button"
                  className="underline"
                  onClick={() => types.refetch()}
                  data-testid="kit-type-retry"
                >
                  Tentar de novo
                </button>
              </p>
            </>
          ) : (
            <>
              <Select value={form.component_type_code || NO_TYPE} onValueChange={handleTypeChange}>
                <SelectTrigger className="h-8 text-sm" data-testid="kit-type-select">
                  <SelectValue placeholder="Escolha o tipo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_TYPE}>Sem tipo</SelectItem>
                  {typeIsUnknown && (
                    <SelectItem value={form.component_type_code}>
                      {form.component_type_code} (fora do dicionário)
                    </SelectItem>
                  )}
                  {typeGroups.map(([label, list]) => (
                    <SelectGroup key={label}>
                      <SelectLabel>{label}</SelectLabel>
                      {list.map((t) => (
                        <SelectItem key={t.code} value={t.code}>
                          {t.name} ({t.code})
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
              {typeIsUnknown ? (
                <p className="text-[10px] text-destructive" data-testid="kit-type-unknown">
                  Tipo fora do dicionário: o banco recusa ao salvar. Escolha um da lista.
                </p>
              ) : (
                form.component_type_code && (
                  <p className="text-[10px] text-muted-foreground">
                    Material e personalização virão do tipo.
                  </p>
                )
              )}
            </>
          )}
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Código</Label>
          <Input
            value={form.component_code}
            onChange={(e) => set('component_code', e.target.value)}
            placeholder="Ex: COMP-001"
            className="h-8 font-mono text-sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3">
        <div className="space-y-1">
          <Label className="text-xs">SKU</Label>
          <Input
            value={form.component_sku}
            onChange={(e) => set('component_sku', e.target.value)}
            placeholder="SKU componente"
            className="h-8 font-mono text-sm"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">SKU Fornecedor</Label>
          <Input
            value={form.supplier_component_code}
            onChange={(e) => set('supplier_component_code', e.target.value)}
            placeholder="Código fornecedor"
            className="h-8 font-mono text-sm"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Quantidade</Label>
          <Input
            type="number"
            value={form.quantity}
            onChange={(e) => set('quantity', parseInt(e.target.value, 10) || 1)}
            min="1"
            className="h-8 text-sm"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Ordem</Label>
          <Input
            type="number"
            value={form.display_order}
            onChange={(e) => set('display_order', parseInt(e.target.value, 10) || 0)}
            min="0"
            className="h-8 text-sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Material</Label>
          <Input
            value={form.material}
            onChange={(e) => set('material', e.target.value)}
            placeholder="Ex: Bambu"
            className="h-8 text-sm"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Cor</Label>
          <Input
            value={form.color}
            onChange={(e) => set('color', e.target.value)}
            placeholder="Ex: Natural"
            className="h-8 text-sm"
          />
        </div>
      </div>

      <div className="space-y-2" data-testid="kit-measures-block">
        <p className="text-xs font-medium text-muted-foreground">Medidas e embalagem</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {(
            [
              ['height_mm', 'Altura (mm)'],
              ['width_mm', 'Largura (mm)'],
              ['length_mm', 'Comp. (mm)'],
              ['diameter_mm', 'Diâmetro (mm)'],
              ['weight_g', 'Peso (g)'],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="space-y-1">
              <Label className="text-xs" htmlFor={`kit-measure-${key}`}>{label}</Label>
              <Input
                id={`kit-measure-${key}`}
                type="number"
                value={form[key] ?? ''}
                onChange={(e) => set(key, numberOrNull(e.target.value))}
                className="h-8 text-sm"
              />
            </div>
          ))}
        </div>
        {form.is_packaging && (
          <div className="space-y-2" data-testid="kit-packaging-block">
            <div className="grid grid-cols-3 gap-3">
              {(
                [
                  ['pkg_ext_length_mm', 'Ext. comp. (mm)'],
                  ['pkg_ext_width_mm', 'Ext. larg. (mm)'],
                  ['pkg_ext_height_mm', 'Ext. alt. (mm)'],
                  ['pkg_int_length_mm', 'Int. comp. (mm)'],
                  ['pkg_int_width_mm', 'Int. larg. (mm)'],
                  ['pkg_int_height_mm', 'Int. alt. (mm)'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="space-y-1">
                  <Label className="text-xs" htmlFor={`kit-pkg-${key}`}>{label}</Label>
                  <Input
                    id={`kit-pkg-${key}`}
                    type="number"
                    value={form[key] ?? ''}
                    onChange={(e) => set(key, numberOrNull(e.target.value))}
                    className="h-8 text-sm"
                  />
                </div>
              ))}
            </div>
            <div className="space-y-1">
              <Label className="text-xs" htmlFor="kit-pkg-material">Material da embalagem</Label>
              <Input
                id="kit-pkg-material"
                value={form.pkg_material}
                onChange={(e) => set('pkg_material', e.target.value)}
                placeholder="Ex: Papelão kraft"
                className="h-8 text-sm"
              />
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ['is_optional', 'Opcional'],
            ['is_packaging', 'Embalagem'],
            ['is_replaceable', 'Substituível'],
            ['allows_personalization', 'Personalizável'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex cursor-pointer items-center gap-2 text-xs">
            <Switch checked={form[key]} onCheckedChange={(v) => set(key, v)} className="scale-75" />
            {label}
          </label>
        ))}
      </div>

      <div className="space-y-1">
        <Label className="text-xs">URL Imagem</Label>
        <Input
          value={form.primary_image_url}
          onChange={(e) => set('primary_image_url', e.target.value)}
          placeholder="https://..."
          className="h-8 text-sm"
        />
      </div>

      <div className="grid grid-cols-1 gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Descrição</Label>
          <Input
            value={form.component_description}
            onChange={(e) => set('component_description', e.target.value)}
            placeholder="Descrição / dimensões descritivas"
            className="h-8 text-sm"
          />
        </div>
        {form.allows_personalization && (
          <div className="space-y-1">
            <Label className="text-xs">Notas de Personalização</Label>
            <Textarea
              value={form.personalization_notes}
              onChange={(e) => set('personalization_notes', e.target.value)}
              placeholder="Instruções de personalização..."
              rows={2}
              className="text-sm"
            />
          </div>
        )}
        <div className="space-y-1">
          <Label className="text-xs">Observações</Label>
          <Input
            value={form.notes}
            onChange={(e) => set('notes', e.target.value)}
            placeholder="Observações internas"
            className="h-8 text-sm"
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={isSaving}>
          <X className="mr-1 h-3.5 w-3.5" /> Cancelar
        </Button>
        <Button type="button" size="sm" disabled={isSaving} onClick={handleSave}>
          {isSaving ? (
            <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
          ) : (
            <Save className="mr-1 h-3.5 w-3.5" />
          )}
          Salvar
        </Button>
      </div>
    </div>
  );
}
