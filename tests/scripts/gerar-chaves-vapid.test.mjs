import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gravarChaves } from '../../scripts/gerar-chaves-vapid.mjs';

function fakeCli(listed = '') {
  const state = { env: '', file: '' };
  const run = (args) => {
    if (args[1] === 'list') return listed;
    state.file = args[args.indexOf('--env-file') + 1];
    state.env = readFileSync(state.file, 'utf8');
    return '';
  };
  return { run, state };
}

describe('gerar-chaves-vapid', () => {
  it('devolve só a pública, grava os três segredos e apaga o arquivo', async () => {
    const { run, state } = fakeCli();

    const publicKey = await gravarChaves({ contato: 'ti@example.com', run });

    expect(Buffer.from(publicKey, 'base64url')).toHaveLength(65);
    const env = Object.fromEntries(
      state.env
        .trim()
        .split('\n')
        .map((line) => line.split('=')),
    );
    expect(env.VAPID_PUBLIC_KEY).toBe(publicKey);
    expect(Buffer.from(env.VAPID_PRIVATE_KEY, 'base64url')).toHaveLength(32);
    expect(env.VAPID_SUBJECT).toBe('mailto:ti@example.com');
    expect(publicKey).not.toContain(env.VAPID_PRIVATE_KEY);
    expect(existsSync(state.file)).toBe(false);
  });

  it('não troca chaves existentes sem --trocar', async () => {
    const { run, state } = fakeCli('VAPID_PRIVATE_KEY | abc');

    await expect(gravarChaves({ contato: 'ti@example.com', run })).rejects.toThrow('--trocar');
    expect(state.env).toBe('');
  });

  it('exige o contato', async () => {
    await expect(gravarChaves({ run: fakeCli().run })).rejects.toThrow('--contato');
  });
});
