import { render, screen } from '../../test-utils';
import { describe, expect, it, vi } from 'vitest';
import { KitBuilderHeader } from '@/components/kit-builder/KitBuilderHeader';
import type { KitBuilderStep } from '@/lib/kit-builder';

function renderHeader(currentStep: KitBuilderStep, currentKitId?: string) {
  return render(
    <KitBuilderHeader
      kitName="Kit Teste"
      onKitNameChange={vi.fn()}
      isValid
      isSaving={false}
      isAutoSaving={false}
      lastSavedAt={null}
      hasContent
      isExistingKit={false}
      canUndo={false}
      canRedo={false}
      onIdentityChange={vi.fn()}
      onSave={vi.fn()}
      onUndo={vi.fn()}
      onRedo={vi.fn()}
      onReset={vi.fn()}
      onAIApply={vi.fn()}
      aiCatalogItems={[]}
      aiCatalogBoxes={[]}
      currentKitId={currentKitId}
      currentStep={currentStep}
    />,
  );
}

describe('KitBuilderHeader breadcrumb', () => {
  it('renders "Início > Kit Maker > <passo atual>" with links on the first two crumbs', () => {
    renderHeader('box');

    const home = screen.getByRole('link', { name: 'Início' });
    expect(home).toHaveAttribute('href', '/');

    const kitMaker = screen.getByRole('link', { name: 'Kit Maker' });
    expect(kitMaker).toHaveAttribute('href', '/montar-kit');

    const currentCrumb = screen.getByText('Caixa');
    expect(currentCrumb.tagName).not.toBe('A');
  });

  it.each<[KitBuilderStep, string]>([
    ['box', 'Caixa'],
    ['items', 'Itens'],
    ['personalization', 'Personalização'],
    ['summary', 'Resumo'],
  ])('shows the label for step %s', (step, label) => {
    renderHeader(step);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

describe('KitBuilderHeader collaboration entry point', () => {
  it('hides the collaboration button while the kit has no id yet', () => {
    renderHeader('items');
    expect(screen.queryByTestId('kit-collaboration-trigger')).not.toBeInTheDocument();
  });

  it('opens the collaboration dialog for a saved kit', async () => {
    const user = (await import('@testing-library/user-event')).default.setup();
    renderHeader('items', 'kit-123');

    await user.click(screen.getByTestId('kit-collaboration-trigger'));

    expect(await screen.findByTestId('kit-collaboration-dialog')).toBeInTheDocument();
  });

  it('renders the variants manager inside the dialog when kit state is provided', async () => {
    const user = (await import('@testing-library/user-event')).default.setup();
    render(
      <KitBuilderHeader
        kitName="Kit Teste"
        onKitNameChange={vi.fn()}
        isValid
        isSaving={false}
        isAutoSaving={false}
        lastSavedAt={null}
        hasContent
        isExistingKit
        canUndo={false}
        canRedo={false}
        onIdentityChange={vi.fn()}
        onSave={vi.fn()}
        onUndo={vi.fn()}
        onRedo={vi.fn()}
        onReset={vi.fn()}
        onAIApply={vi.fn()}
        aiCatalogItems={[]}
        aiCatalogBoxes={[]}
        kitState={{ items: [], notes: '' } as never}
        kitQuantity={1}
        currentKitId="kit-123"
        currentStep="items"
      />,
    );

    await user.click(screen.getByTestId('kit-collaboration-trigger'));
    expect(await screen.findByText(/Variantes do Kit/i)).toBeInTheDocument();
  });
});
