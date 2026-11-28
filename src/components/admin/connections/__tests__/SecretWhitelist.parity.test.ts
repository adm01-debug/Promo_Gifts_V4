import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALLOWED_SECRET_NAMES, validateSecretName } from '../secretWhitelist';

const BACKEND_PATH = resolve(
  process.cwd(),
  'supabase/functions/secrets-manager/index.ts',
);

function backendAllowedNames(): Set<string> {
  const src = readFileSync(BACKEND_PATH, 'utf8');
  const block = src.match(/ALLOWED_SECRETS\s*=\s*new Set<string>\(\[([\s\S]*?)\]\)/);
  if (!block) throw new Error('ALLOWED_SECRETS não encontrado no secrets-manager');
  return new Set([...block[1].matchAll(/"([A-Z0-9_]+)"/g)].map((m) => m[1]));
}

describe('secretWhitelist ↔ secrets-manager parity', () => {
  it('expõe exatamente os mesmos nomes do backend', () => {
    expect([...ALLOWED_SECRET_NAMES].sort()).toEqual([...backendAllowedNames()].sort());
  });

  // Regressão: as duas chaves existiam em integration_credentials ativas mas
  // com valor vazio, e nenhuma das allowlists as listava — logo era impossível
  // preenchê-las por /admin/conexoes e o serviço respondia 503.
  it.each(['ELEVENLABS_API_KEY', 'RESEND_API_KEY'])(
    'aceita %s para cadastro pela UI',
    (name) => {
      expect(validateSecretName(name)).toEqual({ ok: true });
    },
  );
});
