import { describe, expect, it } from 'vitest';
import { coversByRepoOnly, patternCovers, runStatic } from '../../scripts/check-actions-policy.mjs';

/**
 * Este gate existe por causa do incidente de 2026-12-01: `allowed_actions` ficou
 * em `local_only`, 100% dos runs morreram em `startup_failure` antes de criar
 * job, e as PRs apareceram SEM check nenhum — ausência de check, não check
 * vermelho. Ver docs/postmortems/POSTMORTEM_2026-12-02_ACTIONS_LOCAL_ONLY.md.
 *
 * O erro que a revisão adversarial achou na primeira versão era da mesma
 * família: `patternCovers` comparava só `owner` e `repo`, então uma action em
 * subdiretório passava como "coberta" e o run morreria em `startup_failure` de
 * novo — com o gate verde. Estes casos travam o contrato.
 */
describe('patternCovers', () => {
  it('casa owner/repo exato e com curinga', () => {
    expect(patternCovers('oven-sh/setup-bun@*', 'oven-sh/setup-bun')).toBe(true);
    expect(patternCovers('oven-sh/setup-bun@v2', 'oven-sh/setup-bun')).toBe(true);
    expect(patternCovers('oven-sh/*@*', 'oven-sh/setup-bun')).toBe(true);
    expect(patternCovers('*/setup-bun@*', 'oven-sh/setup-bun')).toBe(true);
    expect(patternCovers('*/*@*', 'oven-sh/setup-bun')).toBe(true);
  });

  it('não casa owner ou repo diferente', () => {
    expect(patternCovers('oven-sh/setup-bun@*', 'outro/setup-bun')).toBe(false);
    expect(patternCovers('oven-sh/setup-bun@*', 'oven-sh/outro')).toBe(false);
  });

  it('NÃO dá um padrão de repositório como cobrindo o subdiretório', () => {
    // O bug corrigido: antes isto devolvia true e o gate ficava verde.
    expect(patternCovers('acme/tools@*', 'acme/tools/sub-action')).toBe(false);
    expect(patternCovers('acme/*@*', 'acme/tools/sub-action')).toBe(false);
  });

  it('casa o subdiretório quando o padrão tem o caminho completo', () => {
    expect(patternCovers('acme/tools/sub-action@*', 'acme/tools/sub-action')).toBe(true);
    expect(patternCovers('acme/tools/*@*', 'acme/tools/sub-action')).toBe(true);
    expect(patternCovers('acme/tools/outra@*', 'acme/tools/sub-action')).toBe(false);
  });

  it('recusa padrão ou uso degenerado em vez de chutar', () => {
    expect(patternCovers('acme', 'acme/tools')).toBe(false);
    expect(patternCovers('acme/tools@*', 'acme')).toBe(false);
    expect(patternCovers('', 'acme/tools')).toBe(false);
  });
});

describe('coversByRepoOnly', () => {
  it('identifica o subdiretório coberto apenas pelo padrão de repositório', () => {
    expect(coversByRepoOnly('acme/tools@*', 'acme/tools/sub-action')).toBe(true);
    expect(coversByRepoOnly('acme/*@*', 'acme/tools/sub-action')).toBe(true);
  });

  it('é falso para uso sem subdiretório (aí patternCovers já decide)', () => {
    expect(coversByRepoOnly('acme/tools@*', 'acme/tools')).toBe(false);
  });

  it('é falso quando o padrão não cobre nem o repositório', () => {
    expect(coversByRepoOnly('outro/tools@*', 'acme/tools/sub-action')).toBe(false);
  });
});

describe('runStatic', () => {
  const policy = (patterns) => ({ selected_actions: { patterns_allowed: patterns } });

  it('aprova quando todo uso tem padrão de caminho completo', () => {
    const used = new Map([['oven-sh/setup-bun', new Set(['.github/workflows/a.yml'])]]);
    const r = runStatic(policy(['oven-sh/setup-bun@*']), used);
    expect(r.uncovered).toEqual([]);
    expect(r.repoOnly).toEqual([]);
    expect(r.unused).toEqual([]);
  });

  it('acusa uso sem nenhum padrão — é o que evita o startup_failure', () => {
    const used = new Map([['acme/tools', new Set(['.github/workflows/a.yml'])]]);
    const r = runStatic(policy(['outro/coisa@*']), used);
    expect(r.uncovered).toEqual([
      { action: 'acme/tools', usedIn: ['.github/workflows/a.yml'] },
    ]);
  });

  it('subdiretório coberto só por padrão de repo vira "a conferir", não "coberto" nem falha', () => {
    const used = new Map([['acme/tools/sub-action', new Set(['.github/workflows/a.yml'])]]);
    const r = runStatic(policy(['acme/tools@*']), used);
    // Não é falha (a semântica do GitHub para subdiretório não é documentada)...
    expect(r.uncovered).toEqual([]);
    // ...mas também não passa calado como coberto.
    expect(r.repoOnly).toEqual([
      { action: 'acme/tools/sub-action', usedIn: ['.github/workflows/a.yml'] },
    ]);
  });

  it('padrão de repo que só serve a um subdiretório não entra em "não usados"', () => {
    // Senão a drenagem de permissão a mais sugeriria removê-lo e derrubaria o run.
    const used = new Map([['acme/tools/sub-action', new Set(['.github/workflows/a.yml'])]]);
    expect(runStatic(policy(['acme/tools@*']), used).unused).toEqual([]);
  });

  it('reporta padrão que não serve a nenhum uso', () => {
    const used = new Map([['acme/tools', new Set(['.github/workflows/a.yml'])]]);
    expect(runStatic(policy(['acme/tools@*', 'orfao/x@*']), used).unused).toEqual(['orfao/x@*']);
  });

  it('sem patterns_allowed, todo uso de terceiro fica descoberto', () => {
    const used = new Map([['acme/tools', new Set(['.github/workflows/a.yml'])]]);
    expect(runStatic({}, used).uncovered).toHaveLength(1);
  });
});
