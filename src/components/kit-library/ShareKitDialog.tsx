/**
 * ShareKitDialog — gera e copia o link público do kit (`/kit/:token`).
 *
 * `kit_share_tokens` existia em produção com schema, UNIQUE no token, policy
 * "Sellers can manage own kit share tokens" e três gatilhos, mas nenhuma tela
 * gerava token nenhum: a tabela tinha 0 linhas. Este diálogo é o produtor que
 * faltava, par da página `PublicKitPage`.
 *
 * Decisões:
 *  - reaproveita um token ativo e não vencido em vez de criar outro a cada
 *    abertura — `trg_dispatch_webhook_kit_share` dispara webhook a cada INSERT,
 *    e um link por clique encheria a fila de eventos;
 *  - não envia `seller_id`: `trg_owner__kit_share_tokens__seller_id` força
 *    `auth.uid()` antes do INSERT (impede impersonação);
 *  - não envia `token` nem `expires_at`: os defaults da tabela mandam
 *    (`gen_random_bytes(32)` em hex, 30 dias).
 */
import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Link2, Loader2 } from 'lucide-react';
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
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

interface Props {
  kitId: string | null;
  kitName?: string | null;
  /** Nome do cliente gravado junto com o token, quando o kit tem um. */
  clientName?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function buildPublicKitUrl(token: string): string {
  const base = typeof window === 'undefined' ? '' : window.location.origin;
  return `${base}/kit/${token}`;
}

export function ShareKitDialog({ kitId, kitName, clientName, open, onOpenChange }: Props) {
  const [token, setToken] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  const gerar = useCallback(async () => {
    if (!kitId) return;
    setLoading(true);
    setErro(null);

    // 1. Token ativo que ainda vale: reaproveita.
    const agora = new Date().toISOString();
    const { data: existente, error: erroLeitura } = await supabase
      .from('kit_share_tokens')
      .select('token, expires_at')
      .eq('kit_id', kitId)
      .eq('status', 'active')
      .or(`expires_at.is.null,expires_at.gt.${agora}`)
      .order('created_at', { ascending: false })
      .limit(1);

    if (erroLeitura) {
      setErro('Não foi possível verificar os links deste kit. Tente novamente.');
      setLoading(false);
      return;
    }

    const reaproveitado = existente?.[0];
    if (reaproveitado?.token) {
      setToken(reaproveitado.token);
      setExpiresAt(reaproveitado.expires_at ?? null);
      setLoading(false);
      return;
    }

    // 2. Nenhum válido: cria. `token` e `expires_at` vêm dos defaults da tabela.
    // `seller_id` é NOT NULL; `trg_owner__kit_share_tokens__seller_id` valida no
    // INSERT que o valor é exatamente `auth.uid()` — enviar outro é rejeitado.
    const { data: usuario } = await supabase.auth.getUser();
    if (!usuario?.user?.id) {
      setErro('Sessão expirada. Entre novamente para gerar o link.');
      setLoading(false);
      return;
    }
    const { data: criado, error: erroInsert } = await supabase
      .from('kit_share_tokens')
      .insert({ kit_id: kitId, seller_id: usuario.user.id, client_name: clientName ?? null })
      .select('token, expires_at')
      .single();

    if (erroInsert || !criado?.token) {
      setErro(
        erroInsert?.message?.includes('row-level security')
          ? 'Só o vendedor dono do kit pode gerar este link.'
          : 'Não foi possível gerar o link. Tente novamente.',
      );
      setLoading(false);
      return;
    }

    setToken(criado.token);
    setExpiresAt(criado.expires_at ?? null);
    setLoading(false);
  }, [kitId, clientName]);

  useEffect(() => {
    if (!open || !kitId) return;
    setToken(null);
    setExpiresAt(null);
    setCopiado(false);
    void gerar();
  }, [open, kitId, gerar]);

  const url = token ? buildPublicKitUrl(token) : '';

  const copiar = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      toast.success('Link copiado');
      window.setTimeout(() => setCopiado(false), 2000);
    } catch {
      toast.error('Não foi possível copiar. Selecione o link e copie manualmente.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="h-4 w-4" aria-hidden="true" />
            Compartilhar kit
          </DialogTitle>
          <DialogDescription>
            {kitName
              ? `O cliente abre "${kitName}" sem login, só com este link.`
              : 'O cliente abre o kit sem login, só com este link.'}
          </DialogDescription>
        </DialogHeader>

        {loading && (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Gerando link…
          </div>
        )}

        {!loading && erro && <p className="py-4 text-sm text-destructive">{erro}</p>}

        {!loading && !erro && token && (
          <div className="space-y-2">
            <Input readOnly value={url} aria-label="Link público do kit" />
            {expiresAt && (
              <p className="text-xs text-muted-foreground">
                Válido até {new Date(expiresAt).toLocaleDateString('pt-BR')}.
              </p>
            )}
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
          <Button variant="outline" disabled={!url} asChild={Boolean(url)}>
            {url ? (
              <a href={url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-1 h-4 w-4" aria-hidden="true" />
                Abrir
              </a>
            ) : (
              <span>
                <ExternalLink className="mr-1 h-4 w-4" aria-hidden="true" />
                Abrir
              </span>
            )}
          </Button>
          <Button onClick={copiar} disabled={!url}>
            {copiado ? (
              <Check className="mr-1 h-4 w-4" aria-hidden="true" />
            ) : (
              <Copy className="mr-1 h-4 w-4" aria-hidden="true" />
            )}
            Copiar link
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
