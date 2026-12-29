import { hasKnownKitPrices } from '@/lib/kit-builder/pricing-availability';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { useKitBuilderPageState } from '@/hooks/kit-builder';
import { useKitItemReplaceTarget } from '@/hooks/kit-builder/useKitItemReplaceTarget';
import { useKitUnloadBackupRestore } from '@/hooks/kit-builder/useKitUnloadBackupRestore';
import { useKitStepUrl } from '@/hooks/kit-builder/useKitStepUrl';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  WizardSteps,
  BoxSelector,
  ItemSelector,
  PersonalizationConfig,
  KitMakerLanding,
  KitSummary,
} from '@/components/kit-builder';
import { KitBuilderHeader } from '@/components/kit-builder/KitBuilderHeader';
import { KitSaveAnnouncer } from '@/components/kit-builder/KitSaveAnnouncer';
import { KitHeroPricingCard } from '@/components/kit-builder/KitHeroPricingCard';
import { KitShortcutsDialog } from '@/components/kit-builder/KitShortcutsDialog';
import { KitMobileSummaryBar } from '@/components/kit-builder/KitMobileSummaryBar';
import { KitOnboardingTour } from '@/components/kit-builder/KitOnboardingTour';
import { useKitMakerGuide } from '@/components/kit-builder/KitMakerGuideHost';
import { useKitBoxSwapConfirm } from '@/components/kit-builder/KitBoxSwapConfirm';
import { useKitItemSwapConfirm } from '@/components/kit-builder/KitItemSwapConfirm';
import { SimilarKitsWidget } from '@/components/kit-builder/SimilarKitsWidget';
import { useKitWizardShortcuts } from '@/hooks/kit-builder/useKitWizardShortcuts';
import { getStepBlockReason } from '@/hooks/kit-builder/wizard-navigation';
import { useKitUrlCleanup } from '@/hooks/kit-builder/useKitStepUrl';
import { KitFavoritesProvider } from '@/components/kit-builder/KitFavorites';
import { KitReviewButton } from '@/components/kit-builder/KitReviewButton';
import { KitTemplates } from '@/components/kit-builder/KitTemplates';
import { exportKitPdf, type KitPdfExtras } from '@/utils/kitPdfGenerator';
import { getKitItemLineId } from '@/lib/kit-builder';
import { announceReplacementPrice } from '@/pages/kit-builder/announceReplacementPrice';

const KitIsometricPreview = lazy(() =>
  import('@/components/kit-builder/KitIsometricPreview').then((m) => ({
    default: m.KitIsometricPreview,
  })),
);

export default function KitBuilderPage() {
  const { state, actions, meta } = useKitBuilderPageState();
  const { handleSaveKit, redo, undo } = actions;
  const boxSwap = useKitBoxSwapConfirm(state.kitState, actions.selectBox);
  const [tourOpen, setTourOpen] = useState(false);
  const { openGuide, guideDialog } = useKitMakerGuide();

  const isSummary = state.wizardState.currentStep === 'summary';
  const usesFullWorkspace = ['items', 'personalization', 'summary'].includes(
    state.wizardState.currentStep,
  );
  const { replaceTarget, setReplaceItemTarget } = useKitItemReplaceTarget(
    state.kitState.items,
    state.wizardState.currentStep,
  );
  const itemSwap = useKitItemSwapConfirm(state.kitState, (oldItemId, newItem) => {
    const previous = state.kitState.items.find((item) => getKitItemLineId(item) === oldItemId);
    const result = actions.replaceItem(oldItemId, newItem);
    setReplaceItemTarget(null);
    if (result.fits) announceReplacementPrice(previous, newItem);
    actions.goToStep('personalization');
    return result;
  });

  const clearKitUrl = useKitUrlCleanup();
  const { setReplaceLineId } = actions;
  const replaceLineId = replaceTarget?.itemId ?? null;
  useEffect(() => {
    setReplaceLineId?.(replaceLineId);
  }, [replaceLineId, setReplaceLineId]);
  const savedKitId = state.currentKitId ?? state.autoSavedKitId;

  const blockReason = state.wizardState.canProceed
    ? null
    : getStepBlockReason(state.wizardState.currentStep, state.kitState);

  // Mesmo card de preço na coluna lateral e na barra mobile.
  const heroPricing = (
    <KitHeroPricingCard
      pricesKnown={hasKnownKitPrices(state.kitState)}
      unitPrice={meta.pricing.unitPrice}
      total={meta.pricing.total}
      kitQuantity={state.kitQuantity}
      isValid={state.kitState.isValid}
      hasContent={!!state.kitState.box || state.kitState.items.length > 0}
      kitType={state.kitState.kitType}
    />
  );

  const handleExportPDF = (extras?: KitPdfExtras) => {
    // Só os nomes seguem para o PDF.
    const { client_company, client_name } = state.quoteClient ?? {};
    exportKitPdf({
      kitState: state.kitState,
      kitQuantity: state.kitQuantity,
      ...(client_company || client_name ? { client: { client_company, client_name } } : {}),
      ...extras,
    });
  };

  useKitUnloadBackupRestore(state, actions);
  useKitStepUrl({
    enabled: !state.isLanding && !state.isHydrating && !state.hydrationError,
    currentStep: state.wizardState.currentStep,
    completedSteps: state.wizardState.completedSteps,
    flow: state.wizardState.flow,
    canProceed: state.wizardState.canProceed,
    goToStep: actions.goToStep,
    nextStep: actions.nextStep,
  });

  useKitWizardShortcuts({
    enabled: !state.isLanding && !state.isHydrating && !state.hydrationError,
    canProceed: state.wizardState.canProceed,
    currentStep: state.wizardState.currentStep,
    completedSteps: state.wizardState.completedSteps,
    flow: state.wizardState.flow,
    onPrev: actions.prevStep,
    onNext: actions.nextStep,
    onJump: actions.goToStep,
  });

  useEffect(() => {
    const handleEditorShortcut = (event: KeyboardEvent) => {
      if (state.isLanding || state.isHydrating || state.hydrationError) return;
      if (!event.metaKey && !event.ctrlKey) return;
      const key = event.key.toLowerCase();
      const target = event.target as HTMLElement | null;
      const isTextEntry =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable;
      if (isTextEntry && key !== 's') return;
      if (key === 's') {
        event.preventDefault();
        void handleSaveKit();
      } else if (key === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (key === 'y') {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', handleEditorShortcut);
    return () => window.removeEventListener('keydown', handleEditorShortcut);
  }, [handleSaveKit, redo, state.isLanding, state.isHydrating, state.hydrationError, undo]);

  if (state.isHydrating) {
    return (
      <div
        data-testid="kit-builder-container"
        role="status"
        className="flex min-h-[50vh] items-center justify-center gap-2"
      >
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Carregando kit salvo...
      </div>
    );
  }

  return (
    <div
      data-testid="kit-builder-container"
      className="relative min-h-screen"
      style={{
        background: `
            radial-gradient(ellipse 80% 50% at 50% -20%, hsl(var(--primary) / 0.08), transparent),
            radial-gradient(ellipse 60% 40% at 100% 100%, hsl(var(--primary) / 0.04), transparent),
            hsl(var(--background))
          `,
      }}
    >
      <PageSEO
        title="Kit Maker"
        description="Monte kits personalizados."
        path="/kit-builder"
        noIndex
      />
      {!state.isLanding && <KitShortcutsDialog />}
      {boxSwap.confirmDialog}
      {itemSwap.confirmDialog}
      <KitOnboardingTour open={tourOpen} onOpenChange={setTourOpen} />
      {guideDialog}

      {state.isLanding ? (
        <KitMakerLanding
          onStart={actions.startFlow}
          occasion={state.occasion}
          onOccasionChange={actions.selectOccasion}
          aiCatalogItems={state.allAvailableItems}
          aiCatalogBoxes={state.allAvailableBoxes}
          onOpenTutorial={() => openGuide('paths')}
          onRequestCatalog={actions.requestCatalog}
          isLoadingCatalog={state.isLoadingItems || state.isLoadingBoxes}
          onApplyAISuggestion={(suggestion, composition, requestedQuantity) => {
            actions.startFlow('items-first', 'ai');
            actions.applyAISuggestion(suggestion, composition, requestedQuantity);
          }}
        />
      ) : (
        <>
          {state.hydrationError && (
            <div
              role="alert"
              className="container my-4 rounded-lg border border-destructive/30 bg-destructive/5 p-4"
            >
              <p className="font-semibold">Não foi possível carregar este rascunho</p>
              <p className="mt-1 text-sm">{state.hydrationError}</p>
              <Link
                to="/meus-kits"
                className="mt-2 inline-block text-sm font-semibold text-primary underline"
              >
                Voltar à biblioteca de kits
              </Link>
            </div>
          )}
          {state.quantityNeedsConfirmation && (
            <div
              role="alert"
              className="container my-4 rounded-lg border border-warning/30 bg-warning/5 p-4"
            >
              <p className="text-sm">
                Quantidade não informada: defina a quantidade antes de salvar ou criar orçamento.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => actions.setKitQuantity(state.kitQuantity)}
              >
                Confirmar {state.kitQuantity} kit{state.kitQuantity === 1 ? '' : 's'}
              </Button>
            </div>
          )}
          <KitSaveAnnouncer
            isSaving={meta.isSaving || meta.isAutoSaving}
            lastSavedAt={meta.lastSavedAt}
            autoSaveError={meta.autoSaveError}
            isConflictError={meta.isConflictError}
          />
          <KitBuilderHeader
            kitName={state.kitState.name}
            onKitNameChange={actions.setKitName}
            isValid={state.kitState.isValid}
            isSaving={meta.isSaving}
            isAutoSaving={meta.isAutoSaving}
            lastSavedAt={meta.lastSavedAt}
            autoSaveError={meta.autoSaveError}
            isConflictError={meta.isConflictError}
            onRetryAutoSave={() => {
              void actions.retryAutoSave();
            }}
            hasContent={!!state.kitState.box || state.kitState.items.length > 0}
            isExistingKit={!!(state.currentKitId || state.autoSavedKitId)}
            kitQuantity={state.kitQuantity}
            canUndo={actions.canUndo}
            canRedo={actions.canRedo}
            identity={state.kitState.identity}
            onIdentityChange={actions.setIdentity}
            onSave={actions.handleSaveKit}
            onUndo={actions.undo}
            onRedo={actions.redo}
            onReset={() => {
              actions.resetKit();
              clearKitUrl();
            }}
            onReloadKit={() => {
              if (savedKitId) window.location.assign(`/montar-kit?kit=${savedKitId}`);
            }}
            kitState={state.kitState}
            onAIApply={actions.applyAISuggestion}
            onAIAppend={actions.appendAISuggestion}
            aiCatalogItems={state.allAvailableItems}
            aiCatalogBoxes={state.allAvailableBoxes}
            currentStep={state.wizardState.currentStep}
            templateId={state.templateId}
            flow={state.wizardState.flow}
            onSwitchFlow={actions.switchFlow}
            onOpenGuide={() => openGuide(state.wizardState.currentStep)}
          />

          <div className="border-b bg-card/40 backdrop-blur-sm print:hidden">
            <div className="mx-auto w-full max-w-[1920px] px-3 py-3 sm:px-4 sm:py-4 lg:px-6 xl:px-8">
              <WizardSteps
                currentStep={state.wizardState.currentStep}
                completedSteps={state.wizardState.completedSteps}
                onStepClick={actions.goToStep}
                kitState={state.kitState}
                flow={state.wizardState.flow}
              />
            </div>
          </div>

          <div className="mx-auto w-full max-w-[1920px] animate-fade-in px-3 py-3 sm:px-4 sm:py-4 lg:px-6 xl:px-8">
            {/* Só em kit novo e vazio: nem salvo, nem em edição de modelo. */}
            <KitTemplates
              visible={
                !state.kitState.box &&
                state.kitState.items.length === 0 &&
                !savedKitId &&
                !state.templateId &&
                !state.hydrationError
              }
            />
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className={usesFullWorkspace ? 'lg:col-span-3' : 'lg:col-span-2'}>
                <Card className="overflow-hidden rounded-2xl border-border/60 shadow-sm">
                  <CardContent className="p-6">
                    {state.wizardState.currentStep === 'box' && (
                      <KitFavoritesProvider>
                        <BoxSelector
                          selectedBox={state.kitState.box}
                          kitItems={state.kitState.items}
                          kitName={state.kitState.name}
                          onSelect={boxSwap.handleSelectBox}
                          onClear={actions.clearBox}
                          boxes={state.availableBoxes}
                          allBoxes={state.allAvailableBoxes}
                          isLoading={state.isLoadingBoxes}
                          errorMessage={state.boxError}
                          onRetry={() => {
                            state.refetchBoxes().catch(() => undefined);
                          }}
                          filters={state.boxFilters}
                          onFiltersChange={
                            state.setBoxFilters as (f: typeof state.boxFilters) => void
                          }
                          onEditItems={() => actions.goToStep('items')}
                          onOpenGuide={() => openGuide('box')}
                        />
                      </KitFavoritesProvider>
                    )}
                    {state.wizardState.currentStep === 'items' && (
                      <KitFavoritesProvider>
                        <ItemSelector
                          selectedItems={state.kitState.items}
                          onAddItem={actions.addItem}
                          onRemoveItem={actions.removeItem}
                          onUpdateQuantity={actions.updateItemQuantity}
                          onUpdateVariant={actions.updateItemVariant}
                          onReorder={actions.reorderItems}
                          items={state.availableItems}
                          catalogItems={state.allAvailableItems}
                          isLoading={state.isLoadingItems}
                          errorMessage={state.itemError}
                          onRetry={() => {
                            state.refetchItems().catch(() => undefined);
                          }}
                          filters={state.itemFilters}
                          onFiltersChange={
                            state.setItemFilters as (f: typeof state.itemFilters) => void
                          }
                          onClearAll={actions.clearItems}
                          boxSelected={!!state.kitState.box}
                          totalCount={state.allAvailableItems.length}
                          flow={state.wizardState.flow}
                          kitQuantity={state.kitQuantity}
                          volumeUsagePercent={state.kitState.volumeUsagePercent}
                          onNext={actions.nextStep}
                          canProceed={state.wizardState.canProceed}
                          blockReason={blockReason}
                          replaceTarget={replaceTarget}
                          onReplaceItem={itemSwap.handleReplaceItem}
                        />
                      </KitFavoritesProvider>
                    )}
                    {state.wizardState.currentStep === 'personalization' && (
                      <PersonalizationConfig
                        box={state.kitState.box}
                        items={state.kitState.items}
                        kitQuantity={state.kitQuantity}
                        boxPersonalization={state.kitState.personalization.box}
                        itemPersonalizations={state.kitState.personalization.items}
                        onBoxPersonalizationChange={actions.setBoxPersonalization}
                        onItemPersonalizationChange={actions.setItemPersonalization}
                        onEditItems={() => actions.goToStep('items')}
                        onReplaceItem={(itemId) => {
                          setReplaceItemTarget(itemId);
                          actions.goToStep('items');
                        }}
                        onOpenGuide={() => openGuide('personalization')}
                      />
                    )}
                    {state.wizardState.currentStep === 'summary' && (
                      <KitSummary
                        kitState={state.kitState}
                        kitQuantity={state.kitQuantity}
                        kitName={state.kitState.name}
                        onKitNameChange={actions.setKitName}
                        onKitQuantityChange={actions.setKitQuantity}
                        onExportPDF={handleExportPDF}
                        onAddToQuote={() => {
                          void actions.handleAddToQuote(
                            state.kitState,
                            state.kitQuantity,
                            state.quoteClient,
                            state.currentKitId,
                          );
                        }}
                        isAddingToQuote={meta.isCreatingQuote}
                        currentKitId={state.currentKitId}
                        quoteClient={state.quoteClient}
                        onQuoteClientChange={state.setQuoteClient}
                        identity={state.kitState.identity}
                        onIdentityChange={actions.setIdentity}
                        notes={state.kitState.notes}
                        onNotesChange={actions.setNotes}
                        onEditBox={() => actions.goToStep('box')}
                        onFixIssue={actions.goToStep}
                        onRemoveItem={actions.removeItem}
                        onReplaceLine={({ isBox, lineId }) => {
                          if (!isBox) setReplaceItemTarget(lineId);
                          actions.goToStep(isBox ? 'box' : 'items');
                        }}
                        onSaveDraft={actions.handleSaveKit}
                        isSavingDraft={meta.isSaving}
                        priceRefresh={meta.priceRefresh}
                      />
                    )}

                    {!isSummary && (
                      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t pt-4">
                        <Button variant="outline" onClick={actions.prevStep}>
                          Voltar
                        </Button>
                        {blockReason && (
                          <p id="wizard-next-reason" className="ml-auto text-sm text-muted-foreground">
                            {blockReason}
                          </p>
                        )}
                        <Button
                          data-testid="wizard-next"
                          aria-describedby={blockReason ? 'wizard-next-reason' : undefined}
                          onClick={actions.nextStep}
                          disabled={!state.wizardState.canProceed}
                        >
                          {state.wizardState.currentStep === 'personalization'
                            ? 'Revisar kit'
                            : 'Continuar'}
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {!usesFullWorkspace && (
                <div className="space-y-6 lg:col-span-1">
                  {heroPricing}
                  <SimilarKitsWidget
                    currentSkus={state.kitState.items.map((it) => it.sku).filter(Boolean)}
                    excludeId={state.currentKitId ?? undefined}
                  />
                  <Suspense
                    fallback={<div className="aspect-square animate-pulse rounded-2xl bg-muted" />}
                  >
                    <KitIsometricPreview kitState={state.kitState} />
                  </Suspense>
                </div>
              )}
            </div>
          </div>
          <KitMobileSummaryBar kitState={state.kitState} kitQuantity={state.kitQuantity}>
            {heroPricing}
            <KitReviewButton
              flow={state.wizardState.flow}
              kitState={state.kitState}
              onOpen={() => actions.goToStep('summary')}
            />
          </KitMobileSummaryBar>
        </>
      )}
    </div>
  );
}
