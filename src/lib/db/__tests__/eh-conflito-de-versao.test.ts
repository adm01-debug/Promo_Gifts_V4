import { describe, expect, it } from 'vitest';
import { ehConflitoDeVersao } from '@/lib/db/eh-conflito-de-versao';

describe('ehConflitoDeVersao', () => {
  it('reconhece o codigo antigo do Postgres (40001)', () => {
    expect(ehConflitoDeVersao({ code: '40001', message: 'could not serialize access' })).toBe(true);
  });

  it('reconhece o codigo que o banco devolve desde a migration 20270103205700 (PT409)', () => {
    expect(ehConflitoDeVersao({ code: 'PT409', message: 'could not serialize access' })).toBe(true);
  });

  it('nao trata outro erro como conflito', () => {
    expect(ehConflitoDeVersao({ code: '23514', message: 'snapshot divergente' })).toBe(false);
    expect(ehConflitoDeVersao({ code: 'P0002', message: 'nao encontrada' })).toBe(false);
    expect(ehConflitoDeVersao({ message: 'sem codigo' })).toBe(false);
    expect(ehConflitoDeVersao(null)).toBe(false);
    expect(ehConflitoDeVersao(undefined)).toBe(false);
    expect(ehConflitoDeVersao('PT409')).toBe(false);
  });
});
