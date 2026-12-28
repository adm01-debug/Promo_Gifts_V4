/**
 * ClientSelector — combobox para escolher cliente do CRM no módulo BI.
 */
import { useState, useMemo } from 'react';
import { Check, ChevronsUpDown, Building2, Search, Clock, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useCrmCompanies, useCrmCompany } from '@/hooks/crm';
import { matchesCompanyTerm, useCrmCompanySearch } from '@/hooks/crm/useCrmCompanySearch';
import { dedupeById } from '@/utils/product-search';
import { getCompanyDisplayName } from '@/types/crm';
import { useSearchHistory } from '@/hooks/common';
import { ScrollArea } from '@/components/ui/scroll-area';

interface ClientSelectorProps {
  value: string | null;
  onChange: (clientId: string | null) => void;
  className?: string;
}

interface ClientOption {
  id: string;
  name: string;
  ramo_atividade: string | null;
  cidade: string | null;
}

export function ClientSelector({ value, onChange, className }: ClientSelectorProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { data: companies, isLoading } = useCrmCompanies({ is_customer: true });
  const { history, addToHistory, removeFromHistory, clearHistory } = useSearchHistory('company');

  const server = useCrmCompanySearch(search);

  const filtered = useMemo<ClientOption[]>(() => {
    const loaded = (companies ?? []).filter(
      (c) =>
        !search.trim() ||
        matchesCompanyTerm(search, [
          getCompanyDisplayName(c),
          c.razao_social,
          c.cnpj,
          c.ramo_atividade,
        ]),
    );
    const local = loaded.map((c) => ({
      id: c.id,
      name: getCompanyDisplayName(c),
      ramo_atividade: c.ramo_atividade,
      cidade: c.cidade,
    }));
    const remote = server.results.map((r) => ({ ...r, cidade: null }));
    return dedupeById<ClientOption>([...local, ...remote]).slice(0, 50);
  }, [companies, search, server.results]);

  const handleSelect = (clientId: string, clientName: string) => {
    addToHistory({
      id: clientId,
      label: clientName,
      type: 'company',
    });
    onChange(clientId);
    setOpen(false);
    setSearch('');
  };

  const inList = companies?.find((c) => c.id === value);
  const { data: fetched } = useCrmCompany(value && !inList ? value : null);
  const selected = inList ?? fetched;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            'h-12 w-full justify-between border-[1.5px] px-4 font-display',
            className,
          )}
        >
          <span className="flex items-center gap-2 truncate">
            <Building2 className="h-4 w-4 shrink-0 text-primary" />
            {selected ? (
              <span className="truncate">{getCompanyDisplayName(selected)}</span>
            ) : (
              <span className="text-muted-foreground">Selecionar cliente da carteira...</span>
            )}
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <div className="border-b p-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por nome, CNPJ ou ramo..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 pl-8"
              autoFocus
            />
          </div>
        </div>
        <ScrollArea className="max-h-80">
          {isLoading ? (
            <div className="space-y-1 p-2">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : (
            <>
              {!search && history.length > 0 && (
                <div className="border-b border-border/50 p-2">
                  <div className="mb-1 flex items-center justify-between px-2 py-1">
                    <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      Visitados Recentemente
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        clearHistory();
                      }}
                    >
                      Limpar
                    </Button>
                  </div>
                  {history.slice(0, 3).map((item) => (
                    <div key={item.id} className="group relative">
                      <button
                        type="button"
                        onClick={() => handleSelect(item.id, item.label)}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-accent"
                      >
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <span className="flex-1 truncate text-sm">{item.label}</span>
                      </button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remover ${item.label} do histórico`}
                        className="absolute right-1 top-1/2 h-5 w-5 -translate-y-1/2 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFromHistory(item.id);
                        }}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {server.isError && (
                <div role="alert" className="p-3 text-center text-xs text-destructive">
                  A busca no CRM falhou.{' '}
                  <button type="button" className="underline" onClick={() => server.refetch()}>
                    Buscar de novo
                  </button>
                </div>
              )}
              {server.isPending && (
                <div role="status" className="p-3 text-center text-xs text-muted-foreground">
                  Buscando em todos os clientes…
                </div>
              )}
              {filtered.length === 0 ? (
                server.isPending || server.isError ? null : (
                  <div className="p-6 text-center text-sm text-muted-foreground">
                    Nenhum cliente encontrado.
                  </div>
                )
              ) : (
                filtered.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelect(c.id, c.name)}
                    className={cn(
                      'flex w-full items-start gap-3 px-3 py-2 text-left transition-colors hover:bg-accent',
                      value === c.id && 'bg-accent',
                    )}
                  >
                    <Check
                      className={cn(
                        'mt-1 h-4 w-4 shrink-0 text-primary',
                        value === c.id ? 'opacity-100' : 'opacity-0',
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{c.name}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {c.ramo_atividade ?? 'Sem ramo'}
                        {c.cidade ? ` · ${c.cidade}` : ''}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
