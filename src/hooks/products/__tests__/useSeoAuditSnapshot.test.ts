import { describe, expect, it } from 'vitest';

import { paraLinhaDeAuditoria } from '../useSeoAuditSnapshot';

/**
 * A fonte do painel passou a ser `public.product_seo` (satélite, uma linha por
 * produto), porque `public.seo_audit_log` virou `archive.seo_audit_log` e o
 * PostgREST só expõe `public`. O mapeador garante que o painel siga lendo a
 * mesma forma de linha sem precisar mudar.
 */
describe('paraLinhaDeAuditoria', () => {
  it('traduz a linha da satélite para a forma que o painel lê', () => {
    expect(
      paraLinhaDeAuditoria({
        product_id: '11111111-1111-1111-1111-111111111111',
        seo_score: 37,
        seo_issues: ['Sem imagens cadastradas'],
        seo_last_audit_at: '2026-07-16 05:30:00+00',
        meta_title: 'Mochila Executiva',
        products: { slug: 'mochila-executiva' },
      }),
    ).toEqual({
      entity_id: '11111111-1111-1111-1111-111111111111',
      entity_type: 'product',
      seo_score: 37,
      previous_score: null,
      issues: ['Sem imagens cadastradas'],
      meta_snapshot: { meta_title: 'Mochila Executiva', slug: 'mochila-executiva' },
      audited_at: '2026-07-16 05:30:00+00',
      audit_trigger: null,
    });
  });

  it('aceita o embed do PostgREST vindo como lista', () => {
    const linha = paraLinhaDeAuditoria({
      product_id: '22222222-2222-2222-2222-222222222222',
      seo_score: null,
      seo_issues: null,
      seo_last_audit_at: null,
      meta_title: null,
      products: [{ slug: 'caneta-metal' }],
    });

    expect(linha.meta_snapshot).toEqual({ meta_title: null, slug: 'caneta-metal' });
  });

  it('não inventa slug quando o produto não veio junto', () => {
    const linha = paraLinhaDeAuditoria({
      product_id: '33333333-3333-3333-3333-333333333333',
      seo_score: 92,
      seo_issues: [],
      seo_last_audit_at: '2026-07-16 05:30:00+00',
      meta_title: 'Caderno A5',
      products: null,
    });

    expect(linha.meta_snapshot).toEqual({ meta_title: 'Caderno A5', slug: null });
  });
});
