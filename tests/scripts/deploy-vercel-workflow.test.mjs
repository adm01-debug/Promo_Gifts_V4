/**
 * Publicação manual na Vercel: para onde o retorno volta e em que casos ele roda.
 */
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import yaml from 'js-yaml';
import { afterEach, describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../..');
const workflow = yaml.load(readFileSync(join(ROOT, '.github/workflows/deploy-vercel.yml'), 'utf8'));
const { deploy } = workflow.jobs;
const step = (name) => deploy.steps.find((s) => s.name === name);
const temporarios = [];

afterEach(() => {
  for (const dir of temporarios.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** Roda o passo com `curl` e `jq` de mentira: `curl` responde o que o teste mandar. */
function snapshot({ curl, org = 'team_x' }) {
  const dir = mkdtempSync(join(tmpdir(), 'vercel-prev-'));
  temporarios.push(dir);
  const output = join(dir, 'out.txt');
  writeFileSync(output, '');
  writeFileSync(join(dir, 'curl'), `#!/bin/bash\necho "$*" >> "${dir}/args.txt"\n${curl}\n`);
  writeFileSync(join(dir, 'jq'), '#!/bin/bash\nsed -n \'s/.*"url":"\\([^"]*\\)".*/\\1/p\'\n');
  chmodSync(join(dir, 'curl'), 0o755);
  chmodSync(join(dir, 'jq'), 0o755);
  const result = spawnSync('bash', ['-c', step('Snapshot current production deploy').run], {
    env: {
      PATH: `${dir}:${process.env.PATH}`,
      GITHUB_OUTPUT: output,
      VERCEL_ORG_ID: org,
      VERCEL_TOKEN: 't',
    },
    encoding: 'utf8',
  });
  return {
    status: result.status,
    output: readFileSync(output, 'utf8'),
    args: readFileSync(join(dir, 'args.txt'), 'utf8'),
  };
}

describe('deploy-vercel: deploy para onde voltar', () => {
  it('é o que responde pelo domínio de produção', () => {
    const r = snapshot({ curl: 'echo \'{"url":"app-atual.vercel.app"}\'' });
    expect(r.status).toBe(0);
    expect(r.output).toBe('url=https://app-atual.vercel.app\n');
    expect(r.args).toContain('/v13/deployments/www.promogifts.com.br?teamId=team_x');
  });

  it('sem conseguir ler o domínio, para antes de publicar', () => {
    expect(snapshot({ curl: 'exit 22' }).status).toBe(1);
  });
});

describe('deploy-vercel: o retorno roda também quando o tempo estoura', () => {
  it('cobre falha e cancelamento depois que a publicação começou', () => {
    const condicao = step('Rollback to previous production').if;
    expect(condicao).toContain('cancelled()');
    expect(condicao).toContain('failure()');
    expect(condicao).toContain("steps.deploy_prod.outcome != 'skipped'");
  });

  it('o teto do job sobra para publicar, testar e voltar', () => {
    const passos =
      step('Deploy to Vercel (production)')['timeout-minutes'] +
      step('Smoke test new production deploy')['timeout-minutes'];
    expect(deploy['timeout-minutes']).toBeGreaterThanOrEqual(passos + 10);
  });

  it('o token da Vercel não fica no ambiente do workflow inteiro', () => {
    expect(workflow.env).not.toHaveProperty('VERCEL_TOKEN');
    expect(step('Build (production)').env).toBeUndefined();
  });
});
