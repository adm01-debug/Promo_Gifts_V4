/**
 * QuoteItemMockups — anexa mockups já salvos do cliente ao item do orçamento.
 *
 * O item guarda o CAMINHO dentro do bucket `mockup-assets`
 * (`quote_items.mockup_urls`), nunca a URL assinada: a assinatura expira em 1h e
 * o orçamento é reaberto por dias. A miniatura mostrada no seletor é assinada na
 * hora por `useClientMockups`.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { AlertCircle, ImageOff, Paperclip, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { extractMockupStoragePath, useClientMockups, type ClientMockup } from '@/hooks/mockup/useClientMockups';

interface QuoteItemMockupsProps {
  clientId: string | null | undefined;
  clientName?: string | null;
  /** Caminhos já anexados ao item (`item.mockup_urls`). */
  attachedPaths: string[];
  onChange: (paths: string[]) => void;
  disabled?: boolean;
}

/** Nome legível do arquivo anexado (o caminho no bucket é longo e opaco). */
export function mockupFileName(path: string): string {
  const clean = path.split('?')[0] ?? path;
  const clean = path.split('?')[0];
  const base = clean.substring(clean.lastIndexOf('/') + 1);
  return base || clean;
}

function mockupTitle(mockup: ClientMockup): string {
  return mockup.productName ?? 'Mockup sem produto';
}

function MockupPickerRow({
  mockup,
  checked,
  onToggle,
}: {
  mockup: ClientMockup;
  checked: boolean;
  onToggle: () => void;
}): ReactNode {
  const path = mockup.path;
  const title = mockupTitle(mockup);
  if (!path) {
    return (
      <li className="flex items-center gap-2 px-2 py-1.5 opacity-60">
        <ImageOff aria-hidden="true" className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate text-xs">{title}</span>
        <span className="text-[11px] text-muted-foreground">arquivo externo</span>
      </li>
    );
  }
  return (
    <li>
      <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent">
        <Checkbox
          checked={checked}
          onCheckedChange={onToggle}
          aria-label={`Anexar ${title}`}
          data-testid={`quote-mockup-option-${mockup.id}`}
        />
        {mockup.thumbnailUrl ? (
          <img
            src={mockup.thumbnailUrl}
            alt=""
            className="h-9 w-9 flex-shrink-0 rounded border border-border/40 object-cover"
            loading="lazy"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded border border-border/40 bg-muted text-muted-foreground"
          >
            <ImageOff className="h-4 w-4" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-medium text-foreground">{title}</span>
          {mockup.techniqueName ? (
            <span className="block truncate text-[11px] text-muted-foreground">
              {mockup.techniqueName}
            </span>
          ) : null}
        </span>
      </label>
    </li>
  );
}

function MockupPickerBody({
  clientId,
  clientName,
  attachedPaths,
  selected,
  onToggle,
}: {
  clientId: string | null | undefined;
  clientName?: string | null;
  attachedPaths: string[];
  selected: Set<string>;
  onToggle: (path: string) => void;
}) {
  const query = useClientMockups(clientId);

  if (!clientId) {
    return (
      <p className="px-2 py-3 text-xs text-muted-foreground" data-testid="quote-mockups-no-client">
        Selecione o cliente do orçamento para ver os mockups salvos dele.
      </p>
    );
  }
  if (query.isPending) {
    return (
      <div role="status" aria-label="Carregando mockups do cliente" className="space-y-2 p-2">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex items-center gap-2">
            <Skeleton className="h-9 w-9 rounded" />
            <div className="flex-1 space-y-1">
              <Skeleton className="h-3 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <div role="alert" className="space-y-2 p-2" data-testid="quote-mockups-error">
        <p className="flex items-start gap-1.5 text-xs text-destructive">
          <AlertCircle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
          Não foi possível carregar os mockups deste cliente.
        </p>
        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs"
          onClick={() => query.refetch()}
          disabled={query.isFetching}
        >
          Tentar novamente
        </Button>
      </div>
    );
  }

  const mockups = query.data ?? [];
  if (mockups.length === 0) {
    return (
      <p className="px-2 py-3 text-xs text-muted-foreground" data-testid="quote-mockups-empty">
        Nenhum mockup salvo para {clientName ?? 'este cliente'} ainda.
      </p>
    );
  }

  return (
    <ul aria-label={`Mockups de ${clientName ?? 'cliente'}`} className="max-h-72 overflow-y-auto">
      {mockups.map((m) => {
        const path = m.path ?? extractMockupStoragePath(m.thumbnailUrl);
        return (
          <MockupPickerRow
            key={m.id}
            mockup={{ ...m, path }}
            checked={path ? attachedPaths.includes(path) || selected.has(path) : false}
            onToggle={() => {
              if (path) onToggle(path);
            }}
          />
        );
      })}
    </ul>
  );
}

export function QuoteItemMockups({
  clientId,
  clientName,
  attachedPaths,
  onChange,
  disabled = false,
}: QuoteItemMockupsProps) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const uniqueAttached = useMemo(() => Array.from(new Set(attachedPaths.filter(Boolean))), [attachedPaths]);

  const toggle = (path: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const confirm = () => {
    const merged = [...uniqueAttached];
    selected.forEach((path) => {
      if (!merged.includes(path)) merged.push(path);
    });
    onChange(merged);
    setSelected(new Set());
    setOpen(false);
  };

  const remove = (path: string) => onChange(uniqueAttached.filter((p) => p !== path));

  return (
    <div
      className="space-y-2 rounded-lg border border-border/50 p-3"
      data-testid="quote-item-mockups"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          <Paperclip aria-hidden="true" className="h-3.5 w-3.5" />
          Mockups do cliente
          {uniqueAttached.length > 0 ? (
            <span className="rounded-full bg-primary/10 px-1.5 text-[11px] text-primary">
              {uniqueAttached.length}
            </span>
          ) : null}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1 text-xs"
          onClick={() => setOpen(true)}
          disabled={disabled}
          data-testid="quote-item-attach-mockups"
        >
          <Plus aria-hidden="true" className="h-3.5 w-3.5" />
          Anexar mockups
        </Button>
      </div>

      {uniqueAttached.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Nenhum mockup anexado. Anexe o mockup aprovado pelo cliente para o item sair com a arte
          certa na produção.
        </p>
      ) : (
        <ul className="space-y-1" data-testid="quote-item-mockups-list">
          {uniqueAttached.map((path) => (
            <li
              key={path}
              className="flex items-center gap-2 rounded-md bg-muted/40 px-2 py-1"
              title={path}
            >
              <Paperclip aria-hidden="true" className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate text-xs">{mockupFileName(path)}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                aria-label={`Remover mockup ${mockupFileName(path)}`}
                onClick={() => remove(path)}
                disabled={disabled}
                data-testid={`quote-item-mockup-remove-${mockupFileName(path)}`}
              >
                <X aria-hidden="true" className="h-3 w-3" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md" data-testid="quote-mockup-picker-dialog">
          <DialogHeader>
            <DialogTitle>Anexar mockups</DialogTitle>
            <DialogDescription>
              Escolha os mockups já salvos deste cliente. O orçamento guarda o arquivo, não o link.
            </DialogDescription>
          </DialogHeader>
          <MockupPickerBody
            clientId={clientId}
            clientName={clientName}
            attachedPaths={uniqueAttached}
            selected={selected}
            onToggle={toggle}
          />
          <DialogFooter className="gap-2">
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button
              size="sm"
              onClick={confirm}
              disabled={selected.size === 0}
              data-testid="quote-mockup-picker-confirm"
            >
              Anexar {selected.size > 0 ? `(${selected.size})` : ''}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
