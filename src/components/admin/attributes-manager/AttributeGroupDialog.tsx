/** Criação/edição de grupo de atributos. O slug nasce do nome e não muda na edição. */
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
import type { AttributeGroup } from '@/hooks/catalog/useAttributeGroups';
import {
  GROUP_ICON_OPTIONS,
  validateGroup,
  type FormErrors,
  type GroupFormValues,
} from './attributeUtils';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group: AttributeGroup | null;
  takenSlugs: readonly string[];
  saving: boolean;
  onSave: (values: GroupFormValues) => void;
}

function initial(group: AttributeGroup | null): GroupFormValues {
  return {
    name: group?.name ?? '',
    description: group?.description ?? '',
    icon: group?.icon ?? GROUP_ICON_OPTIONS[0].value,
    is_active: group?.is_active ?? true,
  };
}

export function AttributeGroupDialog({
  open,
  onOpenChange,
  group,
  takenSlugs,
  saving,
  onSave,
}: Props) {
  const [values, setValues] = useState<GroupFormValues>(() => initial(group));
  const [errors, setErrors] = useState<FormErrors<GroupFormValues>>({});

  useEffect(() => {
    if (open) {
      setValues(initial(group));
      setErrors({});
    }
  }, [open, group]);

  const submit = () => {
    const found = validateGroup(values, { isNew: !group, takenSlugs });
    setErrors(found);
    if (Object.keys(found).length === 0) onSave(values);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" data-testid="attribute-group-dialog">
        <DialogHeader>
          <DialogTitle>{group ? 'Editar grupo' : 'Novo grupo de atributos'}</DialogTitle>
          <DialogDescription>
            Grupos organizam os atributos técnicos exibidos no produto.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="attr-group-name">Nome</Label>
            <Input
              id="attr-group-name"
              value={values.name}
              onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
            />
            {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="attr-group-description">Descrição</Label>
            <Textarea
              id="attr-group-description"
              rows={2}
              value={values.description}
              onChange={(e) => setValues((v) => ({ ...v, description: e.target.value }))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="attr-group-icon">Ícone</Label>
            <Select
              value={values.icon}
              onValueChange={(icon) => setValues((v) => ({ ...v, icon }))}
            >
              <SelectTrigger id="attr-group-icon">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GROUP_ICON_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between rounded-md border px-3 py-2">
            <Label htmlFor="attr-group-active">Ativo</Label>
            <Switch
              id="attr-group-active"
              checked={values.is_active}
              onCheckedChange={(checked) => setValues((v) => ({ ...v, is_active: checked }))}
            />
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
