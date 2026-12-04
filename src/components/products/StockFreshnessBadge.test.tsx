import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { StockFreshnessBadge } from './StockFreshnessBadge';

describe('StockFreshnessBadge', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const daysAgo = (n: number) =>
    new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();

  it('mostra o rótulo quando o estoque está fresco (inline)', () => {
    render(<StockFreshnessBadge stockSyncedAt={daysAgo(1)} variant="inline" />);
    expect(screen.getByText(/Estoque sincronizado há 1 dia/)).toBeInTheDocument();
  });

  it('alerta quando o estoque passou do limite (inline)', () => {
    render(<StockFreshnessBadge stockSyncedAt={daysAgo(180)} variant="inline" />);
    expect(screen.getByText(/Estoque pode estar desatualizado/)).toBeInTheDocument();
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/defasado/i);
  });

  it('não renderiza em compact quando o estoque está fresco', () => {
    const { container } = render(
      <StockFreshnessBadge stockSyncedAt={daysAgo(1)} variant="compact" />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renderiza em compact quando o estoque envelheceu', () => {
    render(<StockFreshnessBadge stockSyncedAt={daysAgo(20)} variant="compact" />);
    expect(screen.getByText(/há 20d/)).toBeInTheDocument();
  });

  it('renderiza fresco em compact quando alwaysShow', () => {
    render(<StockFreshnessBadge stockSyncedAt={daysAgo(1)} variant="compact" alwaysShow />);
    expect(screen.getByText(/há 1d/)).toBeInTheDocument();
  });

  it('some em icon-only sem data, a menos que alwaysShow', () => {
    const { container: semAlways } = render(
      <StockFreshnessBadge stockSyncedAt={null} variant="icon-only" />,
    );
    expect(semAlways).toBeEmptyDOMElement();

    render(<StockFreshnessBadge stockSyncedAt={null} variant="icon-only" alwaysShow />);
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/sem informação/i);
  });
});
