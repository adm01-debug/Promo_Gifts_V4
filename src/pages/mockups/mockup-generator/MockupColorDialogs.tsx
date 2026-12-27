import type { ComponentProps } from 'react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { TechniqueColorConfigDialog } from '@/components/mockup/TechniqueColorConfigDialog';

type ConfigDialogProps = ComponentProps<typeof TechniqueColorConfigDialog>;

interface MockupColorDialogsProps extends Omit<
  ConfigDialogProps,
  'maxColors' | 'techniqueCode' | 'techniqueName'
> {
  technique: { name: string; code?: string | null; maxColors?: number | null } | null;
  colorLimit: { open: boolean; answer: (proceed: boolean) => void };
}

/** Escolha de cores da técnica e aviso de arte acima do limite de cores. */
export function MockupColorDialogs({ technique, colorLimit, ...config }: MockupColorDialogsProps) {
  const name = technique?.name ?? '';
  const max = technique?.maxColors ?? null;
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
        title="A arte tem cores demais para esta técnica"
        description={`${name} imprime até ${max} ${max === 1 ? 'cor' : 'cores'}, e a arte tem ${config.detectedColors.length}. O mockup pode mostrar algo que a gravação não reproduz.`}
        confirmText="Gerar mesmo assim"
        cancelText="Voltar e ajustar"
        variant="warning"
      />
    </>
  );
}
