/** Formulário do kit em destaque (criação e edição). */
import { Loader2, Wrench } from 'lucide-react';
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
  getKitTemplateIcon,
  KIT_TEMPLATE_ICON_NAMES,
} from '@/components/kit-library/kit-template-icons';
import type { buildTemplateContent } from '@/lib/kit-builder/template-showcase';
import { cn } from '@/lib/utils';
import { KitTemplateCoverPicker } from './KitTemplateCoverPicker';
import {
  BLANK_SOURCE,
  KitTemplateSourcePicker,
  type KitTemplateSourceOption,
} from './KitTemplateSourcePicker';

const PRESET_COLORS = [
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#EF4444',
  '#F59E0B',
  '#10B981',
  '#22C55E',
  '#6366F1',
];
export interface KitTemplateForm {
  id?: string;
  name: string;
  description: string;
  category: string;
  color: string;
  icon: string;
  tag: string;
  total_price: number;
  is_active: boolean;
  cover_image_url: string;
  /** Só na criação: de onde o conteúdo foi copiado. */
  source: string;
  content?: NonNullable<ReturnType<typeof buildTemplateContent>> & {
    volume_usage_percent: number;
  };
}

export const emptyKitTemplateForm: KitTemplateForm = {
  name: '',
  description: '',
  category: 'Geral',
  color: '#3B82F6',
  icon: 'Package',
  tag: '',
  total_price: 0,
  // Destaque do zero só vai para a vitrine depois de montado e ativado.
  is_active: false,
  cover_image_url: '',
  source: BLANK_SOURCE,
};

interface KitTemplateEditorDialogProps {
  editing: KitTemplateForm;
  setEditing: (next: KitTemplateForm | null) => void;
  categories: string[];
  coverOptions: string[];
  kitSources: KitTemplateSourceOption[];
  templateSources: KitTemplateSourceOption[];
  sourceError: boolean;
  onSourceChange: (source: string) => void;
  isSaving: boolean;
  onSave: (openBuilder: boolean) => void;
}

export function KitTemplateEditorDialog({
  editing,
  setEditing,
  categories,
  coverOptions,
  kitSources,
  templateSources,
  sourceError,
  onSourceChange,
  isSaving,
  onSave,
}: KitTemplateEditorDialogProps) {
  return (
    <Dialog open onOpenChange={(o) => !o && setEditing(null)}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing.id ? 'Editar destaque' : 'Novo destaque'}</DialogTitle>
          <DialogDescription>
            Caixa e itens são montados no Kit Maker; aqui ficam nome, capa, categoria e se o kit
            está ativo.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {!editing.id && (
            <KitTemplateSourcePicker
              value={editing.source}
              kits={kitSources}
              templates={templateSources}
              loadError={sourceError}
              onChange={onSourceChange}
            />
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="tpl-name">Nome</Label>
              <Input
                id="tpl-name"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpl-cat">Categoria</Label>
              <Input
                id="tpl-cat"
                list="tpl-cat-options"
                value={editing.category}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
              />
              <datalist id="tpl-cat-options">
                {categories.map((category) => (
                  <option key={category} value={category} />
                ))}
              </datalist>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpl-tag">Etiqueta</Label>
              <Input
                id="tpl-tag"
                value={editing.tag}
                onChange={(e) => setEditing({ ...editing, tag: e.target.value })}
              />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="tpl-desc">Descrição</Label>
              <Textarea
                id="tpl-desc"
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                rows={3}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpl-price">Preço total estimado</Label>
              <Input
                id="tpl-price"
                type="number"
                step="0.01"
                value={editing.total_price}
                onChange={(e) => setEditing({ ...editing, total_price: Number(e.target.value) })}
              />
            </div>
            <div className="flex flex-col space-y-1.5">
              <Label htmlFor="tpl-active">Ativo</Label>
              <div className="flex h-10 items-center">
                <Switch
                  id="tpl-active"
                  checked={editing.is_active}
                  onCheckedChange={(v) => setEditing({ ...editing, is_active: v })}
                />
              </div>
            </div>
          </div>

          <KitTemplateCoverPicker
            value={editing.cover_image_url}
            options={coverOptions}
            onChange={(url) => setEditing({ ...editing, cover_image_url: url })}
          />

          <div className="space-y-1.5">
            <Label id="tpl-color-label" className="text-xs">
              Cor
            </Label>
            <div role="group" aria-labelledby="tpl-color-label" className="flex flex-wrap gap-2">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={c}
                  onClick={() => setEditing({ ...editing, color: c })}
                  className={cn(
                    'h-7 w-7 rounded-full border-2',
                    editing.color === c
                      ? 'border-foreground ring-2 ring-primary/30'
                      : 'border-border',
                  )}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label id="tpl-icon-label" className="text-xs">
              Ícone
            </Label>
            <div role="group" aria-labelledby="tpl-icon-label" className="grid grid-cols-6 gap-2">
              {KIT_TEMPLATE_ICON_NAMES.map((name) => {
                const Cmp = getKitTemplateIcon(name);
                const active = editing.icon === name;
                return (
                  <button
                    key={name}
                    type="button"
                    aria-label={name}
                    onClick={() => setEditing({ ...editing, icon: name })}
                    className={cn(
                      'flex h-9 items-center justify-center rounded-md border',
                      active
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border hover:bg-muted',
                    )}
                  >
                    <Cmp className="h-4 w-4" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setEditing(null)}>
            Cancelar
          </Button>
          <Button
            variant="outline"
            onClick={() => onSave(true)}
            disabled={isSaving || !editing.name}
          >
            <Wrench className="mr-2 h-4 w-4" /> Salvar e montar itens
          </Button>
          <Button onClick={() => onSave(false)} disabled={isSaving || !editing.name}>
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
