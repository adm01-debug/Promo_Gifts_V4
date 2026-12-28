/**
 * No modo estrito (`STRICT_TEST_SIDE_EFFECTS=1`), a suíte não pode escrever em arquivo versionado:
 * compara o que difere do HEAD antes e depois da execução.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function alterados(raiz: string): Map<string, string> {
  const nomes = execFileSync('git', ['diff', '--name-only', '-z', 'HEAD'], {
    cwd: raiz,
    encoding: 'utf8',
  })
    .split('\0')
    .filter(Boolean);
  return new Map(
    nomes.map((nome) => {
      const caminho = join(raiz, nome);
      const conteudo = existsSync(caminho) ? readFileSync(caminho) : '';
      return [nome, createHash('sha256').update(conteudo).digest('hex')];
    }),
  );
}

/** Fotografa agora e devolve a função que lista os arquivos versionados escritos desde então. */
export function vigiarArquivosVersionados(raiz: string): () => string[] {
  const antes = alterados(raiz);
  return () => {
    const depois = alterados(raiz);
    const nomes = new Set([...antes.keys(), ...depois.keys()]);
    return [...nomes].filter((nome) => antes.get(nome) !== depois.get(nome)).sort();
  };
}

export default function setup() {
  if (process.env.STRICT_TEST_SIDE_EFFECTS !== '1') return undefined;
  const escritos = vigiarArquivosVersionados(process.cwd());
  return () => {
    const lista = escritos();
    if (lista.length === 0) return;
    process.exitCode = 1;
    throw new Error(
      `[strict-test-side-effects] a suíte escreveu em arquivo versionado: ${lista.join(', ')}`,
    );
  };
}
