import type { ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  ExternalLink,
  FileText,
  Loader2,
  Mail,
  Phone,
  Building2,
  Calendar,
  RefreshCw,
} from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState } from '@/components/common/EmptyState';
import { toast } from 'sonner';
import { sanitizeError } from '@/lib/security/sanitize-error';
import { useCrmDeal, useUpdateCrmDealStage } from '@/hooks/crm/useCrmDeals';
import { formatCurrency } from '@/lib/format';
import { formatDateTime } from '@/lib/date-utils';
import {
  CRM_DEAL_STAGE_LABELS,
  CRM_DEAL_STAGE_ORDER,
  formatCrmDealNumber,
  getCrmDealClientLabel,
  getCrmDealSourceLabel,
  getCrmDealStageBadgeClass,
  getCrmDealStageLabel,
  getCrmDealStageSourceLabel,
  getCrmDealStatusLabel,
  isCrmDealStage,
  toDealAmount,
  type CrmDeal,
  type CrmDealItem,
} from '@/types/crmDeals';

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium text-foreground">{children}</dd>
    </div>
  );
}

function CrmDealItemsTable({ items }: { items: CrmDealItem[] }) {
  if (items.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Nenhum item registrado neste negócio.
      </p>
    );
  }

  const total = items.reduce((acc, item) => acc + toDealAmount(item.subtotal), 0);

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Produto</TableHead>
          <TableHead>SKU</TableHead>
          <TableHead>Cor</TableHead>
          <TableHead className="text-right">Qtd.</TableHead>
          <TableHead className="text-right">Unitário</TableHead>
          <TableHead className="text-right">Subtotal</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.id}>
            <TableCell className="max-w-[280px] truncate font-medium" title={item.product_name}>
              {item.product_name}
            </TableCell>
            <TableCell className="font-mono text-xs text-muted-foreground">
              {item.product_sku ?? '—'}
            </TableCell>
            <TableCell>{item.color_name ?? '—'}</TableCell>
            <TableCell className="text-right">{item.quantity}</TableCell>
            <TableCell className="text-right">
              {formatCurrency(toDealAmount(item.unit_price))}
            </TableCell>
            <TableCell className="text-right font-medium">
              {formatCurrency(toDealAmount(item.subtotal))}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
      <tfoot>
        <TableRow>
          <TableCell colSpan={5} className="text-right font-semibold">
            Total dos itens
          </TableCell>
          <TableCell className="text-right font-bold" data-testid="crm-deal-items-total">
            {formatCurrency(total)}
          </TableCell>
        </TableRow>
      </tfoot>
    </Table>
  );
}

function CrmDealStageControl({ deal }: { deal: CrmDeal }) {
  const updateStage = useUpdateCrmDealStage();

  const handleStageChange = (value: string) => {
    if (!isCrmDealStage(value) || value === deal.stage) return;
    updateStage.mutate(
      { dealId: deal.id, stage: value },
      {
        onSuccess: (result) => {
          if (result.unchanged) return;
          toast.success(
            `Negócio movido para ${getCrmDealStageLabel(result.stage ?? value)}.`,
          );
        },
        onError: (err) => {
          // O motivo da recusa (permissão de etapa, negócio fechado) vem do banco
          // e precisa chegar ao vendedor em primeiro plano, não como detalhe.
          toast.error(sanitizeError(err));
        },
      },
    );
  };

  return (
    <div className="flex flex-col gap-1 sm:items-end">
      <div className="flex items-center gap-2">
        {updateStage.isPending && (
          <Loader2
            className="h-3.5 w-3.5 animate-spin text-muted-foreground"
            aria-hidden="true"
          />
        )}
        <Select
          value={deal.stage}
          onValueChange={handleStageChange}
          disabled={updateStage.isPending}
        >
          <SelectTrigger
            className="h-8 w-[200px]"
            aria-label="Mover negócio para outra etapa"
            data-testid="crm-deal-stage-select"
          >
            <SelectValue>{CRM_DEAL_STAGE_LABELS[deal.stage]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {CRM_DEAL_STAGE_ORDER.map((option) => (
              <SelectItem key={option} value={option}>
                {CRM_DEAL_STAGE_LABELS[option]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <span
        className="text-xs font-normal text-muted-foreground"
        data-testid="crm-deal-stage-source"
      >
        {getCrmDealStageSourceLabel(deal.stage_source)}
      </span>
    </div>
  );
}

export default function CrmDealDetailPage() {
  const navigate = useNavigate();
  const { dealId } = useParams<{ dealId: string }>();
  const { data, isLoading, isError, error, refetch, isFetching } = useCrmDeal(dealId);

  if (isLoading) {
    return (
      <div
        className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 px-3 py-4 sm:px-4 lg:px-6"
        data-testid="crm-deal-detail-skeleton"
      >
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-48 w-full rounded-xl" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 px-3 py-4 sm:px-4 lg:px-6">
        <Alert variant="destructive" data-testid="crm-deal-detail-error">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Não foi possível carregar o negócio</AlertTitle>
          <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>{error instanceof Error ? error.message : 'Erro desconhecido.'}</span>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Tentar novamente
            </Button>
          </AlertDescription>
        </Alert>
        <div>
          <Button variant="outline" onClick={() => navigate('/crm/negocios')}>
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Voltar para Negócios
          </Button>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 px-3 py-4 sm:px-4 lg:px-6">
        <PageSEO
          title="Negócio não encontrado"
          description="Negócio não encontrado no CRM interno."
          path={`/crm/negocios/${dealId ?? ''}`}
          noIndex
        />
        <EmptyState
          variant="generic"
          title="Negócio não encontrado"
          description="Este negócio não existe ou você não tem permissão para visualizá-lo."
          action={{ label: 'Voltar para Negócios', onClick: () => navigate('/crm/negocios') }}
        />
      </div>
    );
  }

  const { deal, items } = data;
  const number = formatCrmDealNumber(deal);
  const clientLabel = getCrmDealClientLabel(deal);
  const stageBadgeClass = getCrmDealStageBadgeClass(deal.stage);

  return (
    <>
      <PageSEO
        title={`${number} — ${deal.title}`}
        description={`Negócio ${number} do CRM interno da Promo Gifts.`}
        path={`/crm/negocios/${deal.id}`}
        noIndex
      />
      <div className="mx-auto flex w-full max-w-[1400px] animate-fade-in flex-col gap-4 px-3 py-3 pb-6 sm:px-4 sm:py-4 lg:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Button
              variant="ghost"
              size="sm"
              className="mb-1 -ml-2"
              onClick={() => navigate('/crm/negocios')}
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Negócios
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-semibold text-muted-foreground" data-testid="crm-deal-number">
                {number}
              </span>
              <Badge variant="outline" className={stageBadgeClass} data-testid="crm-deal-stage">
                {getCrmDealStageLabel(deal.stage)}
              </Badge>
              <Badge variant="outline">{getCrmDealStatusLabel(deal.status)}</Badge>
            </div>
            <h1 className="mt-1 flex items-center gap-2 font-display text-xl font-bold text-foreground sm:text-2xl">
              <Briefcase className="h-6 w-6 shrink-0" />
              <span className="truncate" title={deal.title}>
                {deal.title}
              </span>
            </h1>
            <p className="mt-0.5 text-muted-foreground">{clientLabel}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              aria-label="Atualizar negócio"
            >
              <RefreshCw className={`mr-1.5 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
              Atualizar
            </Button>
            {deal.quote_id && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/orcamentos/${deal.quote_id}`)}
                data-testid="crm-deal-open-quote"
              >
                <FileText className="mr-1.5 h-4 w-4" />
                Abrir orçamento
              </Button>
            )}
            {deal.pdf_url && (
              <Button size="sm" asChild>
                <a
                  href={deal.pdf_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="crm-deal-pdf-link"
                >
                  <ExternalLink className="mr-1.5 h-4 w-4" />
                  Abrir PDF da proposta
                </a>
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="h-4 w-4" />
                Cliente
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <InfoRow label="Empresa">{deal.client_company ?? '—'}</InfoRow>
              <InfoRow label="Contato">{deal.client_name ?? '—'}</InfoRow>
              <InfoRow label="E-mail">
                {deal.client_email ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                    {deal.client_email}
                  </span>
                ) : (
                  '—'
                )}
              </InfoRow>
              <InfoRow label="Telefone">
                {deal.client_phone ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                    {deal.client_phone}
                  </span>
                ) : (
                  '—'
                )}
              </InfoRow>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Calendar className="h-4 w-4" />
                Resumo do negócio
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <InfoRow label="Etapa do funil">
                <CrmDealStageControl deal={deal} />
              </InfoRow>
              <InfoRow label="Valor do negócio">
                <span className="font-display text-lg font-bold" data-testid="crm-deal-amount">
                  {formatCurrency(toDealAmount(deal.amount))}
                </span>
              </InfoRow>
              <InfoRow label="Orçamento de origem">
                {deal.quote_number && deal.quote_id ? (
                  <button
                    type="button"
                    className="text-primary underline-offset-4 hover:underline"
                    onClick={() => navigate(`/orcamentos/${deal.quote_id}`)}
                  >
                    {deal.quote_number}
                  </button>
                ) : (
                  <span data-testid="crm-deal-no-quote">Negócio aberto no CRM (sem orçamento)</span>
                )}
              </InfoRow>
              <InfoRow label="Origem">{getCrmDealSourceLabel(deal)}</InfoRow>
              <InfoRow label="Criado em">{formatDateTime(deal.created_at)}</InfoRow>
              <InfoRow label="Último envio ao CRM">{formatDateTime(deal.last_synced_at)}</InfoRow>
              {deal.closed_at && (
                <InfoRow label="Fechado em">{formatDateTime(deal.closed_at)}</InfoRow>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4" />
              Itens do negócio ({items.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <CrmDealItemsTable items={items} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}