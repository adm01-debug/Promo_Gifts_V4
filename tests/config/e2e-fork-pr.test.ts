import { describe, expect, it } from 'vitest';
import { prSemSecrets } from '../../e2e/helpers/fork-pr';

const env = (extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv => ({
  GITHUB_EVENT_NAME: 'pull_request',
  GITHUB_EVENT_PATH: '/evento.json',
  GITHUB_REPOSITORY: 'dono/repo',
  ...extra,
});
const evento = (origem: string | null) => () =>
  JSON.stringify({ pull_request: { head: { repo: origem ? { full_name: origem } : null } } });

describe('auth.setup — quando a falta de credencial é esperada', () => {
  it('PR do próprio repositório não é fork: falta de secret é erro', () => {
    expect(prSemSecrets(env(), evento('dono/repo'))).toBe(false);
  });

  it('fork, repositório de origem apagado e Dependabot não recebem secrets', () => {
    expect(prSemSecrets(env(), evento('outro/repo'))).toBe(true);
    expect(prSemSecrets(env(), evento(null))).toBe(true);
    expect(prSemSecrets(env({ GITHUB_ACTOR: 'dependabot[bot]' }), evento('dono/repo'))).toBe(true);
  });

  it('push nunca é tratado como fork, e evento ilegível também não', () => {
    expect(prSemSecrets(env({ GITHUB_EVENT_NAME: 'push' }), evento('outro/repo'))).toBe(false);
    expect(prSemSecrets(env(), () => 'não é json')).toBe(false);
  });
});
