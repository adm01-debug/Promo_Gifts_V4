import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { KitBuilderHeader } from '../KitBuilderHeader';

vi.mock('react-router-dom', () => ({
  Link: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/kit-builder' }),
}));

vi.mock('@/hooks/auth', () => ({
  useRBAC: () => ({ isAdmin: false, hasPermission: () => true }),
}));

// Radix Tooltip exige o Provider acima do Root; o header usa varios itens sem
// provider proprio, entao o teste injeta um provider com o mesmo contrato.
vi.mock('@/components/ui/tooltip', () => {
  const passthrough = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
  return {
    TooltipProvider: passthrough,
    Tooltip: passthrough,
    TooltipTrigger: passthrough,
    TooltipContent: passthrough,
  };
});

vi.mock('@/hooks/kit-builder/useTemplateSnapshot', () => ({
  useTemplateSnapshot: () => ({ saveAsTemplate: vi.fn(), isSavingTemplate: false }),
}));

function renderHeader(overrides: Record<string, unknown> = {}) {
  const onRetryAutoSave = vi.fn();
  render(
    <KitBuilderHeader
      kitName="Kit do cliente"
      onKitNameChange={vi.fn()}
      isValid={false}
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
      aiCatalogItems={[]}
      aiCatalogBoxes={[]}
      onAIApply={vi.fn()}
      kitState={{} as never}
      kitQuantity={1}
      onRetryAutoSave={onRetryAutoSave}
      {...overrides}
    />,
  );
  return { onRetryAutoSave };
}

describe('KitBuilderHeader ? L31 conflito de edi??o', () => {
  it('mostra o banner de erro gen?rico quando n?o ? conflito', () => {
    renderHeader({ autoSaveError: 'Falha de rede' });
    expect(screen.getByTestId('kit-autosave-error-banner')).toBeTruthy();
    expect(screen.queryByTestId('kit-autosave-conflict-banner')).toBeNull();
  });

  it('troca o r?tulo para conflito de edi??o quando o banco recusa a revis?o', () => {
    renderHeader({ autoSaveError: 'Conflito de serializa??o', isConflictError: true });
    const banner = screen.getByTestId('kit-autosave-conflict-banner');
    expect(banner.textContent).toMatch(/Conflito de edi/i);
    // O usu?rio precisa entender que outra pessoa salvou o kit, n?o que a rede falhou.
    expect(banner.getAttribute('title')).toMatch(/Outro usu/i);
  });

  it('o botão de conflito recarrega o kit em vez de reenviar a mesma revisão', () => {
    const onReloadKit = vi.fn();
    const { onRetryAutoSave } = renderHeader({
      autoSaveError: 'Conflito de serialização',
      isConflictError: true,
      onReloadKit,
    });
    screen.getByTestId('kit-autosave-conflict-banner').click();
    expect(onReloadKit).toHaveBeenCalledTimes(1);
    expect(onRetryAutoSave).not.toHaveBeenCalled();
  });

  it('n?o mostra banner nenhum quando o autosave est? saud?vel', () => {
    renderHeader();
    expect(screen.queryByTestId('kit-autosave-error-banner')).toBeNull();
    expect(screen.queryByTestId('kit-autosave-conflict-banner')).toBeNull();
  });
});