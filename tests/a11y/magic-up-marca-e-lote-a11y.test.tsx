/** axe (WCAG 2.1 AA) no Brand Kit e na geração em lote do Magic Up, com os componentes reais. */
import { render, screen } from '../test-utils';
import { describe, expect, it, vi } from 'vitest';
import { axe } from './axe-helper';
import { MagicUpBatchGenerationPanel } from '@/components/magic-up/MagicUpBatchGenerationPanel';
import { MagicUpBrandKitPanel } from '@/components/magic-up/MagicUpBrandKitPanel';
import { BATCH_PRESETS, DEFAULT_BRAND_KIT } from '@/pages/magic-up/magicUpStrategy';

describe('Magic Up — marca e lote', () => {
  it('Brand Kit: sem violações e todo campo tem nome próprio, não só o exemplo cinza', async () => {
    const { container } = render(
      <MagicUpBrandKitPanel
        kit={DEFAULT_BRAND_KIT}
        loading={false}
        selectedClientName="Cliente"
        logoPreview={null}
        onUpdate={vi.fn()}
        onUseLogo={vi.fn()}
        onAddCurrentLogo={vi.fn()}
        onSave={vi.fn()}
      />,
    );
    for (const rotulo of [
      'Cor primária',
      'Cor secundária',
      'Tom de voz',
      'Estilo visual',
      'Palavras obrigatórias',
      'Palavras proibidas',
      'Observações da marca',
    ]) {
      expect(screen.getByLabelText(rotulo)).toBeInTheDocument();
    }
    expect(await axe(container)).toHaveNoViolations();
  });

  it('geração em lote com fila e uma variação sem imagem', async () => {
    const fila = BATCH_PRESETS[0]!.variants.map((v, i) => ({
      ...v,
      status: i === 0 ? ('failed' as const) : v.status,
    }));
    const { container } = render(
      <MagicUpBatchGenerationPanel
        queue={fila}
        running={false}
        canGenerate
        onSetQueue={vi.fn()}
        onRunQueue={vi.fn()}
        onClearQueue={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: BATCH_PRESETS[0]!.label })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
