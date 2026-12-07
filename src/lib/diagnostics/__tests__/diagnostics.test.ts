import { describe, expect, it } from 'vitest';

import { BACKEND_DIAGNOSTICOS, DIAGNOSTICO_GRUPOS, diagnosticosVisiveis } from '../registry';
import { colunasDe, paraLinhas, paraMetricas, textoDaCelula, tomDoStatus } from '../shape';

describe('registro de diagnósticos', () => {
  it('não repete RPC', () => {
    const nomes = BACKEND_DIAGNOSTICOS.map((d) => d.rpc);
    expect(new Set(nomes).size).toBe(nomes.length);
  });

  it('todo diagnóstico tem título, descrição, grupo válido e formato', () => {
    const grupos = new Set(DIAGNOSTICO_GRUPOS.map((g) => g.id));
    for (const d of BACKEND_DIAGNOSTICOS) {
      expect(d.rpc, d.rpc).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(d.titulo.length, d.rpc).toBeGreaterThan(3);
      expect(d.descricao.length, d.rpc).toBeGreaterThan(15);
      expect(grupos.has(d.grupo), d.rpc).toBe(true);
      expect(['json', 'tabela'], d.rpc).toContain(d.formato);
    }
  });

  it('não registra função que escreve nem que exige argumento', () => {
    const proibidos = [
      'ownership_audit',
      'debug_automations',
      'get_mcp_key_status',
      'fn_insights_cache_count',
      'refresh_materialized_views',
      'fn_refresh_media_health',
      'fn_get_product_accessories',
      'get_variant_with_suppliers',
      'fn_product_market_intelligence',
    ];
    for (const rpc of proibidos) {
      expect(
        BACKEND_DIAGNOSTICOS.some((d) => d.rpc === rpc),
        rpc,
      ).toBe(false);
    }
  });

  it('diagnóstico marcado como dev só aparece para dev', () => {
    const paraDev = diagnosticosVisiveis(true);
    const paraAdmin = diagnosticosVisiveis(false);
    expect(paraDev.length).toBeGreaterThan(paraAdmin.length);
    expect(paraAdmin.every((d) => !d.apenasDev)).toBe(true);
    expect(paraDev.some((d) => d.rpc === 'fn_dev_medallion_health')).toBe(true);
    expect(paraAdmin.some((d) => d.rpc === 'fn_dev_medallion_health')).toBe(false);
  });

  it('diagnóstico de dado de toda a equipe, trilha de segurança ou autoteste é restrito a dev', () => {
    for (const rpc of [
      'fn_get_conversion_funnel',
      'fn_get_navigation_patterns',
      'get_step_up_audit',
      'fn_test_dimension_parsers',
    ]) {
      const d = BACKEND_DIAGNOSTICOS.find((x) => x.rpc === rpc);
      expect(d, rpc).toBeDefined();
      expect(d?.apenasDev, rpc).toBe(true);
    }
  });

  it('todo grupo tem ao menos um diagnóstico', () => {
    for (const g of DIAGNOSTICO_GRUPOS) {
      expect(
        BACKEND_DIAGNOSTICOS.some((d) => d.grupo === g.id),
        g.id,
      ).toBe(true);
    }
  });
});

describe('normalização do resultado', () => {
  it('paraLinhas aceita lista, objeto único e descarta o resto', () => {
    expect(paraLinhas([{ a: 1 }, null, 5, { b: 2 }])).toEqual([{ a: 1 }, { b: 2 }]);
    expect(paraLinhas({ a: 1 })).toEqual([{ a: 1 }]);
    expect(paraLinhas(null)).toEqual([]);
    expect(paraLinhas('texto')).toEqual([]);
  });

  it('colunasDe une as chaves de todas as linhas, na ordem de aparição', () => {
    expect(colunasDe([{ a: 1 }, { b: 2, a: 3 }, { c: 4 }])).toEqual(['a', 'b', 'c']);
    expect(colunasDe([])).toEqual([]);
  });

  it('textoDaCelula trata nulo, booleano e objeto', () => {
    expect(textoDaCelula(null)).toBe('—');
    expect(textoDaCelula(undefined)).toBe('—');
    expect(textoDaCelula(false)).toBe('não');
    expect(textoDaCelula(true)).toBe('sim');
    expect(textoDaCelula({ a: 1 })).toBe('{"a":1}');
    expect(textoDaCelula(0)).toBe('0');
  });

  it('paraMetricas achata objeto aninhado e resume listas', () => {
    expect(
      paraMetricas({
        total: 10,
        rls: { habilitada: true, tabelas: 3 },
        papeis: ['dev', 'admin'],
        politicas: [{ nome: 'p1' }, { nome: 'p2' }],
      }),
    ).toEqual([
      { chave: 'total', valor: '10' },
      { chave: 'rls.habilitada', valor: 'sim' },
      { chave: 'rls.tabelas', valor: '3' },
      { chave: 'papeis', valor: 'dev, admin' },
      { chave: 'politicas', valor: '2 item(ns)' },
    ]);
    expect(paraMetricas(null)).toEqual([{ chave: 'valor', valor: '—' }]);
    expect(paraMetricas(undefined)).toEqual([]);
  });

  it('tomDoStatus classifica os textos que o banco devolve', () => {
    expect(tomDoStatus('OK')).toBe('ok');
    expect(tomDoStatus('PASS')).toBe('ok');
    expect(tomDoStatus(true)).toBe('ok');
    expect(tomDoStatus('FAIL')).toBe('erro');
    expect(tomDoStatus('CRITICAL')).toBe('erro');
    expect(tomDoStatus('WARN')).toBe('alerta');
    expect(tomDoStatus('pendente')).toBe('alerta');
    expect(tomDoStatus('qualquer coisa')).toBe('neutro');
    expect(tomDoStatus(null)).toBe('neutro');
  });
});
