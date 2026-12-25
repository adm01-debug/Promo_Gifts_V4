import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const hook = vi.fn();
const fotosHook = vi.fn();
vi.mock('@/hooks/products/useProductPrintPositions', () => ({
  useProductPrintPositions: (...a: unknown[]) => hook(...a),
}));
vi.mock('@/hooks/products/usePrintPositionPhotos', async (importOriginal) => {
  const real = await importOriginal<Record<string, unknown>>();
  return { ...real, usePrintPositionPhotos: (...a: unknown[]) => fotosHook(...a) };
});

import { SupplierPrintPositions } from '../SupplierPrintPositions';

const posicao = {
  id: 'a',
  rotulo: 'Bolsa - Frente',
  areaLabel: '90 x 90',
  tecnicas: [{ nome: 'Transfer', maxCores: null }],
  arquivosArea: ['92717_1_1_1.png'],
};
const fotos = {
  photos: [
    { filename: '92717_103_1_1_1.png', url: 'https://cdn/103/public' },
    { filename: '92717_112_1_1_1.png', url: 'https://cdn/112/public' },
  ],
  colorCodeByVariant: { 'v-103': '103', 'v-112': '112', 'v-777': '777' },
};
const abrir = () => fireEvent.click(screen.getByText('Posições segundo o fornecedor'));

describe('SupplierPrintPositions', () => {
  beforeEach(() => {
    fotosHook.mockReturnValue({ data: undefined });
  });

  it('não renderiza nada quando não há posições', () => {
    hook.mockReturnValue({ data: [], isLoading: false });
    const { container } = render(<SupplierPrintPositions productId="p1" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra skeleton enquanto carrega', () => {
    hook.mockReturnValue({ data: undefined, isLoading: true });
    const { container } = render(<SupplierPrintPositions productId="p1" />);
    expect(container.firstChild).not.toBeNull();
    expect(screen.queryByText('Posições segundo o fornecedor')).toBeNull();
  });

  it('lista o título e a contagem quando há posições', () => {
    hook.mockReturnValue({ isLoading: false, data: [posicao] });
    render(<SupplierPrintPositions productId="p1" />);
    expect(screen.getByText('Posições segundo o fornecedor')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('sem foto no banco, a posição aparece sem imagem', () => {
    hook.mockReturnValue({ isLoading: false, data: [posicao] });
    render(<SupplierPrintPositions productId="p1" />);
    abrir();
    expect(screen.getByText('Bolsa - Frente')).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('mostra a foto da área na cor escolhida', () => {
    hook.mockReturnValue({ isLoading: false, data: [posicao] });
    fotosHook.mockReturnValue({ data: fotos });
    render(<SupplierPrintPositions productId="p1" selectedVariantId="v-112" />);
    abrir();
    const img = screen.getByRole('img', { name: 'Área de gravação — Bolsa - Frente' });
    expect(img).toHaveAttribute('src', 'https://cdn/112/public');
    expect(screen.queryByText(/Foto de outra cor/)).toBeNull();
  });

  it('a cor vem do código do fornecedor da variação, não do vínculo da foto', () => {
    hook.mockReturnValue({ isLoading: false, data: [posicao] });
    fotosHook.mockReturnValue({ data: fotos });
    render(<SupplierPrintPositions productId="p1" selectedVariantId="v-103" />);
    abrir();
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://cdn/103/public');
  });

  it('sem foto da cor escolhida, usa outra cor e avisa', () => {
    hook.mockReturnValue({ isLoading: false, data: [posicao] });
    fotosHook.mockReturnValue({ data: fotos });
    render(<SupplierPrintPositions productId="p1" selectedVariantId="v-777" />);
    abrir();
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://cdn/103/public');
    expect(screen.getByText(/Foto de outra cor do produto/)).toBeInTheDocument();
  });

  it('só busca fotos quando alguma posição tem arquivo de área', () => {
    hook.mockReturnValue({ isLoading: false, data: [{ ...posicao, arquivosArea: [] }] });
    render(<SupplierPrintPositions productId="p1" />);
    expect(fotosHook).toHaveBeenLastCalledWith('p1', false);
  });
});
