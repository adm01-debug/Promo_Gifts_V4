import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ userId: 'user-A', listeners: new Set<() => void>() }));
vi.mock('@/contexts/AuthContext', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    useAuth: () => ({
      user: { id: useSyncExternalStore(
        (listener: () => void) => {
          auth.listeners.add(listener);
          return () => auth.listeners.delete(listener);
        },
        () => auth.userId,
      ) },
    }),
  };
});
let mountCount = 0;
vi.mock('@/routes/lazy-pages', async (importOriginal) => {
  const { useState } = await import('react');
  const actual = await importOriginal<typeof import('@/routes/lazy-pages')>();
  return {
    ...actual,
    KitBuilderPage: () => {
      const [instance] = useState(() => ++mountCount);
      return <div data-testid="editor-instance">{instance}</div>;
    },
  };
});

import { toolsRoutes } from '@/routes/tools-routes';

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="current-location">{location.pathname + location.search + location.hash}</output>;
}

describe('Kit Maker route lifecycle', () => {
  it('não reaproveita autosave/histórico ao navegar entre kit, landing e outro kit', () => {
    auth.userId = 'user-A';
    mountCount = 0;
    render(
      <MemoryRouter initialEntries={['/montar-kit?kit=A']}>
        <Link to="/montar-kit">Início</Link>
        <Link to="/montar-kit?kit=B">Abrir B</Link>
        <Routes>{toolsRoutes}</Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId('editor-instance')).toHaveTextContent('1');
    fireEvent.click(screen.getByText('Início'));
    expect(screen.getByTestId('editor-instance')).toHaveTextContent('2');
    fireEvent.click(screen.getByText('Abrir B'));
    expect(screen.getByTestId('editor-instance')).toHaveTextContent('3');
  });

  it('mantém o editor nas entradas de etapa que o próprio montador grava', () => {
    auth.userId = 'user-A';
    mountCount = 0;
    render(
      <MemoryRouter initialEntries={['/montar-kit']}>
        <Link to="/montar-kit?step=box" state={{ kitEditorKey: 'default' }} replace>
          Etapa caixa
        </Link>
        <Link to="/montar-kit?step=items" state={{ kitEditorKey: 'default' }}>
          Etapa itens
        </Link>
        <Routes>{toolsRoutes}</Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText('Etapa caixa'));
    fireEvent.click(screen.getByText('Etapa itens'));
    expect(screen.getByTestId('editor-instance')).toHaveTextContent('1');
  });

  it('desmonta o editor anterior quando a conta muda sem navegação', () => {
    auth.userId = 'user-A';
    mountCount = 0;
    render(
      <MemoryRouter initialEntries={['/montar-kit?kit=A']}>
        <Routes>{toolsRoutes}</Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId('editor-instance')).toHaveTextContent('1');
    act(() => {
      auth.userId = 'user-B';
      auth.listeners.forEach((listener) => listener());
    });
    expect(screen.getByTestId('editor-instance')).toHaveTextContent('2');
  });

  it('preserva query string e hash ao redirecionar a rota legada /kit-builder', async () => {
    render(
      <MemoryRouter initialEntries={['/kit-builder?kit=kit-123&product=product-456#personalizacao']}>
        <LocationProbe />
        <Routes>{toolsRoutes}</Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/montar-kit?kit=kit-123&product=product-456#personalizacao',
      );
    });
  });
});
