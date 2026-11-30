/**
 * Auditoria automatizada axe-core do KitOnboardingTour (WCAG 2.1 AA).
 * Achado #7/#18/#51 de
 * docs/auditoria-planejado-nao-implementado-2026-11-28/dominios/ui-design-a11y-mobile.md
 * — nenhum componente do Kit Maker tinha teste axe.
 *
 * Foco: diálogo de boas-vindas (role="dialog"), navegação entre passos e os
 * dois caminhos de saída (ícone "Fechar tour" e link "Pular tour").
 */
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { axe } from './axe-helper';
import { KitOnboardingTour } from '@/components/kit-builder/KitOnboardingTour';

describe('KitOnboardingTour a11y (WCAG 2.1 AA)', () => {
  it('has no axe violations on the first step', async () => {
    const { container } = render(<KitOnboardingTour open onOpenChange={vi.fn()} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no axe violations on the last step (muda o rótulo do botão "Começar")', async () => {
    const { container } = render(<KitOnboardingTour open onOpenChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
    expect(screen.getByRole('button', { name: 'Começar' })).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
});
