/**
 * ShareCollectionPublicDialog — publica/despublica uma colecao por link.
 *
 * Antes deste dialogo os campos `share_token`, `share_expires_at` e
 * `is_public` existiam no banco, na RLS e no hook, mas nenhuma tela os
 * gravava: a colecao nunca virava link, e a rota publica nunca era alcancada.
 *
 * O token e gerado no cliente (crypto.randomUUID) porque a coluna e UNIQUE e
 * sem default no banco. Colisao e desprezivel e, se acontecer, o UPDATE
 * falha e a tela mostra o erro em vez de criar um link quebrado.
 */
import { useMemo, useState } from 'react';
import { Check, Copy, Globe, GlobeLock, Link2, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { sanitizeError } from '@/lib/security/sanitize-error';
import { toast } from 'sonner';
import { sanitizeError } from '@/lib/security/sanitize-error';

const EXPIRY_OPTIONS = [
  { label: '7 dias', days: 7 },
  { label: '30 dias', days: 30 },
  { label: '90 dias', days: 90 },
  { label: 'Sem prazo', days: 0 },
] as const;

export interface ShareCollectionState {
  isPublic: boolean;
  shareToken: string | null;
  shareExpiresAt: string | null;
}

interface ShareCollectionPublicDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collectionName: string;
  state: ShareCollectionState;
  onSave: (next: ShareCollectionState) => Promise<void>;
}

function buildPublicUrl(token: string): string {
  return `${window.location.origin}/colecao-publica/${token}`;
}

export function ShareCollectionPublicDialog({
  open,
  onOpenChange,
  collectionName,
  state,
  onSave,
}: ShareCollectionPublicDialogProps) {
  const [days, setDays] = useState<number>(30);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const publicUrl = useMemo(
    () => (state.isPublic && state.shareToken ? buildPublicUrl(state.shareToken) : null),
    [state.isPublic, state.shareToken],
  );

  const handlePublish = async () => {
    const token = state.shareToken ?? crypto.randomUUID();
    const expiresAt =
      days === 0 ? null : new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    setSaving(true);
    try {
      await onSave({ isPublic: true, shareToken: token, shareExpiresAt: expiresAt });
      toast.success('Coleção publicada', {
        description: 'O link já pode ser enviado ao cliente.',
      });
    } catch (error) {
      toast.error('Não foi possível publicar a coleção', {
        description: sanitizeError(error),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleUnpublish = async () => {
    setSaving(true);
    try {
      // Só desliga a flag; o token continua no banco para o caso de reativar.
      await onSave({ ...state, isPublic: false });
      toast.success('Coleção despublicada', {
        description: 'O link anterior deixa de abrir.',
      });
      onOpenChange(false);
    } catch (error) {
      toast.error('Não foi possível despublicar', {
        description: sanitizeError(error),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      toast.success('Link copiado');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Não foi possível copiar', {
        description: 'Selecione o link e copie manualmente.',
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {state.isPublic ? (
              <Globe className="h-4 w-4 text-primary" />
            ) : (
              <GlobeLock className="h-4 w-4 text-muted-foreground" />
            )}
            Compartilhar coleção
          </DialogTitle>
          <DialogDescription>
            {state.isPublic
              ? 'Qualquer pessoa com o link abaixo vê os produtos desta coleção, sem precisar de login.'
              : `Gere um link público para “${collectionName}”. Quem tiver o link vê a lista de produtos, sem login.`}
          </DialogDescription>
        </DialogHeader>

        {state.isPublic && publicUrl ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Input readOnly value={publicUrl} className="font-mono text-xs" />
              <Button
                type="button"
                size="icon"
                variant="outline"
                onClick={handleCopy}
                aria-label="Copiar link público"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {state.shareExpiresAt
                ? `Link válido até ${new Date(state.shareExpiresAt).toLocaleDateString('pt-BR')}.`
                : 'Link sem prazo de validade.'}
            </p>
            <div className="space-y-1.5">
              <Label className="text-xs" id="collection-renovar-prazo">Renovar prazo</Label>
              <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby="collection-renovar-prazo">
                {EXPIRY_OPTIONS.map((opt) => (
                  <Button
                    key={opt.label}
                    type="button"
                    size="sm"
                    variant={days === opt.days ? 'default' : 'outline'}
                    onClick={() => setDays(opt.days)}
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <Label className="text-xs" id="collection-prazo-validade">Prazo de validade</Label>
            <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby="collection-prazo-validade">
              {EXPIRY_OPTIONS.map((opt) => (
                <Button
                  key={opt.label}
                  type="button"
                  size="sm"
                  variant={days === opt.days ? 'default' : 'outline'}
                  onClick={() => setDays(opt.days)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          {state.isPublic ? (
            <>
              <Button
                type="button"
                variant="destructive"
                onClick={handleUnpublish}
                disabled={saving}
              >
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Despublicar
              </Button>
              <Button type="button" onClick={handlePublish} disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Atualizar prazo
              </Button>
            </>
          ) : (
            <Button type="button" onClick={handlePublish} disabled={saving}>
              {saving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Link2 className="mr-2 h-4 w-4" />
              )}
              Gerar link público
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
