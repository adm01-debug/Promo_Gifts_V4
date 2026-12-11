import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { addDays } from 'date-fns';
import { QuoteValidityBanner } from '../QuoteValidityBanner';

// O banner compara com "agora" via differenceInDays, que trunca a fração de
// dia. Sem congelar o relógio, faltar 1d 10h conta como 1 dia e o teste fica
// dependente da hora em que roda.
const NOW = new Date('2026-12-06T12:00:00-03:00');
// ISO completo com offset: parseISO preserva o instante exato, sem depender
// do fuso do runner.
const iso = (d: Date) => d.toISOString();

// O texto é quebrado por JSX ({daysLeft} + ' dias'): o matcher olha o textContent.
const hasText = (re: RegExp) => (_: string, el: Element | null) =>
  el?.tagName === 'SPAN' && re.test(el.textContent ?? '');

describe('QuoteValidityBanner', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('não renderiza sem data de validade', () => {
    const { container } = render(<QuoteValidityBanner status="sent" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('não renderiza em status encerrado', () => {
    const { container } = render(
      <QuoteValidityBanner validUntil={iso(addDays(NOW, 10))} status="approved" />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('avisa quando expira em até 3 dias', () => {
    render(<QuoteValidityBanner validUntil={iso(addDays(NOW, 2))} status="sent" />);
    expect(screen.getByText(hasText(/Expira em 2 dias/))).toBeInTheDocument();
  });

  it('avisa quando já expirou', () => {
    render(<QuoteValidityBanner validUntil={iso(addDays(NOW, -5))} status="sent" />);
    expect(screen.getByText(hasText(/Expirado há 5 dias/))).toBeInTheDocument();
  });

  it('mostra folga quando falta bastante tempo', () => {
    render(<QuoteValidityBanner validUntil={iso(addDays(NOW, 20))} status="sent" />);
    expect(screen.getByText(hasText(/Válido por mais 20 dias/))).toBeInTheDocument();
  });

  it('ignora data inválida em vez de quebrar a página', () => {
    const { container } = render(<QuoteValidityBanner validUntil="nao-e-data" status="sent" />);
    expect(container).toBeEmptyDOMElement();
  });
});
