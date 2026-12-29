/**
 * "Quem abriu" — por contato: quantas vezes abriu, primeira/última vez, até que página
 * leu, cidade/UF, aparelho e aviso de "outro aparelho" (link repassado). IP e navegador
 * completos aparecem só para admin (a RLS não devolve essas linhas ao vendedor).
 */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format, formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Loader2,
  Smartphone,
  Monitor,
  Tablet,
  Ban,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  buildRecipientUrl,
  listRecipientLinks,
  revokeRecipientLink,
  type MagazineRecipientOpen,
  type RecipientLinkWithOpens,
} from '@/services/magazineRecipientService';

export interface RecipientsTarget {
  id: string;
  title: string;
}

function when(value: string | null): string {
  if (!value) return '—';
  return `${format(new Date(value), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })} (${formatDistanceToNow(
    new Date(value),
    { addSuffix: true, locale: ptBR },
  )})`;
}

export function describePlace(
  open: Pick<MagazineRecipientOpen, 'city' | 'country' | 'region'>,
): string {
  const local = [open.city, open.region].filter(Boolean).join('/');
  if (local) return open.country && open.country !== 'BR' ? `${local} (${open.country})` : local;
  return open.country ?? 'Local não identificado';
}

function DeviceIcon({ type }: { type: string }) {
  if (type === 'celular') return <Smartphone className="h-3.5 w-3.5" aria-label="Celular" />;
  if (type === 'tablet') return <Tablet className="h-3.5 w-3.5" aria-label="Tablet" />;
  return <Monitor className="h-3.5 w-3.5" aria-label="Computador" />;
}

function OpenRow({ open }: { open: MagazineRecipientOpen }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t py-1.5 text-xs">
      <span>{when(open.opened_at)}</span>
      <span>{describePlace(open)}</span>
      <span className="inline-flex items-center gap-1">
        <DeviceIcon type={open.device_type} />
        {[open.device_type, open.browser, open.os].filter(Boolean).join(' · ')}
      </span>
      {open.max_page_index !== null && <span>até a pág. {open.max_page_index + 1}</span>}
      {open.is_new_device && <Badge variant="outline">outro aparelho</Badge>}
      {open.network?.ip && <span className="text-muted-foreground">IP {open.network.ip}</span>}
    </li>
  );
}

function LinkCard({ link, onRevoke }: { link: RecipientLinkWithOpens; onRevoke: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const last = link.opens[0];
  const forwarded = link.opens.some((o) => o.is_new_device);
  const url = buildRecipientUrl({ code: link.code, companySlug: link.company_slug });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copiado.');
    } catch {
      toast.error('Não foi possível copiar o link.');
    }
  };

  return (
    <div className="rounded-lg border p-3" data-testid={`recipient-link-${link.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">{link.contact_name}</p>
          <p className="text-xs text-muted-foreground">
            {[link.company_name, link.contact_phone].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {link.revoked_at && <Badge variant="secondary">desativado</Badge>}
          {forwarded && <Badge variant="outline">aberto em outro aparelho</Badge>}
          {link.open_count > 0 ? (
            <Badge>
              {link.open_count === 1 ? 'abriu 1 vez' : `abriu ${link.open_count} vezes`}
            </Badge>
          ) : (
            <Badge variant="secondary">ainda não abriu</Badge>
          )}
        </div>
      </div>

      {link.open_count > 0 && (
        <dl className="mt-2 grid gap-x-4 gap-y-0.5 text-xs sm:grid-cols-2">
          <div>
            <dt className="inline text-muted-foreground">Última vez: </dt>
            <dd className="inline">{when(link.last_opened_at)}</dd>
          </div>
          <div>
            <dt className="inline text-muted-foreground">Primeira vez: </dt>
            <dd className="inline">{when(link.first_opened_at)}</dd>
          </div>
          <div>
            <dt className="inline text-muted-foreground">Leu até: </dt>
            <dd className="inline">
              {link.max_page_index !== null ? `página ${link.max_page_index + 1}` : '—'}
            </dd>
          </div>
          {last && (
            <div>
              <dt className="inline text-muted-foreground">De onde: </dt>
              <dd className="inline">
                {describePlace(last)} · {last.device_type}
              </dd>
            </div>
          )}
        </dl>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-2">
        {link.opens.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => !v)}>
            {expanded ? (
              <ChevronDown className="mr-1 h-4 w-4" />
            ) : (
              <ChevronRight className="mr-1 h-4 w-4" />
            )}
            Ver aberturas ({link.opens.length})
          </Button>
        )}
        {!link.revoked_at && (
          <>
            <Button variant="ghost" size="sm" onClick={copy}>
              <Copy className="mr-1 h-4 w-4" /> Copiar link
            </Button>
            <Button variant="ghost" size="sm" className="text-destructive" onClick={onRevoke}>
              <Ban className="mr-1 h-4 w-4" /> Desativar link
            </Button>
          </>
        )}
      </div>
      {expanded && (
        <ul className="mt-1" aria-label={`Aberturas de ${link.contact_name}`}>
          {link.opens.map((open) => (
            <OpenRow key={open.id} open={open} />
          ))}
        </ul>
      )}
    </div>
  );
}

interface Props {
  target: RecipientsTarget | null;
  onOpenChange: (open: boolean) => void;
}

export function MagazineRecipientsDialog({ target, onOpenChange }: Props) {
  const queryClient = useQueryClient();
  const queryKey = ['magazine-recipient-links', target?.id];
  const { data, isLoading, isError } = useQuery({
    queryKey,
    queryFn: () => listRecipientLinks(target?.id ?? ''),
    enabled: target !== null,
    refetchInterval: 60_000,
  });

  const [pendingRevoke, setPendingRevoke] = useState<RecipientLinkWithOpens | null>(null);

  const revoke = async (link: RecipientLinkWithOpens) => {
    setPendingRevoke(null);
    try {
      const ok = await revokeRecipientLink(link.id);
      if (ok) toast.success('Link desativado.');
      else toast.error('Não foi possível desativar este link.');
    } catch {
      toast.error('Não foi possível desativar este link.');
    }
    await queryClient.invalidateQueries({ queryKey });
  };

  const opened = (data ?? []).filter((l) => l.open_count > 0).length;

  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl" data-testid="magazine-recipients">
        <DialogHeader>
          <DialogTitle>Quem abriu — {target?.title}</DialogTitle>
          <DialogDescription>
            {data && data.length > 0
              ? `${opened} de ${data.length} contato(s) abriram. Atualiza sozinho a cada minuto.`
              : 'Use "Enviar para cliente" para gerar um link por contato.'}
          </DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <div className="flex justify-center p-6">
            <Loader2 className="h-5 w-5 animate-spin" aria-label="Carregando" />
          </div>
        ) : isError ? (
          <p className="text-sm text-destructive">Não foi possível carregar as aberturas agora.</p>
        ) : (data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum link enviado ainda para esta revista.
          </p>
        ) : (
          <ScrollArea className="max-h-[60vh] pr-2">
            <div className="space-y-2">
              {(data ?? []).map((link) => (
                <LinkCard key={link.id} link={link} onRevoke={() => setPendingRevoke(link)} />
              ))}
            </div>
          </ScrollArea>
        )}
      </DialogContent>
      <AlertDialog open={pendingRevoke !== null} onOpenChange={(o) => !o && setPendingRevoke(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desativar o link de {pendingRevoke?.contact_name}?</AlertDialogTitle>
            <AlertDialogDescription>
              O link deixa de abrir a revista. O histórico de aberturas continua guardado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingRevoke) revoke(pendingRevoke).catch(() => undefined);
              }}
            >
              Desativar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
