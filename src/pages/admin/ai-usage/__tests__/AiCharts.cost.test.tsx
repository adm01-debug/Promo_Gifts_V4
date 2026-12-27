import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AiCharts } from '../AiCharts';

describe('AiCharts — por função', () => {
  it('mostra o custo ao lado da contagem de cada função', () => {
    render(
      <AiCharts
        byDay={[]}
        byFunction={[{ name: 'bi-copilot', count: 12, cost: 0.5 }]}
        isLoading={false}
      />,
    );

    const list = screen.getByRole('list', { name: 'Chamadas e custo por função' });
    expect(list).toHaveTextContent('bi-copilot');
    expect(list).toHaveTextContent('12 chamadas · $0.5000');
  });
});
