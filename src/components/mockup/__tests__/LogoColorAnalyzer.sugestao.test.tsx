import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { DetectedColor } from '@/hooks/simulation';
import { pantoneDocumentName } from '@/utils/pantoneLabel';
import { LogoColorAnalyzer } from '../LogoColorAnalyzer';

const color: DetectedColor = {
  name: 'Vermelho',
  hex: '#FF0000',
  selectedPantone: '185 C',
  pantoneMatch: { pantoneCode: '185 C', pantoneHex: '#E4002B', deltaE: 2 },
};

describe('Pantone detectado é sugestão', () => {
  it('confirma o código sugerido', () => {
    const onPantoneChange = vi.fn();
    render(
      <LogoColorAnalyzer
        colors={[color]}
        isAnalyzing={false}
        error={null}
        onPantoneChange={onPantoneChange}
      />,
    );
    expect(screen.getByText('Sugestão')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar Pantone 185 C' }));
    expect(onPantoneChange).toHaveBeenCalledWith(0, '185 C');
  });

  it('separa o código confirmado do informado pelo vendedor', () => {
    const view = (selectedPantone: string) => (
      <LogoColorAnalyzer
        colors={[{ ...color, selectedPantone, confirmed: true }]}
        isAnalyzing={false}
        error={null}
        onPantoneChange={vi.fn()}
      />
    );
    const { rerender } = render(view('185 C'));
    expect(screen.getByText('Confirmado')).toBeInTheDocument();
    rerender(view('286 C'));
    expect(screen.getByText('Informado pelo vendedor')).toBeInTheDocument();
  });

  it('só imprime o código puro no documento depois de confirmado', () => {
    expect(pantoneDocumentName(color)).toBe('185 C (sugestão)');
    expect(pantoneDocumentName({ ...color, confirmed: true })).toBe('185 C');
    expect(pantoneDocumentName({ name: 'Azul' })).toBe('Azul');
  });
});
