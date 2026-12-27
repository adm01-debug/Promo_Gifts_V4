/**
 * Kit Summary — Refactored orchestrator
 * Sub-components extracted to ./kit-summary/
 */
import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { AlertTriangle } from 'lucide-react';
import { KitMarginSimulator } from './KitMarginSimulator';
import { KitPriceHistoryCard } from './KitPriceHistoryCard';
import { KitVisualPreview } from './KitVisualPreview';
import { SimilarKitsWidget } from '@/components/kit-builder/SimilarKitsWidget';
import { DiscontinuedItemsAlert } from './DiscontinuedItemsAlert';
import { useKitStockValidation, type KitStockStatus } from '@/hooks/kit-builder';
import {
  getKitItemLineId,
  type KitIdentity,
  type KitState,
  type KitValidationTarget,
} from '@/lib/kit-builder';
import { FreightPlanPanel } from '@/components/freight-plan/FreightPlanPanel';
import { ProductionLeadTimeCard } from '@/components/freight-plan/ProductionLeadTimeCard';
import { useKitFreightPlan, type LeadTimeQuoteItemInput } from '@/hooks/freight';
import type { FreightKit } from '@/lib/freight/fromKit';
import { useKitFinalPricing } from '@/hooks/kit-builder/useKitFinalPricing';
import type { KitPdfExtras } from '@/utils/kitPdfGenerator';
import { KitIdentificationCard } from './kit-summary/KitIdentificationCard';
import { KitStatsCards } from './kit-summary/KitStatsCards';
import { KitCompositionCard } from './kit-summary/KitCompositionCard';
import { KitStockCheckedAt } from './kit-summary/KitStockCheckedAt';
import { KitPricingCard } from './kit-summary/KitPricingCard';
import { KitActionsBar } from './kit-summary/KitActionsBar';
import { KitValidationChecklist } from './kit-summary/KitValidationChecklist';
import { KitConflictAlerts } from './KitConflictAlerts';
import { KitPresentablePreview } from './KitPresentablePreview';
import { KitPersonalizationPreview } from './KitPersonalizationPreview';
import { KitStockForecastCard } from './KitStockForecastCard';
import { ClientPicker, type ClientData } from '@/components/quotes/ClientPicker';
import type { KitPriceRefresh } from '@/hooks/kit-builder/useKitCatalogPriceRefresh';

const NOTES_MAX_LENGTH = 500;

/** O resumo do kit mostra o prazo: quem grava é o construtor do orçamento. */
const ignoreEstimatedDeliveryDaysChange = () => undefined;

interface KitSummaryProps {
  kitState: KitState;
  kitQuantity: number;
  kitName: string;
  onKitNameChange: (name: string) => void;
  onKitQuantityChange: (quantity: number) => void;
  onAddToQuote?: () => void;
  onExportPDF?: (extras?: KitPdfExtras) => void;
  isAddingToQuote?: boolean;
  currentKitId?: string;
  quoteClient?: Partial<ClientData>;
  onQuoteClientChange?: (next: Partial<ClientData>) => void;
  identity?: KitIdentity;
  onIdentityChange?: (identity: KitIdentity) => void;
  notes?: string;
  onNotesChange?: (notes: string) => void;
  /** Navigates back to the box step, preserving state. */
  onEditBox?: () => void;
  /** Navega ao passo onde a pendência do checklist é corrigida. */
  onFixIssue?: (target: KitValidationTarget) => void;
  /** Troca uma linha que saiu do catálogo. */
  onReplaceLine?: (line: { isBox: boolean; lineId: string }) => void;
  onRemoveItem?: (lineId: string) => void;
  onSaveDraft?: () => void;
  isSavingDraft?: boolean;
  priceRefresh?: KitPriceRefresh;
}

export function shouldRenderKitStockForecast(status: KitStockStatus): boolean {
  return status === 'available' || status === 'unavailable';
}

export function KitSummary({
  kitState,
  kitQuantity,
  kitName,
  onKitNameChange,
  onKitQuantityChange,
  onAddToQuote,
  onExportPDF,
  isAddingToQuote,
  currentKitId,
  quoteClient = {},
  onQuoteClientChange,
  identity,
  onIdentityChange,
  notes = '',
  onNotesChange,
  onEditBox,
  onFixIssue,
  onReplaceLine,
  onRemoveItem,
  onSaveDraft,
  isSavingDraft,
  priceRefresh,
}: KitSummaryProps) {
  const { box, items, personalization } = kitState;
  const { pricesKnown, pricing, discount, discountFor, discountError, finalTotal, finalUnitPrice } =
    useKitFinalPricing(kitState, kitQuantity);
  // A apresentação ao cliente mostra o mesmo investimento do orçamento.
  const presentedState = discount
    ? { ...kitState, totalPrice: kitState.totalPrice - discount.amount }
    : kitState;
  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
  const freightKit = useMemo<FreightKit>(
    () => ({
      box: box ? { id: box.id, name: box.name } : null,
      items: items.map((item) => ({ id: item.id, name: item.name, quantity: item.quantity })),
    }),
    [box, items],
  );
  const freightPlan = useKitFreightPlan(freightKit, kitQuantity);
  // Prazo de produção do kit: o vendedor via isso só depois de gerar o orçamento.
  const leadTimeItems = useMemo<LeadTimeQuoteItemInput[]>(
    () =>
      items.map((item) => {
        const config =
          personalization.items[getKitItemLineId(item)] ?? personalization.items[item.id];
        return {
          productId: item.id,
          quantity: item.quantity * kitQuantity,
          personalizations:
            config?.enabled && config.techniqueId
              ? [
                  {
                    techniqueId: config.techniqueId,
                    locationCode: config.positionCode ?? null,
                    quantity: null,
                  },
                ]
              : [],
        };
      }),
    [items, personalization.items, kitQuantity],
  );
  const leadTimeProductNames = useMemo(() => {
    const names = new Map<string, string>();
    for (const item of items) names.set(item.id, item.name);
    return names;
  }, [items]);
  const personalizedCount =
    (personalization.box.enabled ? 1 : 0) +
    Object.values(personalization.items).filter((p) => p.enabled).length;
  const {
    alerts: stockAlerts,
    stockByProduct,
    hasStockIssues,
    stockStatus,
    stockCheckedAt,
    isRefreshingStock,
    refreshStock,
  } = useKitStockValidation(items, box, kitQuantity);

  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(22rem,1fr)]">
        <section className="space-y-5 print:hidden" aria-label="Identificação e composição do kit">
          <KitIdentificationCard
            kitName={kitName}
            kitQuantity={kitQuantity}
            onKitNameChange={onKitNameChange}
            onKitQuantityChange={onKitQuantityChange}
            identity={identity}
            onIdentityChange={onIdentityChange}
          />
          {onQuoteClientChange && (
            <ClientPicker value={quoteClient} onChange={onQuoteClientChange} />
          )}
          <KitCompositionCard
            kitState={kitState}
            kitQuantity={kitQuantity}
            stockByProduct={stockByProduct}
            onEditBox={onEditBox}
            onEditItems={onFixIssue && (() => onFixIssue('items'))}
            onReplaceItem={onReplaceLine && ((lineId) => onReplaceLine({ isBox: false, lineId }))}
            onRemoveItem={onRemoveItem}
          />
          {onNotesChange && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Observação interna</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1">
                <Textarea
                  value={notes}
                  maxLength={NOTES_MAX_LENGTH}
                  aria-label="Observação interna"
                  placeholder="Recado para a equipe: não sai na proposta do cliente."
                  onChange={(e) => onNotesChange(e.target.value.slice(0, NOTES_MAX_LENGTH))}
                />
                <p className="text-right text-xs text-muted-foreground">
                  {notes.length}/{NOTES_MAX_LENGTH}
                </p>
              </CardContent>
            </Card>
          )}
          <KitConflictAlerts kitState={kitState} />
          <DiscontinuedItemsAlert items={items} box={kitState.box} onReplace={onReplaceLine} />
          <KitStockCheckedAt
            checkedAt={stockCheckedAt}
            isRefreshing={isRefreshingStock}
            onRefresh={refreshStock}
          />

          {stockStatus === 'checking' && (
            <Card className="border-warning bg-warning/5" aria-live="polite">
              <CardContent className="pt-6">
                <h4 className="mb-1 flex items-center gap-2 font-medium text-warning">
                  <AlertTriangle className="h-4 w-4" /> Verificando estoque
                </h4>
                <p className="text-sm text-muted-foreground">
                  Aguarde a confirmação de disponibilidade antes de criar o orçamento.
                </p>
              </CardContent>
            </Card>
          )}

          {stockStatus === 'unknown' && (
            <Card className="border-destructive bg-destructive/5" role="alert">
              <CardContent className="pt-6">
                <h4 className="mb-1 flex items-center gap-2 font-medium text-destructive">
                  <AlertTriangle className="h-4 w-4" /> Não foi possível validar o estoque
                </h4>
                <p className="text-sm text-muted-foreground">
                  Tente novamente quando a consulta estiver disponível. O orçamento permanece
                  bloqueado para evitar uma promessa comercial sem confirmação.
                </p>
              </CardContent>
            </Card>
          )}

          {stockAlerts.length > 0 && (
            <Card className="border-warning bg-warning/5">
              <CardContent className="pt-6">
                <h4 className="mb-3 flex items-center gap-2 font-medium text-warning">
                  <AlertTriangle className="h-4 w-4" /> Alerta de estoque ({stockAlerts.length})
                </h4>
                <ul className="space-y-2">
                  {stockAlerts.map((alert) => (
                    <li
                      key={alert.stockKey ?? `${alert.lineId ?? alert.itemId}:${alert.sku}`}
                      className="flex items-center justify-between rounded-lg bg-background/50 p-2 text-sm"
                    >
                      <div>
                        <p className="font-medium">
                          {alert.isBox ? '📦 ' : ''}
                          {alert.itemName}
                        </p>
                        <p className="font-mono text-xs text-muted-foreground">{alert.sku}</p>
                      </div>
                      <p className="text-right text-xs text-destructive">
                        {alert.available} / {alert.required} · faltam {alert.deficit}
                      </p>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {shouldRenderKitStockForecast(stockStatus) && (
            <KitStockForecastCard items={items} kitQuantity={kitQuantity} />
          )}
          {!kitState.isValid && (
            <Card className="border-destructive bg-destructive/5">
              <CardContent className="pt-6">
                <h4 className="mb-2 font-medium text-destructive">Pendências</h4>
                <ul className="space-y-1">
                  {kitState.validationErrors.map((error) => (
                    <li key={error} className="flex items-center gap-2 text-sm text-destructive">
                      <span className="h-1 w-1 rounded-full bg-destructive" /> {error}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </section>

        <aside className="space-y-5 xl:sticky xl:top-24" aria-label="Prévia e preços do kit">
          <KitStatsCards
            kitState={kitState}
            totalItems={totalItems}
            itemsCount={items.length}
            personalizedCount={personalizedCount}
          />
          <KitValidationChecklist
            kitState={kitState}
            stockStatus={stockStatus}
            onFixIssue={onFixIssue}
          />
          <KitVisualPreview kitState={kitState} />
          <SimilarKitsWidget currentSkus={items.map((i) => i.sku)} />
          <KitPresentablePreview
            kitState={presentedState}
            kitQuantity={kitQuantity}
            kitName={kitName}
            currentKitId={currentKitId}
            quoteClient={quoteClient}
          />
          <KitPersonalizationPreview kitState={kitState} />
          <KitPricingCard
            kitState={kitState}
            kitQuantity={kitQuantity}
            onKitQuantityChange={onKitQuantityChange}
            priceRefresh={priceRefresh}
            discountFor={discountFor}
            discountError={discountError}
          />
          {pricesKnown && pricing.personalizationPriced && (
            <KitPriceHistoryCard
              kitType={kitState.kitType}
              unitPrice={pricing.unitPrice}
              currentKitId={currentKitId}
            />
          )}
          {/* Sem o preço da gravação, a margem seria simulada sobre um total incompleto. */}
          {pricesKnown && pricing.personalizationPriced && (
            <KitMarginSimulator
              unitPrice={finalUnitPrice}
              totalPrice={finalTotal}
              kitQuantity={kitQuantity}
            />
          )}
          <FreightPlanPanel
            plan={freightPlan.plan}
            isLoading={freightPlan.isLoading}
            error={freightPlan.error?.message ?? null}
            products={freightPlan.products}
            unavailable={freightPlan.unavailable}
            className="bg-card"
          />
          <ProductionLeadTimeCard
            items={leadTimeItems}
            approvedOn={null}
            productNames={leadTimeProductNames}
            deliveryMode="prazo"
            requestedDate={null}
            estimatedDeliveryDays={null}
            onEstimatedDeliveryDaysChange={ignoreEstimatedDeliveryDaysChange}
            readOnly
          />
        </aside>
      </div>

      {/* `<aside>` acima é ocultado inteiro pela regra genérica de impressão
          (header, nav, aside, .fixed { display: none }), então a impressão
          precisa de uma cópia própria fora dele — invisível na tela
          (`hidden`), visível só no PDF (`print:block`). */}
      <div className="hidden print:block">
        {/* O aviso bloqueante fica dentro da seção print:hidden — sem esta
            cópia, o PDF do cliente mostra preço normal sem indicar que o kit
            não pode ser orçado (estoque não confirmado ou pendência aberta). */}
        {(stockStatus === 'checking' ||
          stockStatus === 'unknown' ||
          stockAlerts.length > 0 ||
          !kitState.isValid) && (
          <div className="mb-4 rounded-lg border border-destructive bg-destructive/5 p-4 text-destructive print:break-inside-avoid">
            <h4 className="mb-2 flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4" /> Atenção — orçamento não confirmado
            </h4>
            <ul className="space-y-1 text-sm">
              {stockStatus === 'checking' && (
                <li>Estoque ainda em verificação — disponibilidade não confirmada.</li>
              )}
              {stockStatus === 'unknown' && (
                <li>Não foi possível validar o estoque para este kit.</li>
              )}
              {stockAlerts.map((alert) => (
                <li key={alert.stockKey ?? `${alert.lineId ?? alert.itemId}:${alert.sku}`}>
                  {alert.itemName}: disponível {alert.available} de {alert.required} (faltam{' '}
                  {alert.deficit})
                </li>
              ))}
              {kitState.validationErrors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </div>
        )}
        <KitPresentablePreview
          kitState={presentedState}
          kitQuantity={kitQuantity}
          kitName={kitName}
          currentKitId={currentKitId}
          quoteClient={quoteClient}
          eagerImages
        />
      </div>

      <div className="print:hidden">
        <KitActionsBar
          isValid={kitState.isValid && pricesKnown}
          pricesKnown={pricesKnown}
          isAddingToQuote={isAddingToQuote}
          hasStockIssues={hasStockIssues}
          stockStatus={stockStatus}
          kitName={kitName}
          kitTag={kitState.identity?.tag}
          kitQuantity={kitQuantity}
          unitPrice={finalUnitPrice}
          total={finalTotal}
          items={items}
          onAddToQuote={onAddToQuote}
          onExportPDF={
            onExportPDF ? () => onExportPDF({ freightPlan: freightPlan.plan, discount }) : undefined
          }
          onSaveDraft={onSaveDraft}
          isSavingDraft={isSavingDraft}
          isFreightLoading={freightPlan.isLoading}
        />
      </div>
    </div>
  );
}
