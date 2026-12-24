/**
 * Contrato do PackagingModal: ele e a unica porta das duas secoes de embalagem,
 * e a consulta so acontece com o modal aberto.
 *
 * Este arquivo cobria o componente `PackagingSummarySections` (hook unico
 * `useProductPackagingSummary`). O modal passou a montar `IncludedPackagingsSection`
 * + `CompatiblePackagingsList` (PackagingModal.tsx:196,198), cada um com o seu
 * proprio hook, e o teste ficou para tras: mockava um hook que o modal nao chama
 * mais e procurava textos que ele nao renderiza mais.
 *
 * O conteudo das secoes (selos, folga, ajuste, preco oculto para vendedor, vazio,
 * carregando, erro com nova tentativa) ja tem cobertura dedicada em
 * `IncludedPackagingsSection.test.tsx` e `CompatiblePackagingsList.test.tsx`.
 * Aqui fica o que so o modal decide: quais secoes monta, com que productId e
 * com `enabled` seguindo `isOpen`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createElement } from 'react';

const mocks = vi.hoisted(() => ({
  included: [] as { productId: string; enabled: boolean }[],
  compatible: [] as { productId: string; enabled: boolean }[],
}));

vi.mock('@/components/products/IncludedPackagingsSection', () => ({
  IncludedPackagingsSection: (props: { productId: string; enabled: boolean }) => {
    mocks.included.push(props);
    return createElement('div', { 'data-testid': 'embalagem-inclusa-secao' });
  },
}));
vi.mock('@/components/products/CompatiblePackagingsList', () => ({
  CompatiblePackagingsList: (props: { productId: string; enabled: boolean }) => {
    mocks.compatible.push(props);
    return createElement('div', { 'data-testid': 'embalagens-compativeis' });
  },
}));

const { PackagingModal } = await import('@/components/products/PackagingModal');

const BASE = {
  isOpen: true,
  onClose: vi.fn(),
  packingType: null,
  boxImage: null,
  boxWidthMm: null,
  boxHeightMm: null,
  boxLengthMm: null,
  boxWeightKg: null,
  boxQuantity: null,
  boxVolumeCm3: null,
};

function renderModal(props: Record<string, unknown> = {}) {
  return render(createElement(PackagingModal, { ...BASE, productId: 'p1', ...props }));
}

beforeEach(() => {
  mocks.included = [];
  mocks.compatible = [];
});

describe('PackagingModal — secoes de embalagem', () => {
  it('monta as duas secoes com o productId do produto aberto', () => {
    renderModal();
    expect(screen.getByTestId('embalagem-inclusa-secao')).toBeInTheDocument();
    expect(screen.getByTestId('embalagens-compativeis')).toBeInTheDocument();
    expect(mocks.included.map((p) => p.productId)).toContain('p1');
    expect(mocks.compatible.map((p) => p.productId)).toContain('p1');
  });

  it('so consulta com o modal aberto', () => {
    renderModal({ isOpen: false });
    expect(mocks.included.every((p) => !p.enabled)).toBe(true);
    expect(mocks.compatible.every((p) => !p.enabled)).toBe(true);

    mocks.included = [];
    mocks.compatible = [];
    renderModal({ isOpen: true });
    expect(mocks.included.length).toBeGreaterThan(0);
    expect(mocks.compatible.length).toBeGreaterThan(0);
    expect(mocks.included.every((p) => p.enabled)).toBe(true);
    expect(mocks.compatible.every((p) => p.enabled)).toBe(true);
  });

  it('sem productId o modal nao monta secao nenhuma', () => {
    renderModal({ productId: undefined });
    expect(screen.queryByTestId('embalagem-inclusa-secao')).not.toBeInTheDocument();
    expect(screen.queryByTestId('embalagens-compativeis')).not.toBeInTheDocument();
    expect(mocks.included).toHaveLength(0);
    expect(mocks.compatible).toHaveLength(0);
  });
});
