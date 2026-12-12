import { describe, expect, it } from 'vitest';
import type { Magazine } from '@/types/magazine';
import {
  DEFAULT_MAGAZINE_TITLE,
  resolveInitialStep,
  type StepId,
} from '../stepValidation';

const STEPS: StepId[] = ['identity', 'products', 'content', 'design', 'layout'];

function magazine(overrides: Partial<Magazine> = {}): Magazine {
  return {
    id: 'm1',
    title: 'Revista teste',
    items: [{ id: 'i1' }, { id: 'i2' }],
    branding: {},
    content: {},
    templateId: null,
    ...overrides,
  } as unknown as Magazine;
}

describe('resolveInitialStep', () => {
  it('revista vazia abre em Identidade', () => {
    expect(resolveInitialStep(magazine({ title: '', items: [] }), STEPS)).toBe('identity');
  });

  it('sem produtos abre em Produtos', () => {
    expect(resolveInitialStep(magazine({ items: [] }), STEPS)).toBe('products');
  });

  it('revista com o título padrão abre em Identidade, para ganhar nome', () => {
    expect(resolveInitialStep(magazine({ title: DEFAULT_MAGAZINE_TITLE }), STEPS)).toBe('identity');
  });

  it('revista completa abre em Layout & Gerar', () => {
    expect(resolveInitialStep(magazine(), STEPS)).toBe('layout');
  });
});
