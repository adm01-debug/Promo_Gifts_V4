/** Linha de contexto do cabeçalho: etapa atual, percurso e guia. */
import { useState } from 'react';
import { ArrowLeftRight, HelpCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { getWizardSteps } from '@/hooks/kit-builder/wizard-navigation';
import type { KitBuilderFlow, KitBuilderStep } from '@/lib/kit-builder/types';

const STEP_TITLES: Record<KitBuilderStep, string> = {
  box: 'Escolha a caixa do kit',
  items: 'Monte os itens do kit',
  personalization: 'Personalize as peças',
  summary: 'Revise o kit',
};

const FLOW_LABELS: Record<KitBuilderFlow, string> = {
  'items-first': 'Fluxo 1 · Começar pelos itens',
  'box-first': 'Fluxo 2 · Começar pela caixa',
};

interface KitHeaderContextProps {
  currentStep: KitBuilderStep;
  flow?: KitBuilderFlow;
  onSwitchFlow?: (flow: KitBuilderFlow) => void;
  onOpenGuide?: () => void;
}

export function KitHeaderContext({
  currentStep,
  flow,
  onSwitchFlow,
  onOpenGuide,
}: KitHeaderContextProps) {
  const [confirming, setConfirming] = useState(false);
  const steps = getWizardSteps(flow ?? 'box-first');
  const nextFlow: KitBuilderFlow = flow === 'items-first' ? 'box-first' : 'items-first';

  return (
    <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
      <h1 className="text-sm font-semibold">
        <span className="font-normal text-muted-foreground">
          Etapa {steps.indexOf(currentStep) + 1} de {steps.length}:{' '}
        </span>
        {STEP_TITLES[currentStep]}
      </h1>
      {/* Na etapa de itens o selo do percurso já aparece junto do catálogo. */}
      {flow && currentStep !== 'items' && (
        <Badge variant="outline" className="text-xs font-normal text-muted-foreground">
          {FLOW_LABELS[flow]}
        </Badge>
      )}
      <div className="ml-auto flex items-center gap-1">
        {flow && onSwitchFlow && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 px-2 text-xs"
            onClick={() => setConfirming(true)}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" /> Trocar percurso
          </Button>
        )}
        {onOpenGuide && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 px-2 text-xs"
            onClick={onOpenGuide}
          >
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" /> Guia
          </Button>
        )}
      </div>
      {onSwitchFlow && (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={
            nextFlow === 'items-first' ? 'Começar pelos itens?' : 'Começar pela caixa?'
          }
          description="A caixa, os itens e a personalização continuam no kit. Muda só a ordem das etapas."
          confirmLabel="Trocar percurso"
          cancelLabel="Cancelar"
          onConfirm={() => {
            setConfirming(false);
            onSwitchFlow(nextFlow);
          }}
          testId="kit-flow-switch-confirm"
        />
      )}
    </div>
  );
}
