/**
 * Guarda de cobertura da matriz de acesso por rota.
 *
 * `RBAC_ROUTES` (`src/lib/rbac/route-matrix.ts`, ~1300 linhas escritas à mão)
 * alimenta a tela de auditoria `/admin/rbac-rotas`: é dali que se lê qual rota
 * exige qual papel, qual guarda e se pede AAL2. Até aqui **nenhum teste tocava
 * nessa matriz**, e ela vive em paralelo com a verdade real — os `path="…"`
 * registrados em `src/routes/*.tsx`.
 *
 * Duas formas de a tela mentir:
 *  - rota nova registrada no roteador e **não** declarada na matriz: some da
 *    auditoria, então ninguém revisa o papel dela;
 *  - entrada na matriz apontando para rota que **não existe**: a auditoria
 *    afirma proteger algo que não está no ar. Foi exatamente o que aconteceu com
 *    o antigo `route-matrix.public.ts`, um extrato paralelo e sem consumidor que
 *    listava `/approve/:token`, `/proposta/:token`, `/kit/:token` e
 *    `/dossie/:token` — quatro caminhos que nunca existiram no roteador.
 *
 * O teste lê os dois arquivos-fonte; não renderiza componente, porque o que se
 * quer guardar é a declaração da rota, não o JSX da página.
 *
 * Harness de desenvolvimento fica de fora de propósito: `/__test/*` e
 * `/__visual/*` só montam sob `import.meta.env.DEV` (ver `public-routes.tsx`),
 * `/debug/images` idem (`AppRoutes.tsx:129-134`) e `*` é o 404
 * (`client-routes.tsx:62`). Nada disso é superfície de produção a auditar.
 */
import { readFileSync, readdirSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const DIRETORIO_DE_ROTAS = 'src/routes';
const ARQUIVO_DA_MATRIZ = 'src/lib/rbac/route-matrix.ts';

const PATH_NO_ROTEADOR = /path="([^"]+)"/g;
const PATH_NA_MATRIZ = /^\s*path: '([^']+)'/gm;

/** Rotas que existem só em dev ou são o 404 — não entram na auditoria. */
const FORA_DA_AUDITORIA = (path: string) =>
  path === '*' ||
  path.startsWith('/__test/') ||
  path.startsWith('/__visual/') ||
  path.startsWith('/debug/');

function rotasDoRoteador(): string[] {
  const paths: string[] = [];
  for (const arquivo of readdirSync(DIRETORIO_DE_ROTAS)) {
    if (!arquivo.endsWith('.tsx') || arquivo.includes('.test.')) continue;
    const fonte = readFileSync(`${DIRETORIO_DE_ROTAS}/${arquivo}`, 'utf8');
    for (const achado of fonte.matchAll(PATH_NO_ROTEADOR)) paths.push(achado[1]);
  }
  return paths;
}

function rotasDaMatriz(): string[] {
  const fonte = readFileSync(ARQUIVO_DA_MATRIZ, 'utf8');
  return [...fonte.matchAll(PATH_NA_MATRIZ)].map((achado) => achado[1]);
}

describe('matriz RBAC cobre as rotas que estão no ar', () => {
  it('toda rota de produção do roteador está declarada na matriz', () => {
    const naMatriz = new Set(rotasDaMatriz());
    const semDeclaracao = [...new Set(rotasDoRoteador())]
      .filter((path) => !FORA_DA_AUDITORIA(path))
      .filter((path) => !naMatriz.has(path))
      .sort();

    expect(semDeclaracao).toEqual([]);
  });

  it('nenhuma entrada da matriz aponta para rota que não existe', () => {
    const noRoteador = new Set(rotasDoRoteador());
    const inexistentes = rotasDaMatriz()
      .filter((path) => !noRoteador.has(path))
      .sort();

    expect(inexistentes).toEqual([]);
  });

  it('a matriz não repete o mesmo path em duas entradas', () => {
    const paths = rotasDaMatriz();
    const repetidos = [...new Set(paths.filter((p, i) => paths.indexOf(p) !== i))].sort();

    expect(repetidos).toEqual([]);
  });
});
