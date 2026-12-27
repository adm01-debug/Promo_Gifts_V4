import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import {
  BookTemplate,
  FileText,
  LayoutGrid,
  Plus,
  Search,
  ArrowUpDown,
  AlertTriangle,
  Info,
  CheckSquare,
  Trash2,
  Tag,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { PageSEO } from '@/components/seo/PageSEO';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { QuotesBulkDeleteDialog } from '@/pages/quotes/components/QuotesBulkDeleteDialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { toast } from 'sonner';
import confetti from 'canvas-confetti';
import { EmptyState } from '@/components/common/EmptyState';
import { QuotesSkeleton } from '@/components/layout/SkeletonLoaders';
import { FadeInView, AnimatedCounter } from '@/components/common/MicroInteractions';
import { QuotesConfigurableList } from '@/components/quotes/QuotesConfigurableList';
import { QuoteListIndicators } from '@/components/quotes/QuoteListIndicators';
import { QuotesStatusChips } from '@/components/quotes/QuotesStatusChips';

import { useQuotesListPage, sortOptions, type SortOption } from '@/pages/quotes/useQuotesListPage';
import type { QuoteStatus } from '@/types/quote';
import { etiquetasEmUso } from '@/lib/quotes/quoteTags';

// Não pode colidir com uma etiqueta digitada: tem mais caracteres que o limite.
const TODAS_AS_ETIQUETAS = '__todas_as_etiquetas_do_orcamento__';

export default function QuotesListPage() {
  const {
    navigate,
    quotes,
    isLoading,
    isFetching,
    error,
    fetchQuotes,
    searchTerm,
    setSearchTerm,
    statusFilter,
    setStatusFilter,
    sortBy,
    setSortBy,
    tagFilter,
    setTagFilter,
    deleteConfirmId,
    setDeleteConfirmId,
    isDeleting,
    bulkDeleteIds,
    setBulkDeleteIds,
    isBulkDeleting,
    bulkDeleteProgress,
    cancelBulkDelete,
    filteredQuotes,
    onlyPendingStatuses,
    handleDelete,
    handleBulkDelete,
    handleClearFilters,
    handleMarkApproved: _handleMarkApproved,
    handleDuplicateWithUndo,
    updateQuoteStatus,
  } = useQuotesListPage();

  // Listener: botão "Atualizar lista" no estado vazio do QuotesConfigurableList
  // dispara este evento — refetch silencioso + feedback discreto.
  useEffect(() => {
    const handler = async () => {
      const result = await fetchQuotes();
      if (result.isError) {
        toast.error('Não foi possível recarregar os orçamentos. Tente novamente.');
      } else {
        toast.success('Lista atualizada.');
      }
    };
    window.addEventListener('quotes:refresh-request', handler);
    return () => window.removeEventListener('quotes:refresh-request', handler);
  }, [fetchQuotes]);

  // Espelha modo de seleção + contagem emitidos por QuotesConfigurableList
  // para alternar o label/feedback visual do botão "Selecionar".
  const [selectedCount, setSelectedCount] = useState(0);
  const [selectionMode, setSelectionMode] = useState(false);
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ count?: number; mode?: boolean }>).detail;
      setSelectedCount(detail?.count ?? 0);
      if (typeof detail?.mode === 'boolean') setSelectionMode(detail.mode);
    };
    window.addEventListener('quotes:selection-changed', handler);
    return () => window.removeEventListener('quotes:selection-changed', handler);
  }, []);
  const hasSelection = selectionMode;

  if (isLoading) {
    return <QuotesSkeleton />;
  }

  const hasActiveFilters = !!searchTerm || statusFilter !== 'all' || !!tagFilter;
  const etiquetas = etiquetasEmUso(quotes);

  return (
    <>
      <PageSEO
        title="Orçamentos"
        description="Gerencie seus orçamentos. Crie, edite e acompanhe propostas comerciais."
        path="/orcamentos"
      />
      <TooltipProvider>
        <div className="mx-auto flex w-full max-w-[1920px] animate-fade-in flex-col gap-3 px-3 py-3 pb-6 sm:gap-4 sm:px-4 sm:py-4 lg:px-6 xl:px-8">
          {/* Header: título + filtros + ação no mesmo eixo */}
          <div className="flex flex-wrap items-center gap-3">
            <FadeInView>
              <div className="min-w-0 flex-shrink-0">
                <h1
                  data-testid="page-title-orcamentos"
                  className="flex items-center gap-2 whitespace-nowrap font-display text-xl font-bold text-foreground sm:text-2xl lg:text-3xl"
                >
                  <FileText className="h-7 w-7" />
                  Orçamentos
                </h1>
                <p className="mt-1 text-muted-foreground">
                  <AnimatedCounter value={filteredQuotes.length} /> orçamento(s) encontrado(s)
                </p>
              </div>
            </FadeInView>

            <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-none sm:flex-row sm:items-center">
              <div className="relative w-full sm:w-[260px] lg:w-[320px]">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  data-testid="quotes-search-input"
                  aria-label="Buscar orçamentos"
                  placeholder="Buscar por número, cliente ou empresa..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9"
                />
              </div>
              {(etiquetas.length > 0 || tagFilter) && (
                <Select
                  value={tagFilter || TODAS_AS_ETIQUETAS}
                  onValueChange={(v) => setTagFilter(v === TODAS_AS_ETIQUETAS ? '' : v)}
                >
                  <SelectTrigger
                    data-testid="quotes-tag-trigger"
                    aria-label="Filtrar por etiqueta"
                    className="w-full sm:w-[170px]"
                  >
                    <Tag className="mr-2 h-4 w-4" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODAS_AS_ETIQUETAS}>Todas as etiquetas</SelectItem>
                    {etiquetas.map((etiqueta) => (
                      <SelectItem key={etiqueta} value={etiqueta}>
                        {etiqueta}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortOption)}>
                <SelectTrigger data-testid="quotes-sort-trigger" className="w-full sm:w-[170px]">
                  <ArrowUpDown className="mr-2 h-4 w-4" />
                  <SelectValue placeholder="Ordenar" />
                </SelectTrigger>
                <SelectContent>
                  {sortOptions.map((opt) => (
                    <SelectItem
                      key={opt.value}
                      value={opt.value}
                      data-testid={`quotes-sort-item-${opt.value}`}
                    >
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {/* Entrada única para a visão Kanban: a tela existe
                  (src/routes/quote-routes.tsx:27) e tem o seletor de volta para
                  Lista e Dashboard (QuotesKanbanPage.tsx:149-160), mas nenhum
                  caminho da UI chegava até ela. */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    data-testid="quotes-kanban-button"
                    onClick={() => navigate('/orcamentos/kanban')}
                    variant="outline"
                    size="icon"
                    aria-label="Ver orçamentos em Kanban"
                    className="h-11 w-11 shrink-0 rounded-full"
                  >
                    <LayoutGrid className="h-5 w-5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="left">
                  Acompanhe o pipeline dos orçamentos por etapa
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    data-testid="quote-templates-button"
                    onClick={() => navigate('/orcamentos/templates')}
                    variant="outline"
                    size="icon"
                    aria-label="Templates de orçamento"
                    className="h-11 w-11 shrink-0 rounded-full"
                  >
                    <BookTemplate className="h-5 w-5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="left">
                  Modelos pré-configurados para agilizar orçamentos
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    data-testid="quote-new-button"
                    onClick={() => navigate('/orcamentos/novo')}
                    size="icon"
                    aria-label="Novo orçamento"
                    className="group relative h-11 w-11 shrink-0 rounded-full bg-gradient-to-br from-primary to-primary/80 text-primary-foreground shadow-lg shadow-primary/30 transition-all hover:scale-110 hover:shadow-xl hover:shadow-primary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 animate-[ping_3s_cubic-bezier(0,0,0.2,1)_infinite] rounded-full bg-primary/40"
                    />
                    <Plus className="relative h-5 w-5 transition-transform duration-300 group-hover:rotate-90" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="left">Criar novo orçamento em segundos</TooltipContent>
              </Tooltip>
            </div>
          </div>

          {/* Banner: somente status pending no dataset */}
          {onlyPendingStatuses && (
            <Alert
              data-testid="quotes-only-pending-banner"
              className="border-info/30 bg-info/10 text-info"
            >
              <Info className="h-4 w-4" />
              <AlertTitle>Todos os orçamentos estão em status Pendente</AlertTitle>
              <AlertDescription className="text-muted-foreground">
                Avance o fluxo enviando ou aprovando orçamentos para popular o funil de vendas.
              </AlertDescription>
            </Alert>
          )}

          {/* Error banner */}
          {error && (
            <div className="flex items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3">
              <AlertTriangle className="h-5 w-5 shrink-0 text-destructive" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-destructive">
                  Módulo de orçamentos indisponível
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{error}</p>
              </div>
            </div>
          )}

          {/* Falha de leitura não vira indicador zerado */}
          {!error && <QuoteListIndicators quotes={quotes} />}

          {/* Status chips */}
          <QuotesStatusChips
            quotes={quotes}
            value={statusFilter}
            onChange={setStatusFilter}
            rightSlot={
              <div className="flex items-center gap-2">
                {hasSelection && selectedCount > 0 && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    data-testid="quotes-bulk-delete-top"
                    className="h-7 gap-1.5 rounded-full px-3 text-xs"
                    onClick={() =>
                      window.dispatchEvent(new CustomEvent('quotes:bulk-delete-request'))
                    }
                    aria-label={`Excluir ${selectedCount} ${selectedCount === 1 ? 'orçamento selecionado' : 'orçamentos selecionados'}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Excluir ({selectedCount})
                  </Button>
                )}
                <Button
                  type="button"
                  variant={hasSelection ? 'default' : 'outline'}
                  size="sm"
                  data-testid="quotes-select-toggle"
                  data-selected={hasSelection ? 'true' : 'false'}
                  aria-pressed={hasSelection}
                  className="h-7 gap-1.5 rounded-full px-3 text-xs"
                  onClick={() => window.dispatchEvent(new CustomEvent('quotes:toggle-select-all'))}
                  aria-label={
                    hasSelection
                      ? `Cancelar seleção (${selectedCount} ${selectedCount === 1 ? 'orçamento' : 'orçamentos'})`
                      : 'Selecionar orçamentos visíveis'
                  }
                >
                  <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  {hasSelection
                    ? selectedCount > 0
                      ? `Cancelar seleção (${selectedCount})`
                      : 'Cancelar seleção'
                    : 'Selecionar'}
                </Button>
              </div>
            }
          />

          {/* Quotes List */}
          <div className="flex min-h-0 flex-1 flex-col">
            {filteredQuotes.length === 0 ? (
              <EmptyState
                variant="quotes"
                title={
                  sortBy === 'expiring'
                    ? 'Nenhum orçamento próximo do vencimento'
                    : hasActiveFilters
                      ? 'Nenhum resultado para esses filtros'
                      : 'Nenhum orçamento encontrado'
                }
                description={
                  sortBy === 'expiring'
                    ? 'Orçamentos já expirados ou sem data de validade não aparecem neste filtro. Troque o ordenamento para ver todos.'
                    : hasActiveFilters
                      ? 'Ajuste a busca ou os chips de status, ou limpe todos os filtros.'
                      : 'Crie seu primeiro orçamento e comece a vender.'
                }
                action={
                  sortBy === 'expiring'
                    ? { label: 'Ver todos (mais recentes)', onClick: () => setSortBy('newest') }
                    : hasActiveFilters
                      ? { label: 'Limpar filtros', onClick: handleClearFilters }
                      : error
                        ? undefined // lista vazia por falha: não convidar a recriar o que já existe
                        : { label: 'Criar Orçamento', onClick: () => navigate('/orcamentos/novo') }
                }
              />
            ) : (
              <QuotesConfigurableList
                quotes={filteredQuotes}
                isFetching={isFetching}
                loadError={error}
                onRetry={() => {
                  void fetchQuotes();
                }}
                onDelete={(id) => setDeleteConfirmId(id)}
                onBulkDelete={(ids) => setBulkDeleteIds(ids)}
                onBulkStatusChange={async (ids, status) => {
                  let successCount = 0;
                  for (const id of ids) {
                    const ok = await updateQuoteStatus(id, status as QuoteStatus);
                    if (ok) successCount++;
                  }
                  if (successCount > 0) {
                    toast.success(`${successCount} orçamento(s) atualizado(s)`);
                  } else {
                    toast.error('Nenhum orçamento foi atualizado');
                  }
                  if (status === 'approved' && successCount > 0) {
                    confetti({
                      disableForReducedMotion: true,
                      particleCount: 80,
                      spread: 60,
                      origin: { y: 0.7 },
                      colors: ['hsl(25,100%,50%)', 'hsl(142,71%,45%)', 'hsl(217,91%,60%)'],
                    });
                  }
                }}
                onBulkExport={(ids) => {
                  const selected = filteredQuotes.filter((q) => q.id && ids.includes(q.id));
                  import('@/utils/excelExport').then(({ exportToExcel }) => {
                    exportToExcel({
                      filename: 'orcamentos_selecionados',
                      columns: [
                        { key: 'Número', header: 'Número' },
                        { key: 'Empresa', header: 'Empresa' },
                        { key: 'Contato', header: 'Contato' },
                        { key: 'Status', header: 'Status' },
                        { key: 'Valor', header: 'Valor' },
                        { key: 'Data', header: 'Data' },
                      ],
                      data: selected.map((q) => ({
                        Número: q.quote_number,
                        Empresa: q.client_company || '',
                        Contato: q.client_name || '',
                        Status: q.status,
                        Valor: q.total || 0,
                        Data: q.created_at ? format(new Date(q.created_at), 'dd/MM/yyyy') : '',
                      })),
                    });
                    toast.success(`${ids.length} orçamento(s) exportado(s)`);
                  });
                }}
                onDuplicate={(id) => handleDuplicateWithUndo(id)}
              />
            )}
          </div>
        </div>

        {/* Delete Confirmation Dialog */}
        <ConfirmDialog
          open={!!deleteConfirmId}
          onOpenChange={(o) => {
            // Bloqueia fechamento durante exclusão para evitar perda de feedback.
            if (isDeleting) return;
            if (!o) setDeleteConfirmId(null);
          }}
          variant="destructive"
          title="Excluir orçamento?"
          description="Esta ação não pode ser desfeita. O orçamento será removido permanentemente."
          confirmLabel="Confirmar exclusão"
          confirmLabelShort="Excluir"
          cancelLabel="Cancelar"
          onConfirm={handleDelete}
          loading={isDeleting}
          testId="quote-list-delete-dialog"
        />

        <QuotesBulkDeleteDialog
          bulkDeleteIds={bulkDeleteIds}
          isBulkDeleting={isBulkDeleting}
          bulkDeleteProgress={bulkDeleteProgress}
          cancelBulkDelete={cancelBulkDelete}
          handleBulkDelete={handleBulkDelete}
          quotes={quotes}
        />
      </TooltipProvider>
    </>
  );
}
