import { readFileSync } from 'node:fs';

/**
 * PR sem acesso aos secrets (fork ou Dependabot). Ser `pull_request` não basta:
 * PR do próprio repositório recebe os secrets e tem de falhar se faltarem.
 */
export function prSemSecrets(
  env: NodeJS.ProcessEnv,
  lerEvento: (caminho: string) => string = (caminho) => readFileSync(caminho, 'utf-8'),
): boolean {
  if (env.GITHUB_EVENT_NAME !== 'pull_request') return false;
  if (env.GITHUB_ACTOR === 'dependabot[bot]') return true;
  if (!env.GITHUB_EVENT_PATH) return false;
  try {
    const evento = JSON.parse(lerEvento(env.GITHUB_EVENT_PATH)) as {
      pull_request?: { head?: { repo?: { full_name?: string } } };
    };
    return evento.pull_request?.head?.repo?.full_name !== env.GITHUB_REPOSITORY;
  } catch {
    return false;
  }
}
