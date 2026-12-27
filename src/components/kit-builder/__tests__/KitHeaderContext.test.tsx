import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { KitHeaderContext } from '@/components/kit-builder/KitHeaderContext';

describe('KitHeaderContext', () => {
  it('diz a etapa pela ordem do percurso e mostra o selo do fluxo', () => {
    render(<KitHeaderContext currentStep="box" flow="items-first" />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Etapa 2 de 4: Escolha a caixa do kit',
    );
    expect(screen.getByText('Fluxo 1 · Começar pelos itens')).toBeInTheDocument();
  });

  it('abre o guia', () => {
    const onOpenGuide = vi.fn();
    render(<KitHeaderContext currentStep="summary" onOpenGuide={onOpenGuide} />);
    fireEvent.click(screen.getByRole('button', { name: 'Guia' }));
    expect(onOpenGuide).toHaveBeenCalledOnce();
  });

  it('só troca o percurso depois da confirmação', () => {
    const onSwitchFlow = vi.fn();
    render(<KitHeaderContext currentStep="box" flow="box-first" onSwitchFlow={onSwitchFlow} />);

    fireEvent.click(screen.getByRole('button', { name: 'Trocar percurso' }));
    expect(onSwitchFlow).not.toHaveBeenCalled();
    expect(screen.getByText('Começar pelos itens?')).toBeInTheDocument();

    const buttons = screen.getAllByRole('button', { name: /trocar percurso/i });
    fireEvent.click(buttons[buttons.length - 1] ?? document.body);
    expect(onSwitchFlow).toHaveBeenCalledWith('items-first');
  });
});
