/**
 * Decisão do dono (13/12/2026): Aprovado/Rejeitado/Convertido chegam do Promo
 * Champions. Arrastar um card para essas colunas mostra o aviso e não grava.
 */
import type { PropsWithChildren } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type * as DndKitCore from '@dnd-kit/core';
import type * as DndKitSortable from '@dnd-kit/sortable';
import type { Quote } from '@/hooks/quotes';

/** O handler do board só lê `active.id` e `over.id` do evento do dnd-kit. */
interface MinimalDragEnd {
  active: { id: string };
  over: { id: string } | null;
}
type DragEndHandler = (event: MinimalDragEnd) => Promise<void>;

const h = vi.hoisted(() => {
  const dragEnd: { current: DragEndHandler | null } = { current: null };
  return {
    dragEnd,
    updateQuoteStatus: vi.fn(),
    toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() },
  };
});

vi.mock('@dnd-kit/core', async (importOriginal) => {
  const actual = await importOriginal<typeof DndKitCore>();
  return {
    ...actual,
    DndContext: ({ children, onDragEnd }: PropsWithChildren<{ onDragEnd: DragEndHandler }>) => {
      h.dragEnd.current = onDragEnd;
      return <>{children}</>;
    },
    DragOverlay: () => null,
  };
});
vi.mock('@dnd-kit/sortable', async (importOriginal) => {
  const actual = await importOriginal<typeof DndKitSortable>();
  return {
    ...actual,
    SortableContext: ({ children }: PropsWithChildren) => <>{children}</>,
    useSortable: () => ({
      attributes: {},
      listeners: {},
      setNodeRef: () => undefined,
      transform: null,
      transition: undefined,
      isDragging: false,
    }),
  };
});
vi.mock('@/hooks/quotes', () => ({
  useQuotes: () => ({ updateQuoteStatus: h.updateQuoteStatus }),
}));
vi.mock('sonner', () => ({ toast: h.toast }));
vi.mock('canvas-confetti', () => ({ default: vi.fn() }));

import { QuoteKanbanBoard } from '@/components/quotes/QuoteKanbanBoard';

const quote = (status: Quote['status']): Quote => ({
  id: 'q1',
  quote_number: 'ORC-1',
  status,
  subtotal: 100,
  discount_percent: 0,
  discount_amount: 0,
  total: 100,
});

function drop(from: Quote['status'], to: string) {
  render(
    <MemoryRouter>
      <QuoteKanbanBoard quotes={[quote(from)]} />
    </MemoryRouter>,
  );
  return h.dragEnd.current?.({ active: { id: 'q1' }, over: { id: to } });
}

beforeEach(() => {
  vi.clearAllMocks();
  h.dragEnd.current = null;
  h.updateQuoteStatus.mockResolvedValue(true);
});

describe('QuoteKanbanBoard — status do Promo Champions', () => {
  it.each(['approved', 'rejected'])('arrastar para %s mostra o aviso e não grava', async (to) => {
    await drop('sent', to);
    expect(h.toast.info).toHaveBeenCalledWith(
      'Aprovação e pedido ficam no Promo Champions',
      expect.objectContaining({ description: expect.stringContaining('e-mail corporativo') }),
    );
    expect(h.updateQuoteStatus).not.toHaveBeenCalled();
  });

  it('as demais colunas continuam gravando (draft → pending)', async () => {
    await drop('draft', 'pending');
    expect(h.updateQuoteStatus).toHaveBeenCalledWith('q1', 'pending');
    expect(h.toast.info).not.toHaveBeenCalled();
  });

  it('arrastar para "aguardando aprovação" não grava: o pedido nasce no orçamento', async () => {
    await drop('pending', 'pending_approval');
    expect(h.updateQuoteStatus).not.toHaveBeenCalled();
    expect(h.toast.info).toHaveBeenCalledWith(
      'A aprovação é pedida dentro do orçamento',
      expect.objectContaining({ action: expect.objectContaining({ label: 'Abrir' }) }),
    );
  });
});
