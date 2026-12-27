import { useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Briefcase,
  Clock,
  FileText,
  RefreshCw,
  Search,
  Trophy,
  X,
} from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { EmptyState } from '@/components/common/EmptyState';
import { useCrmDeals } from '@/hooks/crm/useCrmDeals';
import { CrmDealCreateDialog } from '@/components/crm/CrmDealCreateDialog';
import { formatCurrency } from '@/lib/format';
import { formatDateTime } from '@/lib/date-utils';
import {
  CRM_DEAL_STAGE_LABELS,
  CRM_DEAL_STAGE_ORDER,
  formatCrmDealNumber,
  getCrmDealClientLabel,
  getCrmDealStageBadgeClass,
  getCrmDealStageLabel,
  isCrmDealStage,
  matchesCrmDealSearch,
  summarizeCrmDeals,
  toDealAmount,
  type CrmDeal,
  type CrmDealStage,
} from '@/types/crmDeals';

const ALL_STAGES = 'all' as const;

function CrmDealsSkeleton() {
  return (
    <div className="space-y-3" data-testid="crm-deals-skeleton">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24 w-full rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-11 w-full rounded-lg" />
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-20 w-full rounded-xl" />
      ))}
    </div>
  );
}

function CrmDealRow({ deal }: { deal: CrmDeal }) {
  const navigate = useNavigate();
  const clientLabel = getCrmDealClientLabel(deal);
  const number = formatCrmDealNumber(deal);
  const stage = getCrmDealStageLabel(deal.stage);
  const badgeClass = getCrmDealStageBadgeClass(deal.stage);

  return (
    <Card
      className="transition-shadow hover:shadow-md"
      data-testid={`crm-deal-row-${deal.id}`}
    >
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => navigate(`/crm/negocios/${deal.id}`)}
          className="min-w-0 flex-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-md"
          aria-label={`Abrir negócio ${number} — ${deal.title}`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-muted-foreground">{number}</span>
            <Badge variant="outline" className={badgeClass}>
              {stage}
            </Badge>
            {deal.quote_number && (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <FileText className="h-3 w-3" />
                {deal.quote_number}
              </span>
            )}
          </div>
          <p className="mt-1 truncate font-semibold text-foreground" title={deal.title}>
            {deal.title}
          </p>
          <p className="mt-0.5 truncate text-sm text-muted-foreground" title={clientLabel}>
            {clientLabel}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Criado em {formatDateTime(deal.created_at)}
          </p>
        </button>

        <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end">
          <span className="font-display text-lg font-bold text-foreground">
            {formatCurrency(toDealAmount(deal.amount))}
          </span>
          <div className="flex items-center gap-2">
            {deal.quote_id && (
              <Button variant="outline" size="sm" asChild>
                <a
                  href={`/orcamentos/${deal.quote_id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/orcamentos/${deal.quote_id}`);
                  }}
                >
                  <FileText className="mr-1.5 h-3.5 w-3.5" />
                  Orçamento
                </a>
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate(`/crm/negocios/${deal.id}`)}
              aria-label={`Ver detalhes do negócio ${number}`}
            >
              <ArrowUpRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function CrmDealsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: deals = [], isLoading, isError, error, refetch, isFetching } = useCrmDeals();

  const search = searchParams.get('q') ?? '';
  const stageParam = searchParams.get('etapa') ?? ALL_STAGES;
  const stageFilter: CrmDealStage | typeof ALL_STAGES = isCrmDealStage(stageParam)
    ? stageParam
    : ALL_STAGES;

  const setParam = useCallback(
    (key: string, value: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!value || value === ALL_STAGES) next.delete(key);
          else next.set(key, value);
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const filteredDeals = useMemo(
    () =>
      deals.filter((deal) => {
        if (stageFilter !== ALL_STAGES && deal.stage !== stageFilter) return false;
        return matchesCrmDealSearch(deal, search);
      }),
    [deals, stageFilter, search],
  );

  const summary = useMemo(() => summarizeCrmDeals(deals), [deals]);
  const hasActiveFilters = search.trim().length > 0 || stageFilter !== ALL_STAGES;

  const clearFilters = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('q');
        next.delete('etapa');
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  return (
    <>
      <PageSEO
        title="Negócios do CRM"
        description="Acompanhe os negócios gerados pelos orçamentos no CRM interno da Promo Gifts."
        path="/crm/negocios"
      />
      <div className="mx-auto flex w-full max-w-[1920px] animate-fade-in flex-col gap-3 px-3 py-3 pb-6 sm:gap-4 sm:px-4 sm:py-4 lg:px-6 xl:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1
              data-testid="page-title-negocios"
              className="flex items-center gap-2 whitespace-nowrap font-display text-xl font-bold text-foreground sm:text-2xl lg:text-3xl"
            >
              <Briefcase className="h-7 w-7" />
              Negócios
            </h1>
            <p className="mt-1 text-muted-foreground" data-testid="crm-deals-counter">
              {filteredDeals.length} negócio(s) encontrado(s)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              aria-label="Atualizar negócios"
            >
              <RefreshCw className={`mr-1.5 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
              Atualizar
            </Button>
            <CrmDealCreateDialog />
            <Button size="sm" onClick={() => navigate('/orcamentos')}>
              <FileText className="mr-1.5 h-4 w-4" />
              Ver orçamentos
            </Button>
          </div>
        </div>

        {isLoading ? (
          <CrmDealsSkeleton />
        ) : isError ? (
          <Alert variant="destructive" data-testid="crm-deals-error">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Não foi possível carregar os negócios</AlertTitle>
            <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span>{error instanceof Error ? error.message : 'Erro desconhecido.'}</span>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Tentar novamente
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="flex items-center gap-3 p-4">
                  <div className="rounded-lg bg-primary/10 p-2 text-primary">
                    <Briefcase className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Total de negócios</p>
                    <p className="font-display text-2xl font-bold">{summary.total}</p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="flex items-center gap-3 p-4">
                  <div className="rounded-lg bg-blue-50 p-2 text-blue-700">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Em aberto</p>
                    <p className="font-display text-2xl font-bold">{summary.openCount}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatCurrency(summary.openAmount)}
                    </p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="flex items-center gap-3 p-4">
                  <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
                    <Trophy className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Ganhos</p>
                    <p className="font-display text-2xl font-bold">{summary.wonCount}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatCurrency(summary.wonAmount)}
                    </p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="flex items-center gap-3 p-4">
                  <div className="rounded-lg bg-rose-50 p-2 text-rose-700">
                    <X className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Perdidos</p>
                    <p className="font-display text-2xl font-bold">{summary.lostCount}</p>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setParam('q', e.target.value)}
                  placeholder="Buscar por negócio, cliente ou orçamento..."
                  aria-label="Buscar negócios"
                  className="pl-9"
                />
              </div>
              <Select
                value={stageFilter}
                onValueChange={(value) => setParam('etapa', value)}
              >
                <SelectTrigger className="w-full sm:w-56" aria-label="Filtrar por etapa">
                  <SelectValue placeholder="Todas as etapas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_STAGES}>Todas as etapas</SelectItem>
                  {CRM_DEAL_STAGE_ORDER.map((stage) => (
                    <SelectItem key={stage} value={stage}>
                      {CRM_DEAL_STAGE_LABELS[stage]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  <X className="mr-1.5 h-4 w-4" />
                  Limpar filtros
                </Button>
              )}
            </div>

            {deals.length === 0 ? (
              <EmptyState
                variant="quotes"
                title="Nenhum negócio no CRM ainda"
                description="Envie um orçamento ao CRM pelo botão 'CRM Promo' na tela do orçamento para criar o primeiro negócio."
                action={{ label: 'Ir para Orçamentos', onClick: () => navigate('/orcamentos') }}
              />
            ) : filteredDeals.length === 0 ? (
              <EmptyState
                variant="search"
                title="Nenhum negócio com esses filtros"
                description="Tente ajustar a busca ou selecionar outra etapa."
                action={{ label: 'Limpar filtros', onClick: clearFilters }}
              />
            ) : (
              <div className="flex flex-col gap-3" data-testid="crm-deals-list">
                {filteredDeals.map((deal) => (
                  <CrmDealRow key={deal.id} deal={deal} />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}