/**
 * Prova de comportamento do cartão de sugestões: renderiza com dados no
 * formato real de ProductTechnique/ConfiguredEngraving, confere o texto que
 * o vendedor lê e garante que o clique chama o handler do host.
 *
 * O guardião textual (src/tests/orphan-mounts.test.ts) prova que o cartão
 * está montado; este prova que, montado, ele entrega sugestão de verdade.
 */
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { UpsellPlusPlus } from '../UpsellPlusPlus';
import { generateSuggestions } from '../upsell-engine';
import type { ConfiguredEngraving, ProductTechnique } from '../../types';

vi.mock('framer-motion', () => ({
  m: {
    div: ({ children, ...p }: Record<string, unknown> & { children?: unknown }) => (
      <div {...(p as object)}>{children as never}</div>
    ),
    button: ({ children, ...p }: Record<string, unknown> & { children?: unknown }) => (
      <button {...(p as object)}>{children as never}</button>
    ),
  },
  AnimatePresence: ({ children }: { children?: unknown }) => <>{children as never}</>,
}));

const tecnica = (over: Partial<ProductTechnique> = {}): ProductTechnique => ({
  id: 't1',
  techniqueCode: 'SER',
  techniqueName: 'Serigrafia',
  componentName: 'Corpo',
  locationName: 'Frente',
  locationCode: 'FRE',
  composedCode: 'CORPO.FRE.SER',
  maxWidth: 50,
  maxHeight: 20,
  maxArea: 1000,
  maxColors: 4,
  isCurved: false,
  isPrimary: true,
  ...over,
});

const gravacao = (t: ProductTechnique): ConfiguredEngraving => ({
  id: `eng-${t.id}`,
  technique: t,
  colors: 1,
  sizeOption: null,
  tableCode: null,
});

const produto = { id: 'p1', name: 'Caneta', price: 3.5, category_name: 'Canetas' };

afterEach(cleanup);

describe('UpsellPlusPlus', () => {
  it('oferece a posição de gravação que o produto tem livre', () => {
    const frente = tecnica();
    const verso = tecnica({ id: 't2', locationCode: 'VER', locationName: 'Verso' });

    render(
      <UpsellPlusPlus
        product={produto}
        currentEngravings={[gravacao(frente)]}
        availableTechniques={[frente, verso]}
        quantity={100}
      />,
    );

    expect(screen.getByText('Adicionar gravação em Verso')).toBeInTheDocument();
  });

  it('avisa quando falta pouco para a próxima faixa de preço', () => {
    render(
      <UpsellPlusPlus
        product={produto}
        currentEngravings={[]}
        availableTechniques={[]}
        quantity={90}
      />,
    );

    expect(screen.getByText('Aumente para 100 unidades')).toBeInTheDocument();
    expect(screen.getByText(/Faltam apenas 10 unidades/)).toBeInTheDocument();
  });

  it('não desenha nada quando não há o que sugerir', () => {
    const { container } = render(
      <UpsellPlusPlus
        product={{ ...produto, category_name: null }}
        currentEngravings={[]}
        availableTechniques={[]}
        quantity={100}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('o clique na sugestão chama o handler do host com a sugestão', async () => {
    const onSuggestionClick = vi.fn();
    const user = userEvent.setup();

    render(
      <UpsellPlusPlus
        product={produto}
        currentEngravings={[]}
        availableTechniques={[]}
        quantity={90}
        onSuggestionClick={onSuggestionClick}
      />,
    );

    await user.click(screen.getByText('Aumente para 100 unidades'));

    expect(onSuggestionClick).toHaveBeenCalledTimes(1);
    expect(onSuggestionClick.mock.calls[0][0]).toMatchObject({
      type: 'quantity_tier',
      id: 'qty-tier-100',
    });
  });

  it('mostra no máximo o teto pedido e ordena a prioridade alta na frente', () => {
    const frente = tecnica();
    const verso = tecnica({ id: 't2', locationCode: 'VER', locationName: 'Verso' });
    const sugestoes = generateSuggestions([gravacao(frente)], [frente, verso], 90, 'Canetas');

    expect(sugestoes.length).toBeGreaterThan(2);
    expect(sugestoes[0].priority).toBe('high');

    render(
      <UpsellPlusPlus
        product={produto}
        currentEngravings={[gravacao(frente)]}
        availableTechniques={[frente, verso]}
        quantity={90}
        maxVisible={2}
      />,
    );

    expect(screen.getAllByRole('button')).toHaveLength(2);
  });
});

describe('upsell-engine — alvo da sugestão complementar', () => {
  it('sugestão complementary carrega o termo de busca do complemento', () => {
    const suggestions = generateSuggestions([], [], 40, 'Canetas');
    const complementary = suggestions.find((s) => s.type === 'complementary');
    expect(complementary?.targetSearch).toBe('Cadernos');
  });
});
