/**
 * Guarda de órfãos entre `supabase/functions/` e o que está no ar.
 *
 * Edge function **não sobe sozinha**: `deploy-edge-functions.yml:42-43` removeu o
 * deploy automático em push (E34), então cada função só chega em produção por
 * `workflow_dispatch` + portão `Production`. Nada no projeto comparava as duas
 * pontas, e o custo apareceu: em 18/12/2026 havia 115 funções no repo e 111 no
 * Supabase, com **cinco funcionalidades mudas em produção** — `freight-quote`
 * (cotação de frete, chamada por `freightQuoteService.ts:92`), `run-workflow`
 * (`useWorkflows.ts:259`), `dp-colaboradores-bridge` (`useDpColaboradores.ts:29`),
 * `app-vitals-ingest` (`vitalsIngest.ts:77`) e `ci-vitality-monitor` (cron da
 * migration `20261224170000`). Todas mergeadas em PRs reais, nenhuma deployada.
 * E, no sentido inverso, cinco funções rodando em produção sem fonte no repo.
 *
 * `supabase/EDGE_FUNCTIONS_INVENTARIO.json` é a **intenção declarada**: o que
 * deve estar no ar, o que falta subir e o que sobra lá. Este teste trava as duas
 * pontas contra esse inventário, do mesmo jeito que os baselines de lint travam
 * regressão: função nova no repo reprova até alguém declarar se ela já subiu ou
 * está pendente, e item pendente que já subiu reprova para a lista não apodrecer.
 *
 * O inventário não se atualiza sozinho — é esse o ponto. Quem mexe em
 * `supabase/functions/` tem de dizer o que acontece com o deploy, e o revisor vê.
 *
 * Atualizar depois de um deploy: mova o slug de `pendentes_de_deploy` para
 * `deployadas`. Depois de apagar uma função de produção: tire-a de
 * `vivas_sem_fonte`.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const DIRETORIO = 'supabase/functions';
const INVENTARIO = 'supabase/EDGE_FUNCTIONS_INVENTARIO.json';

/** Pastas que não são edge function deployável. */
const NAO_E_FUNCAO = new Set(['_shared', 'tests']);

interface Inventario {
  deployadas: string[];
  pendentes_de_deploy: Record<string, string>;
  vivas_sem_fonte: Record<string, string>;
}

function funcoesDoRepo(): string[] {
  return readdirSync(DIRETORIO, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !NAO_E_FUNCAO.has(e.name))
    .filter((e) => existsSync(join(DIRETORIO, e.name, 'index.ts')))
    .map((e) => e.name)
    .sort();
}

const inventario = JSON.parse(readFileSync(INVENTARIO, 'utf8')) as Inventario;
const pendentes = Object.keys(inventario.pendentes_de_deploy);
const semFonte = Object.keys(inventario.vivas_sem_fonte);

describe('edge functions: repo e produção não deixam órfão', () => {
  it('toda função do repo está declarada — deployada ou pendente de deploy', () => {
    const declaradas = new Set([...inventario.deployadas, ...pendentes]);
    const naoDeclaradas = funcoesDoRepo().filter((fn) => !declaradas.has(fn));

    expect(naoDeclaradas).toEqual([]);
  });

  it('toda função declarada como deployada tem fonte no repo', () => {
    const noRepo = new Set(funcoesDoRepo());
    const semCodigo = inventario.deployadas.filter((fn) => !noRepo.has(fn));

    expect(semCodigo).toEqual([]);
  });

  it('o que está pendente de deploy existe mesmo no repo', () => {
    const noRepo = new Set(funcoesDoRepo());
    const fantasmas = pendentes.filter((fn) => !noRepo.has(fn));

    expect(fantasmas).toEqual([]);
  });

  it('nada aparece em duas listas ao mesmo tempo', () => {
    const todas = [...inventario.deployadas, ...pendentes, ...semFonte];
    const repetidos = [...new Set(todas.filter((s, i) => todas.indexOf(s) !== i))].sort();

    expect(repetidos).toEqual([]);
  });

  it('toda pendência e todo órfão trazem o motivo escrito', () => {
    const semMotivo = [
      ...Object.entries(inventario.pendentes_de_deploy),
      ...Object.entries(inventario.vivas_sem_fonte),
    ]
      .filter(([, motivo]) => motivo.trim().length < 20)
      .map(([slug]) => slug)
      .sort();

    expect(semMotivo).toEqual([]);
  });
});
