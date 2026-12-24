import { describe, expect, it } from 'vitest';
import { renderNotificationTemplate } from './template.ts';

const quoteApproved = {
  subject: 'Orçamento {{quote_number}} aprovado!',
  body_template:
    'Parabéns! O cliente aprovou o orçamento {{quote_number}} no valor de {{ total }}.',
};

describe('renderNotificationTemplate', () => {
  it('renderiza subject como title e body_template como message', () => {
    const r = renderNotificationTemplate(quoteApproved, { quote_number: 'Q-1', total: 'R$ 10,00' });
    expect(r).toEqual({
      ok: true,
      title: 'Orçamento Q-1 aprovado!',
      message: 'Parabéns! O cliente aprovou o orçamento Q-1 no valor de R$ 10,00.',
    });
  });

  it('lista as variáveis usadas e ausentes', () => {
    const r = renderNotificationTemplate(quoteApproved, { quote_number: 'Q-1' });
    expect(r).toEqual({ ok: false, missing: ['total'] });
  });

  it('variável extra ou declarada e não usada não é erro', () => {
    const r = renderNotificationTemplate(
      { subject: 'Novo membro adicionado', body_template: '{{user_name}} entrou.' },
      { user_name: 'Ana', org_name: 'Promo' },
    );
    expect(r).toEqual({ ok: true, title: 'Novo membro adicionado', message: 'Ana entrou.' });
  });

  it('aceita número e boolean e não reinterpreta {{}} dentro do valor', () => {
    const r = renderNotificationTemplate(
      { subject: null, body_template: '{{a}} / {{b}} / {{c}}' },
      { a: 3, b: false, c: '{{a}}' },
    );
    expect(r).toEqual({ ok: true, title: '3 / false / {{a}}', message: '3 / false / {{a}}' });
  });

  it('sem subject, title cai para a mensagem e respeita os limites de tamanho', () => {
    const r = renderNotificationTemplate({ subject: null, body_template: 'x'.repeat(6000) }, {});
    expect(r.ok && r.title.length).toBe(500);
    expect(r.ok && r.message.length).toBe(5000);
  });
});
