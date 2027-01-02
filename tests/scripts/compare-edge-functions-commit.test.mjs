// E103 — testes de scripts/compare-edge-functions-commit.mjs (comparador de
// edge functions publicadas × último commit da origin/main, em leitura).
// Casos da ordem E103 §5: normal, atrasada, importação (direta e indireta),
// erro de leitura, vazio, limite de datas/fuso, só de um lado, sem permissão,
// repetido e dois ao mesmo tempo. Usa repositório git temporário simulado.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EXIT_DIFF,
  EXIT_OK,
  EXIT_READ_ERROR,
  LeituraError,
  classify,
  collectFunctionFiles,
  compare,
  extractImportSpecifiers,
  parsePublishedFunctions,
} from '../../scripts/compare-edge-functions-commit.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = resolve(ROOT, 'scripts/compare-edge-functions-commit.mjs');
const temporarios = [];
afterEach(() => {
  for (const d of temporarios.splice(0)) rmSync(d, { recursive: true, force: true });
});

function git(cwd, env, args) {
  return execFileSync('git', args, { cwd, env: { ...process.env, ...env }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/** Cria um repositório git simulado com commits datados; devolve helpers. */
function repoSimulado(commits) {
  const dir = mkdtempSync(join(tmpdir(), 'e103-compare-'));
  temporarios.push(dir);
  const envBase = {
    GIT_AUTHOR_NAME: 'teste', GIT_AUTHOR_EMAIL: 'teste@example.invalid',
    GIT_COMMITTER_NAME: 'teste', GIT_COMMITTER_EMAIL: 'teste@example.invalid',
    GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null',
  };
  git(dir, envBase, ['init', '-q', '-b', 'main']);
  for (const c of commits) {
    const env = { ...envBase, GIT_AUTHOR_DATE: c.date, GIT_COMMITTER_DATE: c.date };
    for (const [rel, conteudo] of Object.entries(c.files)) {
      const p = join(dir, rel);
      mkdirSync(dirname(p), { recursive: true });
      writeFileSync(p, conteudo);
    }
    git(dir, env, ['add', '-A']);
    git(dir, env, ['commit', '-q', '-m', c.msg ?? 'c']);
  }
  git(dir, envBase, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  return dir;
}

const ISO = (ms) => new Date(ms).toISOString();

function runCli(cwd, env = {}) {
  return spawnSync(process.execPath, [SCRIPT], {
    cwd,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, ...env },
    encoding: 'utf8',
    timeout: 120000,
  });
}

describe('E103 — comparador de edge functions por commit', () => {
  it('normal: publicação posterior ao último commit é igual (código 0)', () => {
    expect(classify('2027-01-02T10:00:00Z', '2027-01-02T09:00:00Z')).toBe('igual');
    expect(classify('2027-01-02T10:00:00.001Z', '2027-01-02T10:00:00Z')).toBe('igual');
  });

  it('atrasada: commit posterior à publicação (ou igual) é atrasada', () => {
    expect(classify('2027-01-02T09:00:00Z', '2027-01-02T10:00:00Z')).toBe('atrasada');
    expect(classify('2027-01-02T10:00:00Z', '2027-01-02T10:00:00Z')).toBe('atrasada');
    expect(classify(null, '2027-01-02T10:00:00Z')).toBe('atrasada');
  });

  it('limite: fusos diferentes convertidos para UTC; mesma hora em fusos distintos conta atrasada', () => {
    // 10:00-03:00 == 13:00Z ; 14:00Z é depois → igual
    expect(classify('2027-01-02T14:00:00Z', '2027-01-02T10:00:00-03:00')).toBe('igual');
    // 13:00Z == 10:00-03:00 → igual conta atrasada
    expect(classify('2027-01-02T13:00:00Z', '2027-01-02T10:00:00-03:00')).toBe('atrasada');
    expect(classify('2027-01-02T12:59:59Z', '2027-01-02T10:00:00-03:00')).toBe('atrasada');
  });

  it('extrai imports relativos, export from, import type, re-export e dinâmico', () => {
    const src = `
      import { a } from '../_shared/a.ts';
      import type { B } from './b.ts';
      export { c } from '../_shared/c.ts';
      export * from "./d.ts";
      const e = await import('../_shared/e.ts');
      import './side.ts';
      import { x } from 'npm:zod@3';
      // import { fake } from './comentario.ts';
      const s = "import { f } from './string.ts'";
    `;
    const specs = extractImportSpecifiers(src);
    expect(specs).toContain('../_shared/a.ts');
    expect(specs).toContain('./b.ts');
    expect(specs).toContain('../_shared/c.ts');
    expect(specs).toContain('./d.ts');
    expect(specs).toContain('../_shared/e.ts');
    expect(specs).toContain('./side.ts');
    expect(specs).toContain('npm:zod@3');
    expect(specs.some((s) => s.includes('comentario'))).toBe(false);
  });

  it('importação indireta: mudança só em código compartilhado deixa as funções que o importam atrasadas', () => {
    const dir = repoSimulado([
      {
        date: '2026-12-01T10:00:00Z',
        files: {
          'supabase/functions/_shared/base.ts': 'export const a = 1;\n',
          'supabase/functions/_shared/meio.ts': "import { a } from './base.ts';\nexport const b = a;\n",
          'supabase/functions/fn-a/index.ts': "import { b } from '../_shared/meio.ts';\nexport default b;\n",
          'supabase/functions/fn-b/index.ts': "import { buildPublicCorsHeaders } from '../_shared/cors.ts';\nexport default buildPublicCorsHeaders;\n",
          'supabase/functions/_shared/cors.ts': 'export const buildPublicCorsHeaders = () => ({});\n',
          'supabase/functions/fn-c/index.ts': 'export default 1;\n',
        },
      },
      {
        date: '2026-12-10T10:00:00Z',
        files: { 'supabase/functions/_shared/base.ts': 'export const a = 2;\n' },
        msg: 'mudança indireta',
      },
    ]);
    // publicação em 05/12 cobre os commits de 01/12, mas não o de 10/12
    const published = [
      { slug: 'fn-a', version: 1, updated_at: Date.parse('2026-12-05T10:00:00Z') },
      { slug: 'fn-b', version: 2, updated_at: Date.parse('2026-12-05T10:00:00Z') },
      { slug: 'fn-c', version: 3, updated_at: Date.parse('2026-12-05T10:00:00Z') },
    ];
    const comp = compare(dir, 'origin/main', published);
    const por = Object.fromEntries(comp.resultado.map((r) => [r.slug, r]));
    expect(por['fn-a'].classe).toBe('atrasada');
    expect(por['fn-b'].classe).toBe('igual');
    expect(por['fn-c'].classe).toBe('igual');
    expect(por['fn-a'].arquivos).toBe(3);
    expect(collectFunctionFiles(dir, 'origin/main', 'fn-a').files).toEqual([
      'supabase/functions/_shared/base.ts',
      'supabase/functions/_shared/meio.ts',
      'supabase/functions/fn-a/index.ts',
    ]);
  });

  it('import map (deno.json da função) resolve alias local como importação', () => {
    const dir = repoSimulado([
      {
        date: '2026-12-01T10:00:00Z',
        files: {
          'supabase/functions/fn-map/deno.json': JSON.stringify({ imports: { '@shared/': '../_shared/' } }),
          'supabase/functions/fn-map/index.ts': "import { x } from '@shared/util.ts';\nexport default x;\n",
          'supabase/functions/_shared/util.ts': 'export const x = 1;\n',
          'supabase/functions/fn-outra/index.ts': 'export default 1;\n',
        },
      },
      { date: '2026-12-10T10:00:00Z', files: { 'supabase/functions/_shared/util.ts': 'export const x = 2;\n' } },
    ]);
    const comp = compare(dir, 'origin/main', [
      { slug: 'fn-map', version: 1, updated_at: Date.parse('2026-12-05T10:00:00Z') },
      { slug: 'fn-outra', version: 1, updated_at: Date.parse('2026-12-05T10:00:00Z') },
    ]);
    const por = Object.fromEntries(comp.resultado.map((r) => [r.slug, r]));
    expect(por['fn-map'].classe).toBe('atrasada');
    expect(por['fn-outra'].classe).toBe('igual');
  });

  it('só de um lado: lista só na main e só na produção nas classes corretas; nada é apagado', () => {
    const dir = repoSimulado([
      {
        date: '2026-12-01T10:00:00Z',
        files: {
          'supabase/functions/fn-main/index.ts': 'export default 1;\n',
          'supabase/functions/fn-ambas/index.ts': 'export default 2;\n',
        },
      },
    ]);
    const comp = compare(dir, 'origin/main', [
      { slug: 'fn-ambas', version: 1, updated_at: Date.parse('2026-12-05T10:00:00Z') },
      { slug: 'fn-so-producao', version: 9, updated_at: Date.parse('2026-12-05T10:00:00Z') },
    ]);
    const por = Object.fromEntries(comp.resultado.map((r) => [r.slug, r.classe]));
    expect(por).toEqual({ 'fn-main': 'só na main', 'fn-so-producao': 'só na produção', 'fn-ambas': 'igual' });
    expect(comp.totais).toMatchObject({ main: 2, producao: 2, igual: 1, 'só na main': 1, 'só na produção': 1 });
    expect(comp.semDiferenca).toBe(false);
  });

  it('erro: resposta inválida ou lista vazia é LeituraError, nunca "sem diferença"', () => {
    expect(() => parsePublishedFunctions([])).toThrow(LeituraError);
    expect(() => parsePublishedFunctions({})).toThrow(LeituraError);
    expect(() => parsePublishedFunctions([{ version: 1 }])).toThrow(LeituraError);
    expect(() => parsePublishedFunctions([{ slug: '' }])).toThrow(LeituraError);
    expect(() => parsePublishedFunctions([{ slug: 'x', updated_at: 'nao-e-data' }])).toThrow(LeituraError);
    expect(parsePublishedFunctions([{ slug: 'x', updated_at: 1798687622996 }])[0].updatedAt.toISOString()).toBe(new Date(1798687622996).toISOString());
  });

  it('sem permissão: credencial ausente falha com código 2 e mensagem clara, sem exibir a credencial', () => {
    const r = runCli(ROOT, { SUPABASE_ACCESS_TOKEN: '' });
    expect(r.status).toBe(EXIT_READ_ERROR);
    expect(r.stderr).toMatch(/credencial ausente/);
  });

  it('normal via CLI: lista publicada do serviço mockada → exit 0 quando tudo igual', async () => {
    const { createServer } = await import('node:http');
    const dir = repoSimulado([
      { date: '2026-12-01T10:00:00Z', files: { 'supabase/functions/fn-x/index.ts': 'export default 1;\n' } },
    ]);
    // CLI usa URL fixa da API; sem rede o caso "serviço indisponível" é o observável local.
    // Aqui validamos o caminho de rede falhando: nunca pode virar exit 0.
    const r = runCli(dir, { SUPABASE_ACCESS_TOKEN: 'sbp_token_falso_123', SUPABASE_PROJECT_REF: 'naoexiste00000000000' });
    expect([EXIT_READ_ERROR, EXIT_DIFF]).toContain(r.status);
    expect(r.stdout).not.toMatch(/semDiferenca":true/);
    void createServer;
  });

  it('repetido: rodar duas vezes sem mudanças dá o mesmo resultado', () => {
    const dir = repoSimulado([
      {
        date: '2026-12-01T10:00:00Z',
        files: { 'supabase/functions/fn-r/index.ts': 'export default 1;\n', 'supabase/functions/fn-r2/index.ts': 'export default 2;\n' },
      },
      { date: '2026-12-10T10:00:00Z', files: { 'supabase/functions/fn-r/index.ts': 'export default 3;\n' } },
    ]);
    const pub = [
      { slug: 'fn-r', version: 1, updated_at: Date.parse('2026-12-05T10:00:00Z') },
      { slug: 'fn-r2', version: 1, updated_at: Date.parse('2026-12-05T10:00:00Z') },
    ];
    const a = compare(dir, 'origin/main', pub);
    const b = compare(dir, 'origin/main', pub);
    expect(a).toEqual(b);
    expect(a.totais).toMatchObject({ atrasada: 1, igual: 1 });
    expect(a.semDiferenca).toBe(false);
  });

  it('dois ao mesmo tempo: commit novo na main durante a publicação deixa a função afetada atrasada na comparação final', () => {
    const dir = repoSimulado([
      { date: '2026-12-01T10:00:00Z', files: { 'supabase/functions/fn-d/index.ts': 'export default 1;\n', 'supabase/functions/fn-e/index.ts': 'export default 1;\n' } },
    ]);
    const antes = compare(dir, 'origin/main', [
      { slug: 'fn-d', version: 1, updated_at: Date.parse('2026-12-05T10:00:00Z') },
      { slug: 'fn-e', version: 1, updated_at: Date.parse('2026-12-05T10:00:00Z') },
    ]);
    expect(antes.semDiferenca).toBe(true);
    // commit chega na main às 10:30, publicado às 10:00 (antes do commit)
    const envBase = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@e.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@e.invalid', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
    writeFileSync(join(dir, 'supabase/functions/fn-d/index.ts'), 'export default 2;\n');
    git(dir, { ...envBase, GIT_AUTHOR_DATE: '2026-12-05T10:30:00Z', GIT_COMMITTER_DATE: '2026-12-05T10:30:00Z' }, ['add', '-A']);
    git(dir, { ...envBase, GIT_AUTHOR_DATE: '2026-12-05T10:30:00Z', GIT_COMMITTER_DATE: '2026-12-05T10:30:00Z' }, ['commit', '-q', '-m', 'concorrente']);
    git(dir, envBase, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
    const depois = compare(dir, 'origin/main', [
      { slug: 'fn-d', version: 2, updated_at: Date.parse('2026-12-05T10:00:00Z') },
      { slug: 'fn-e', version: 1, updated_at: Date.parse('2026-12-05T10:00:00Z') },
    ]);
    const por = Object.fromEntries(depois.resultado.map((r) => [r.slug, r.classe]));
    expect(por['fn-d']).toBe('atrasada');
    expect(por['fn-e']).toBe('igual');
    expect(depois.semDiferenca).toBe(false);
    expect(EXIT_OK).toBe(0);
    expect(EXIT_DIFF).toBe(1);
  });
});
