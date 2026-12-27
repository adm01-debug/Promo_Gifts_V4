/**
 * No servidor o gate fica sempre fechado: nada de ferramenta de desenvolvimento aparece antes de
 * o componente montar no cliente. O lado do cliente é coberto pelos testes DevInfraGate*.
 */
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '@/contexts/AuthContext';
import { useDevGate } from '@/hooks/admin/useDevGate';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: vi.fn() }));

function Sonda() {
  const { isAllowed, isDev } = useDevGate();
  return <div>{`${isAllowed ? 'liberado' : 'fechado'} ${isDev ? 'dev' : 'comum'}`}</div>;
}

function noServidor(auth: Partial<ReturnType<typeof useAuth>>) {
  vi.mocked(useAuth).mockReturnValue(auth as ReturnType<typeof useAuth>);
  vi.stubGlobal('window', undefined);
  vi.stubGlobal('localStorage', undefined);
  return renderToString(<Sonda />);
}

describe('useDevGate no servidor', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['usuário comum', { isDev: false, roles: ['vendedor' as const] }],
    ['dev', { isDev: true, roles: ['dev' as const] }],
  ])('%s: fechado e sem marca de dev no HTML', (_quem, auth) => {
    expect(noServidor(auth)).toBe('<div>fechado comum</div>');
  });
});
