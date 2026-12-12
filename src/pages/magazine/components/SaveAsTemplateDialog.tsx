/**
 * SaveAsTemplateDialog — "Salvar como meu template" no editor de revistas.
 * Grava template base + cores/categoria + opções de conteúdo em `magazine_templates`
 * (identidade do cliente e produtos não entram). Self-contained: não depende de provider.
 */
import { useState } from 'react';
import { BookmarkPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  magazineUserTemplatesService,
  USER_TEMPLATE_NAME_MAX,
} from '@/services/magazineUserTemplatesService';
import type { Magazine } from '@/types/magazine';
import { cn } from '@/lib/utils';
import { sanitizeError } from '@/lib/security/sanitize-error';
import { PG_BTN_OUTLINE } from '../pg';

interface Props {
  magazine: Magazine;
  disabled?: boolean;
}

export function SaveAsTemplateDialog({ magazine, disabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [shared, setShared] = useState(false);
  const [saving, setSaving] = useState(false);
  const canShare = Boolean(magazine.organizationId);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await magazineUserTemplatesService.createFromMagazine({
        ownerId: magazine.ownerId,
        magazine,
        name,
        sharedInOrg: shared && canShare,
      });
      toast.success('Template salvo em "Meus templates".');
      setOpen(false);
      setName('');
      setShared(false);
    } catch (error) {
      toast.error('Não foi possível salvar o template.', { description: sanitizeError(error) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          data-testid="magazine-save-as-template-trigger"
          className={cn(PG_BTN_OUTLINE, 'h-9 min-h-0 gap-1.5 rounded-md px-3 text-[12px]')}
        >
          <BookmarkPlus className="h-3.5 w-3.5" aria-hidden />
          Salvar como meu template
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Salvar como meu template</DialogTitle>
          <DialogDescription>
            Guarda o template base, cores e opções de conteúdo desta revista para reutilizar em
            revistas novas. Produtos e dados do cliente não são copiados.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="user-template-name">Nome do template</Label>
            <Input
              id="user-template-name"
              value={name}
              maxLength={USER_TEMPLATE_NAME_MAX}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Catálogo corporativo azul"
              autoFocus
            />
          </div>
          {canShare && (
            <div className="flex items-center gap-2">
              <Checkbox
                id="user-template-shared"
                checked={shared}
                onCheckedChange={(v) => setShared(v === true)}
              />
              <Label htmlFor="user-template-shared" className="text-[13px] font-normal">
                Compartilhar com a organização
              </Label>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={saving || name.trim().length === 0}>
            {saving ? 'Salvando…' : 'Salvar template'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
