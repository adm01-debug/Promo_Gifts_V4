import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useSimulatorWizard } from '@/hooks/simulator/useSimulatorWizard';
import type { EngravingLocation } from '@/types/domain/simulator-wizard';

const posicoes = vi.fn();
const fotos = vi.fn();
// O hook real fica tipado; a fábrica do mock devolve só o que o passo lê.
const wizardFake = vi.hoisted(() => ({ atual: {} }));
vi.mock('@/hooks/simulator/useSimulatorWizard', () => ({
  useSimulatorWizard: () => wizardFake.atual,
}));
vi.mock('@/hooks/products/useProductPrintPositions', () => ({
  useProductPrintPositions: (...a: unknown[]) => posicoes(...a),
}));
vi.mock('@/hooks/products/usePrintPositionPhotos', async (importOriginal) => {
  const real = await importOriginal<Record<string, unknown>>();
  return { ...real, usePrintPositionPhotos: (...a: unknown[]) => fotos(...a) };
});

import { StepLocation } from '../StepLocation';

const local = (code: string, name: string): EngravingLocation => ({
  id: code,
  componentId: code,
  componentCode: code,
  componentName: name,
  locationCode: code,
  locationName: name,
  maxWidthCm: 5,
  maxHeightCm: 2,
  maxAreaCm2: null,
  areaImageUrl: null,
  isFromGroup: false,
  availableTechniques: [],
});
const posicao = (id: string, loc: string, arquivo: string) => ({
  id,
  rotulo: `Bolsa - ${loc}`,
  componente: 'Bolsa',
  local: loc,
  areaLabel: null,
  tecnicas: [{ nome: 'Laser', maxCores: null }],
  arquivosArea: [arquivo],
});

function Passo() {
  return <StepLocation wizard={useSimulatorWizard()} />;
}

function renderStep(variantId?: string | null) {
  wizardFake.atual = {
    availableLocationsFiltered: [local('LADO-A', 'Lado A'), local('MANGA-D', 'Manga Direita')],
    selectedLocation: null,
    locationsLoading: false,
    personalizations: [],
    selectedProduct: { id: 'p1', name: 'Bolsa', sku: '92717', price: 10, variantId },
    canProceed: false,
    selectLocation: vi.fn(),
    setStep: vi.fn(),
    previousStep: vi.fn(),
    nextStep: vi.fn(),
  };
  return render(<Passo />);
}

describe('StepLocation — foto da área de gravação do local', () => {
  beforeEach(() => {
    posicoes.mockReturnValue({ data: [posicao('a', 'Frente', '92717_1_1_1.png')] });
    fotos.mockReturnValue({
      data: {
        photos: [
          { filename: '92717_103_1_1_1.png', url: 'https://cdn/103-frente' },
          { filename: '92717_112_1_1_1.png', url: 'https://cdn/112-frente' },
        ],
        colorCodeByVariant: { 'v-112': '112', 'v-999': '999' },
      },
    });
  });

  it('mostra a foto na cor da variação escolhida, sem a nota de outra cor', () => {
    renderStep('v-112');
    const img = screen.getByRole('img', { name: 'Área de gravação — Lado A' });
    expect(img).toHaveAttribute('src', 'https://cdn/112-frente');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(screen.queryByText(/Foto de outra cor/)).toBeNull();
    expect(posicoes).toHaveBeenCalledWith('p1');
    expect(fotos).toHaveBeenCalledWith('p1', true);
  });

  it('local sem regra de de-para não mostra foto', () => {
    renderStep('v-112');
    expect(screen.queryByRole('img', { name: 'Área de gravação — Manga Direita' })).toBeNull();
  });

  it('sem foto da cor escolhida, usa outra cor e avisa', () => {
    renderStep('v-999');
    expect(screen.getByRole('img', { name: 'Área de gravação — Lado A' })).toHaveAttribute(
      'src',
      'https://cdn/103-frente',
    );
    expect(screen.getByText(/Foto de outra cor do produto/)).toBeInTheDocument();
  });

  it('sem variação escolhida, usa qualquer cor e avisa', () => {
    renderStep();
    expect(screen.getByRole('img', { name: 'Área de gravação — Lado A' })).toBeInTheDocument();
    expect(screen.getByText(/Foto de outra cor do produto/)).toBeInTheDocument();
  });

  it('sem fotos do fornecedor, os locais aparecem sem imagem', () => {
    posicoes.mockReturnValue({ data: [] });
    fotos.mockReturnValue({ data: undefined });
    renderStep('v-112');
    expect(screen.getByText('Lado A', { selector: 'h4' })).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
    expect(fotos).toHaveBeenCalledWith('p1', false);
  });
});
