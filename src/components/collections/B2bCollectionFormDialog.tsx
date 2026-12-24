/** Diálogo de criação/edição de coleção Promo (b2b_collections) — uso owner/admin. */
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { B2bCollection, B2bCollectionInput } from '@/hooks/collections/useB2bCollections';

interface B2bCollectionFormDialogProps {
  open: boolean;
  collection: B2bCollection | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (input: B2bCollectionInput) => Promise<void>;
}

export function B2bCollectionFormDialog({
  open,
  collection,
  busy,
  onClose,
  onSubmit,
}: B2bCollectionFormDialogProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(collection?.name ?? '');
    setDescription(collection?.description ?? '');
    setIsPublic(collection?.is_public ?? true);
    setIsFeatured(collection?.is_featured ?? false);
  }, [open, collection]);

  const submit = async () => {
    if (!name.trim()) return;
    try {
      await onSubmit({
        name,
        description,
        is_public: isPublic,
        is_featured: isFeatured,
      });
    } catch {
      // toast de erro já emitido pelo hook; mantém o diálogo aberto
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{collection ? 'Editar coleção Promo' : 'Nova coleção Promo'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div>
            <Label htmlFor="b2b-col-name" className="text-xs font-semibold">
              Nome <span className="text-destructive">*</span>
            </Label>
            <Input
              id="b2b-col-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 h-9"
              maxLength={80}
            />
            {collection && (
              <p className="mt-1 text-[11px] text-muted-foreground">
                O endereço da coleção (/colecoes/promo/{collection.slug}) não muda ao renomear.
              </p>
            )}
          </div>
          <div>
            <Label htmlFor="b2b-col-desc" className="text-xs font-semibold">
              Descrição
            </Label>
            <Textarea
              id="b2b-col-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5"
              rows={3}
              maxLength={300}
            />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="b2b-col-public" className="text-xs font-semibold">
              Visível para os vendedores
            </Label>
            <Switch id="b2b-col-public" checked={isPublic} onCheckedChange={setIsPublic} />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="b2b-col-featured" className="text-xs font-semibold">
              Destaque
            </Label>
            <Switch id="b2b-col-featured" checked={isFeatured} onCheckedChange={setIsFeatured} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!name.trim() || busy}
              onClick={submit}
              className="gap-1.5"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Salvar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
