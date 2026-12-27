import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { LogoPositionEditor } from '../LogoPositionEditor';
import { LogoQuickActions } from '../logo-editor/LogoQuickActions';
import { PREVIA_INDICATIVA } from '../approval/ApprovalCaption';

vi.mock('@/hooks/products', () => ({
  useProductBounds: () => ({ fractionX: 1, fractionY: 1 }),
}));
vi.mock('../logo-editor/LogoPreviewCanvas', () => ({ LogoPreviewCanvas: () => null }));
vi.mock('../logo-editor/LogoSizeControls', () => ({ LogoSizeControls: () => null }));

const source = (path: string) => readFileSync(resolve(__dirname, path), 'utf8');

describe('editor de logo', () => {
  it('mostra o aviso de prévia indicativa junto da prévia', () => {
    render(
      <TooltipProvider>
        <LogoPositionEditor
          productImageUrl="produto.png"
          logoPreview="logo.png"
          positionX={50}
          positionY={50}
          logoWidth={3}
          logoHeight={3}
          onPositionChange={vi.fn()}
          onSizeChange={vi.fn()}
        />
      </TooltipProvider>,
    );
    expect(screen.getByText(PREVIA_INDICATIVA)).toBeInTheDocument();
  });

  it('as ações frequentes têm alvo de toque de 44 px', () => {
    render(
      <TooltipProvider>
        <LogoQuickActions
          logoPreview="logo.png"
          positionX={50}
          positionY={50}
          logoRotation={15}
          onPositionChange={vi.fn()}
        />
      </TooltipProvider>,
    );
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(7);
    for (const button of buttons) expect(button).toHaveClass('min-h-11');
  });

  it('dica de técnica e assistente usam só cores do tema', () => {
    expect(source('../TechniqueTooltip.tsx')).not.toMatch(
      /(from|to)-(blue|cyan|gray|slate|teal|indigo|violet)-\d/,
    );
    expect(source('../../ai/AIMockupAssistant.tsx')).not.toMatch(/text-white/);
  });
});
