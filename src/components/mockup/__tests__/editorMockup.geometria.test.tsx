import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { LogoSizeControls } from '../logo-editor/LogoSizeControls';
import { editorLimit } from '@/hooks/mockup/mockupGeneratorModel';
import { mockupRecordArea, rememberMockupRecord } from '@/lib/mockup-document';

function controls(logoWidth: number, logoHeight: number, onSizeChange: () => void) {
  return (
    <TooltipProvider>
      <LogoSizeControls
        logoPreview="logo.png"
        logoWidth={logoWidth}
        logoHeight={logoHeight}
        logoScale={100}
        logoRotation={0}
        positionX={50}
        positionY={50}
        maxWidth={20}
        maxHeight={20}
        onSizeChange={onSizeChange}
      />
    </TooltipProvider>
  );
}

describe('geometria do editor', () => {
  it('a proporção vinculada acompanha a medida trocada por fora (outra área)', () => {
    const onSizeChange = vi.fn();
    const { rerender } = render(controls(4, 2, onSizeChange));
    rerender(controls(3, 3, onSizeChange));

    fireEvent.click(screen.getByRole('button', { name: 'Aumentar largura' }));

    expect(onSizeChange).toHaveBeenCalledWith(3.5, 3.5);
  });

  it('o limite do editor é o da área; sem ele, o da técnica', () => {
    const technique = { maxWidth: 20, maxHeight: 10 };
    const area = { name: 'Frente', logoWidth: 5, logoHeight: 3, maxWidthCm: 6 };
    expect(editorLimit(area, technique, 'maxWidth')).toBe(6);
    expect(editorLimit(area, technique, 'maxHeight')).toBe(10);
  });

  it('o registro lembra a área que gerou a imagem', () => {
    const area = { name: 'Costas', logoWidth: 8, logoHeight: 4 };
    rememberMockupRecord('url-costas', { id: 'r1', created_at: '2026-10-01T12:00:00Z' }, area);
    expect(mockupRecordArea('url-costas')).toEqual(area);
    expect(mockupRecordArea('url-sem-registro')).toBeNull();
  });
});
