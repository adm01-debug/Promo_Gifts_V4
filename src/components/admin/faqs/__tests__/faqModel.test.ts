import { describe, expect, it } from 'vitest';
import {
  EMPTY_FAQ_FORM,
  buildFaqJsonLd,
  parseKeywords,
  toFaqPayload,
  validateFaq,
  type FaqForm,
} from '../faqModel';

function form(over: Partial<FaqForm>): FaqForm {
  return { ...EMPTY_FAQ_FORM, question: 'Qual o prazo?', answer: 'Dez dias.', ...over };
}

describe('validateFaq', () => {
  it('aceita FAQ geral completa', () => {
    expect(validateFaq(form({}))).toEqual({});
  });

  it('exige pergunta e resposta', () => {
    const e = validateFaq(form({ question: ' ', answer: '' }));
    expect(e.question).toBeDefined();
    expect(e.answer).toBeDefined();
  });

  it('escopo produto exige produto e categoria exige categoria', () => {
    expect(validateFaq(form({ faq_scope: 'product' })).product_id).toBeDefined();
    expect(validateFaq(form({ faq_scope: 'product', product_id: 'p1' })).product_id).toBeUndefined();
    expect(validateFaq(form({ faq_scope: 'category' })).category_id).toBeDefined();
  });

  it('recusa ordem negativa', () => {
    expect(validateFaq(form({ display_order: '-2' })).display_order).toBeDefined();
  });
});

describe('toFaqPayload', () => {
  it('zera o vínculo que não pertence ao escopo', () => {
    const payload = toFaqPayload(
      form({ faq_scope: 'category', product_id: 'p1', category_id: 'c1' }),
    );
    expect(payload.product_id).toBeNull();
    expect(payload.category_id).toBe('c1');
  });

  it('normaliza palavras-chave sem repetir', () => {
    expect(parseKeywords(' Prazo, prazo ,frete,, ')).toEqual(['prazo', 'frete']);
  });
});

describe('buildFaqJsonLd', () => {
  it('devolve null sem FAQs e FAQPage com elas', () => {
    expect(buildFaqJsonLd([])).toBeNull();
    expect(buildFaqJsonLd([{ question: 'P?', answer: 'R.' }])).toEqual({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        { '@type': 'Question', name: 'P?', acceptedAnswer: { '@type': 'Answer', text: 'R.' } },
      ],
    });
  });
});
