import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TemplatePaletteAndRules } from '../TemplatePaletteAndRules';
import { TEMPLATE_REGISTRY } from '../../components/templates/TemplateRegistry';

describe('TemplatePaletteAndRules', () => {
  it('mostra a paleta e as regras de páginas do template', () => {
    render(<TemplatePaletteAndRules entry={TEMPLATE_REGISTRY['editorial-magazine']} />);
    expect(screen.getByRole('img', { name: /Paleta: primária #1e293b/ })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Regras de páginas' })).toHaveTextContent(
      'Até 2 produtos por página',
    );
  });
});
