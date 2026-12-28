import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  detectPushSupport,
  deviceLabel,
  PushPermissionError,
  subscribeThisDevice,
  urlBase64ToBytes,
} from '../webPush';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('webPush', () => {
  it('no iPhone fora da tela de início pede a instalação antes', () => {
    vi.stubGlobal('navigator', { userAgent: IPHONE, maxTouchPoints: 5 });

    expect(detectPushSupport()).toBe('ios-needs-install');
  });

  it('navegador sem PushManager não é suportado', () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (X11; Linux)', maxTouchPoints: 0 });

    expect(detectPushSupport()).toBe('unsupported');
  });

  it('dá nome legível ao aparelho', () => {
    expect(deviceLabel(IPHONE)).toBe('Safari em iPhone');
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0) Chrome/130 Safari/537 Edg/130')).toBe(
      'Edge em Windows',
    );
  });

  it('decodifica a chave pública em base64 de URL', () => {
    expect(Array.from(urlBase64ToBytes('-_8'))).toEqual([251, 255]);
  });

  it('permissão negada não inscreve o aparelho', async () => {
    const register = vi.fn();
    vi.stubGlobal('Notification', { requestPermission: () => Promise.resolve('denied') });
    vi.stubGlobal('navigator', { serviceWorker: { register, getRegistration: vi.fn() } });

    await expect(subscribeThisDevice('AAAA')).rejects.toBeInstanceOf(PushPermissionError);
    expect(register).not.toHaveBeenCalled();
  });
});
