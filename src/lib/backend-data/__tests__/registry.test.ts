import { describe, expect, it } from 'vitest';

import { inferirTipo, montarFiltroBusca, escolherOrdenacao } from '@/hooks/admin/useBackendTable';
import { formatarCelula, linhasParaCsv } from '../format';
import { BACKEND_DATA_GROUPS, BACKEND_DATA_TABLES, findBackendTable } from '../registry';
import { colunaVisivel } from '../types';

describe('registro da Central de dados', () => {
  it('não repete tabela', () => {
    const nomes = BACKEND_DATA_TABLES.map((t) => t.tabela);
    expect(new Set(nomes).size).toBe(nomes.length);
  });

  it('toda tabela tem título, descrição e grupo existente', () => {
    const grupos = new Set(BACKEND_DATA_GROUPS.map((g) => g.id));
    for (const t of BACKEND_DATA_TABLES) {
      expect(t.titulo.length, t.tabela).toBeGreaterThan(2);
      expect(t.descricao.length, t.tabela).toBeGreaterThan(10);
      expect(grupos.has(t.grupo), t.tabela).toBe(true);
      expect(t.tabela, t.tabela).toMatch(/^[a-z][a-z0-9_]*$/);
    }
  });

  it('todo grupo tem ao menos uma tabela', () => {
    for (const g of BACKEND_DATA_GROUPS) {
      expect(
        BACKEND_DATA_TABLES.some((t) => t.grupo === g.id),
        g.id,
      ).toBe(true);
    }
  });

  it('não expõe tabela de custo ou de dados pessoais', () => {
    for (const proibida of ['markup_configurations', 'enriched_contacts', 'stock_daily_summary']) {
      expect(findBackendTable(proibida), proibida).toBeUndefined();
    }
  });

  it('findBackendTable devolve a tabela ou undefined', () => {
    expect(findBackendTable('paper_weights')?.titulo).toBe('Gramaturas de papel');
    expect(findBackendTable('nao_existe')).toBeUndefined();
    expect(findBackendTable(null)).toBeUndefined();
  });
});

describe('colunas sensíveis', () => {
  it.each(['access_token', 'password_hash', 'api_key', 'secret', 'jwt', 'otp_code'])(
    'esconde %s',
    (nome) => expect(colunaVisivel(nome)).toBe(false),
  );
  it.each(['name', 'created_at', 'token_count_total'.replace('token_count_total', 'titulo')])(
    'mostra %s',
    (nome) => expect(colunaVisivel(nome)).toBe(true),
  );
});

describe('helpers de leitura', () => {
  it('inferirTipo distingue uuid, data, número, texto, booleano e json', () => {
    expect(inferirTipo('3f1c9a7e-5b2d-4c8e-9a10-2b7d6e5f4a3c')).toBe('id');
    expect(inferirTipo('2026-12-07T01:00:00Z')).toBe('data');
    expect(inferirTipo(12)).toBe('numero');
    expect(inferirTipo('Caneta')).toBe('texto');
    expect(inferirTipo(true)).toBe('booleano');
    expect(inferirTipo({ a: 1 })).toBe('json');
  });

  it('montarFiltroBusca usa só colunas de texto e neutraliza a sintaxe', () => {
    const colunas = [
      { nome: 'id', tipo: 'id' as const },
      { nome: 'nome', tipo: 'texto' as const },
      { nome: 'criado', tipo: 'data' as const },
      { nome: 'slug', tipo: 'texto' as const },
    ];
    expect(montarFiltroBusca(colunas, 'a,b(c)%')).toBe('nome.ilike.%a b c%,slug.ilike.%a b c%');
    expect(montarFiltroBusca(colunas, '   ')).toBeNull();
    expect(montarFiltroBusca([{ nome: 'id', tipo: 'id' }], 'x')).toBeNull();
  });

  it('escolherOrdenacao respeita a dica quando a coluna existe e cai em created_at/id', () => {
    const cols = [
      { nome: 'id', tipo: 'id' as const },
      { nome: 'created_at', tipo: 'data' as const },
    ];
    const base = { tabela: 't', titulo: 'T', descricao: 'd', grupo: 'pipeline' as const };
    expect(
      escolherOrdenacao({ ...base, ordenarPor: 'inexistente', decrescente: true }, cols),
    ).toEqual({
      coluna: 'created_at',
      decrescente: true,
    });
    expect(escolherOrdenacao(base, [{ nome: 'id', tipo: 'id' }]).coluna).toBe('id');
    expect(escolherOrdenacao(base, []).coluna).toBeNull();
  });

  it('formatarCelula e linhasParaCsv', () => {
    expect(formatarCelula(null)).toBe('—');
    expect(formatarCelula(true)).toBe('sim');
    expect(formatarCelula({ a: 1 })).toBe('{"a":1}');
    expect(formatarCelula('x'.repeat(200)).length).toBe(80);
    const csv = linhasParaCsv(
      ['a', 'b'],
      [
        { a: 'x;y', b: 'ok' },
        { a: 'q"r', b: null },
      ],
    );
    expect(csv.startsWith('﻿a;b\n')).toBe(true);
    expect(csv).toContain('"x;y";ok');
    expect(csv).toContain('"q""r";');
  });
});
