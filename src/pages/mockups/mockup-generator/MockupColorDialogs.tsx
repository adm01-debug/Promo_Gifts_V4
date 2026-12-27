import type { ComponentProps } from 'react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { TechniqueColorConfigDialog } from '@/components/mockup/TechniqueColorConfigDialog';

type ConfigDialogProps = ComponentProps<typeof TechniqueColorConfigDialog>;

interface MockupColorDialogsProps extends Omit<
  ConfigDialogProps,
  'maxColors' | 'techniqueCode' | 'techniqueName'
> {
  technique: { name: string; code?: string | null; maxColors?: number | null } | null;
  colorLimit: {
    open: boolean;
    answer: (proceed: boolean) => void;
    colorExceeded: boolean;
    sizeWarnings: string[];
  };
}

/** Escolha de cores da técnica e aviso de arte acima do limite de cores ou de medida. */
export function MockupColorDialogs({ technique, colorLimit, ...config }: MockupColorDialogsProps) {
  const name = technique?.name ?? '';
  const max = technique?.maxColors ?? null;
  const { colorExceeded, sizeWarnings } = colorLimit;
  const colorReason = colorExceeded
    ? `${name} imprime até ${max} ${max === 1 ? 'cor' : 'cores'}, e a arte tem ${config.detectedColors.length}.`
    : null;
  const title = !sizeWarnings.length
    ? 'A arte tem cores demais para esta técnica'
    : colorExceeded
      ? 'A arte passa dos limites desta técnica'
      : 'O logo está maior que o limite';
  const reasons = [colorReason, ...sizeWarnings].filter(Boolean).join(' ');
  return (
    <>
      <TechniqueColorConfigDialog
        {...config}
        techniqueName={name}
        techniqueCode={technique?.code}
        maxColors={max}
      />
      <ConfirmDialog
        open={colorLimit.open}
        onOpenChange={(open) => {
          if (!open) colorLimit.answer(false);
        }}
        onConfirm={() => colorLimit.answer(true)}
        title={title}
        description={`${reasons} O mockup pode mostrar algo que a gravação não reproduz.`}
        confirmText="Gerar mesmo assim"
        cancelText="Voltar e ajustar"
        variant="warning"
      />
    </>
  );
}
