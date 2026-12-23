/**
 * MockupConfigPanel.templatePreview.test.tsx
 *
 * Contrato: quando há mais de uma área de personalização configurada, o passo
 * "Áreas de Personalização" mostra um resumo visual (TemplatePreview) com a
 * posição de cada uma, além da lista de cards do MultiAreaManager.
 *
 * `TemplatePreview.tsx` existia no repo sem nenhum consumidor (órfão, varredura
 * #5534/2026-12-22) — este teste prova que ele passou a ser usado de verdade.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('../MockupClientSelector', () => ({
  MockupClientSelector: () => <div data-testid="stub-client-selector" />,
}));
vi.mock('../MockupProductSelector', () => ({
  MockupProductSelector: () => <div data-testid="stub-product-selector" />,
}));
vi.mock('../MultiAreaManager', () => ({
  MultiAreaManager: () => <div data-testid="stub-multi-area" />,
}));
vi.mock('../ArtFileUpload', () => ({
  ArtFileUpload: () => <div data-testid="stub-art-upload" />,
}));
vi.mock('../TechniqueTooltip', () => ({
  TechniqueTooltip: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));

import { TooltipProvider } from '@/components/ui/tooltip';
import { MockupConfigPanel } from '../MockupConfigPanel';
import type { PersonalizationArea } from '../MultiAreaManager';

function area(id: string, name: string): PersonalizationArea {
  return {
    id,
    name,
    positionX: 50,
    positionY: 50,
    logoWidth: 10,
    logoHeight: 10,
    logoPreview: null,
  };
}

function renderPanel(personalizationAreas: PersonalizationArea[]) {
  return render(
    <TooltipProvider>
      <MockupConfigPanel
        techniques={[]}
        filteredTechniques={[]}
        productSelection={null}
        selectedTechnique={null}
        selectedClient={null}
        isLoadingData={false}
        personalizationAreas={personalizationAreas}
        onProductSelect={() => {}}
        onTechniqueSelect={() => {}}
        onClientSelect={() => {}}
        onReset={() => {}}
        activeAreaId={null}
        onAreasChange={() => {}}
        onActiveAreaChange={() => {}}
        onLogoUpload={() => Promise.resolve(true)}
        productLocations={null}
        logoColorAnalysis={{
          colors: [],
          isAnalyzing: false,
          error: null,
          updatePantone: () => {},
        }}
        artAttachments={[]}
        onArtAttachmentsChange={() => {}}
      />
    </TooltipProvider>,
  );
}

describe('MockupConfigPanel — resumo visual das áreas (TemplatePreview)', () => {
  it('2+ áreas: mostra o mini-mapa de posição', () => {
    renderPanel([area('a1', 'Frente'), area('a2', 'Costas')]);

    expect(screen.getByRole('img', { name: /2 áreas de personalização/i })).toBeInTheDocument();
  });

  it('1 área só: não mostra o mini-mapa (MultiAreaManager já cobre o caso)', () => {
    renderPanel([area('a1', 'Frente')]);

    expect(screen.queryByRole('img', { name: /de personalização/i })).not.toBeInTheDocument();
  });

  it('nenhuma área: não mostra o mini-mapa', () => {
    renderPanel([]);

    expect(screen.queryByRole('img', { name: /de personalização/i })).not.toBeInTheDocument();
  });
});
