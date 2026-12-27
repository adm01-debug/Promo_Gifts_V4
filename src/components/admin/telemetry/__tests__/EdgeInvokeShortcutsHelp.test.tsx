import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { EdgeInvokeShortcutsHelp } from '../EdgeInvokeShortcutsHelp';
import { useEdgeInvokeWindow } from '../edgeInvokeWindow';

describe('painel de chamadas: ajuda e janela', () => {
  beforeEach(() => localStorage.clear());

  it('a tecla ? abre a lista de ações', () => {
    render(<EdgeInvokeShortcutsHelp />);
    expect(screen.queryByText('Ações do painel de chamadas')).not.toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: '?' });
    expect(screen.getByText('Ações do painel de chamadas')).toBeInTheDocument();
  });

  it('lembra a janela escolhida e ignora valor desconhecido', () => {
    const first = renderHook(() => useEdgeInvokeWindow());
    expect(first.result.current[0]).toBe(5 * 60_000);
    act(() => first.result.current[1](60 * 60_000));
    expect(renderHook(() => useEdgeInvokeWindow()).result.current[0]).toBe(60 * 60_000);

    localStorage.setItem('telemetry:edge-invoke-window', '123');
    expect(renderHook(() => useEdgeInvokeWindow()).result.current[0]).toBe(5 * 60_000);
  });
});
