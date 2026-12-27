/** Criação/edição de definição de atributo. A chave (slug) nasce do nome e é imutável na edição. */
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { AttributeDefinition } from '@/hooks/catalog/useAttributeDefinitions';
import type { AttributeGroup } from '@/hooks/catalog/useAttributeGroups';
import {
  ATTRIBUTE_DATA_TYPES,
  ATTRIBUTE_DATA_TYPE_LABELS,
  isAttributeDataType,
  isListType,
  parsePossibleValues,
  slugifyAttribute,
  validateDefinition,
  type DefinitionFormValues,
  type FormErrors,
} from './attributeUtils';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  definition: AttributeDefinition | null;
  groups: readonly AttributeGroup[];
  defaultGroupId?: string;
  takenSlugs: readonly string[];
  saving: boolean;
  onSave: (values: DefinitionFormValues) => void;
}

type FlagKey =
  'is_active' | 'is_comparable' | 'is_filterable' | 'is_required' | 'is_searchable' | 'is_visible';

const FLAGS: Array<{ key: FlagKey; label: string }> = [
  { key: 'is_filterable', label: 'Filtrável no catálogo' },
  { key: 'is_comparable', label: 'Entra na comparação' },
  { key: 'is_visible', label: 'Visível na ficha' },
  { key: 'is_searchable', label: 'Entra na busca' },
  { key: 'is_required', label: 'Obrigatório' },
  { key: 'is_active', label: 'Ativo' },
];

function initial(def: AttributeDefinition | null, defaultGroupId?: string): DefinitionFormValues {
  const type = isAttributeDataType(def?.data_type) ? def.data_type : 'text';
  return {
    name: def?.name ?? '',
    display_name: def?.display_name ?? '',
    description: def?.description ?? '',
    group_id: def?.group_id ?? defaultGroupId ?? '',
    data_type: type,
    unit: def?.unit ?? '',
    possible_values_text: parsePossibleValues(def?.possible_values).join('\n'),
    is_filterable: def?.is_filterable ?? true,
    is_comparable: def?.is_comparable ?? true,
    is_visible: def?.is_visible ?? true,
    is_searchable: def?.is_searchable ?? false,
    is_required: def?.is_required ?? false,
    is_active: def?.is_active ?? true,
    display_order: def?.display_order ?? 0,
  };
}

export function AttributeDefinitionDialog({
  open,
  onOpenChange,
  definition,
  groups,
  defaultGroupId,
  takenSlugs,
  saving,
  onSave,
}: Props) {
  const [values, setValues] = useState<DefinitionFormValues>(() =>
    initial(definition, defaultGroupId),
  );
  const [errors, setErrors] = useState<FormErrors<DefinitionFormValues>>({});

  useEffect(() => {
    if (open) {
      setValues(initial(definition, defaultGroupId));
      setErrors({});
    }
  }, [open, definition, defaultGroupId]);

  const set = <K extends keyof DefinitionFormValues>(key: K, value: DefinitionFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const submit = () => {
    const found = validateDefinition(values, { isNew: !definition, takenSlugs });
    setErrors(found);
    if (Object.keys(found).length === 0) onSave(values);
  };

  const keyPreview = definition ? definition.slug : slugifyAttribute(values.name);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] max-w-xl overflow-y-auto"
        data-testid="attribute-definition-dialog"
      >
        <DialogHeader>
          <DialogTitle>{definition ? 'Editar atributo' : 'Novo atributo'}</DialogTitle>
          <DialogDescription>
            A chave do atributo é usada nos produtos e não muda depois de criada.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="attr-def-name">Nome interno</Label>
              <Input
                id="attr-def-name"
                value={values.name}
                disabled={!!definition}
                onChange={(e) => set('name', e.target.value)}
              />
              {keyPreview && (
                <p className="font-mono text-xs text-muted-foreground">Chave: {keyPreview}</p>
              )}
              {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="attr-def-display">Rótulo exibido</Label>
              <Input
                id="attr-def-display"
                value={values.display_name}
                onChange={(e) => set('display_name', e.target.value)}
              />
              {errors.display_name && (
                <p className="text-xs text-destructive">{errors.display_name}</p>
              )}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="attr-def-group">Grupo</Label>
              <Select value={values.group_id} onValueChange={(v) => set('group_id', v)}>
                <SelectTrigger id="attr-def-group">
                  <SelectValue placeholder="Escolha um grupo" />
                </SelectTrigger>
                <SelectContent>
                  {groups.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.name}
                      {g.is_active === false ? ' (inativo)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.group_id && <p className="text-xs text-destructive">{errors.group_id}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="attr-def-data-type">Tipo de valor</Label>
              <Select
                value={values.data_type}
                onValueChange={(v) => {
                  if (isAttributeDataType(v)) set('data_type', v);
                }}
              >
                <SelectTrigger id="attr-def-data-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ATTRIBUTE_DATA_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {ATTRIBUTE_DATA_TYPE_LABELS[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="attr-def-unit">Unidade</Label>
              <Input
                id="attr-def-unit"
                placeholder="ml, mm, h..."
                value={values.unit}
                onChange={(e) => set('unit', e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="attr-def-order">Ordem</Label>
              <Input
                id="attr-def-order"
                type="number"
                value={values.display_order}
                onChange={(e) => set('display_order', Number(e.target.value) || 0)}
              />
            </div>
          </div>
          {isListType(values.data_type) && (
            <div className="space-y-1.5">
              <Label htmlFor="attr-def-values">Opções (uma por linha)</Label>
              <Textarea
                id="attr-def-values"
                rows={4}
                value={values.possible_values_text}
                onChange={(e) => set('possible_values_text', e.target.value)}
              />
              {errors.possible_values_text && (
                <p className="text-xs text-destructive">{errors.possible_values_text}</p>
              )}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="attr-def-description">Descrição</Label>
            <Textarea
              id="attr-def-description"
              rows={2}
              value={values.description}
              onChange={(e) => set('description', e.target.value)}
            />
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {FLAGS.filter((f) => !(definition && f.key === 'is_active')).map((f) => (
              <div
                key={f.key}
                className="flex items-center justify-between rounded-md border px-3 py-2"
              >
                <Label htmlFor={`attr-def-${f.key}`}>{f.label}</Label>
                <Switch
                  id={`attr-def-${f.key}`}
                  checked={values[f.key]}
                  onCheckedChange={(checked) => set(f.key, checked)}
                />
              </div>
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? 'Salvando...' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
