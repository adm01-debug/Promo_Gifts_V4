import { assert, assertEquals } from 'jsr:@std/assert@1';
import { buildEmailContent } from './index.ts';

Deno.test('quote_approval_link: assunto e botao levam o link do orcamento', () => {
  const { subject, html } = buildEmailContent({
    event_type: 'quote_approval_link',
    recipient_email: 'cliente@empresa.com',
    recipient_name: 'Maria',
    data: {
      quote_number: 'ORC-123',
      total: 1500.5,
      valid_until: '2027-01-05',
      approval_url: 'https://app.promo.com/aprovacao/tok123',
    },
  });

  assertEquals(subject.includes('ORC-123'), true);
  assertEquals(html.includes('Maria'), true);
  assertEquals(html.includes('https://app.promo.com/aprovacao/tok123'), true);
  assertEquals(html.includes('2027-01-05'), true);
});

Deno.test('quote_approval_link: aspas no link nao quebram o atributo href', () => {
  const { html } = buildEmailContent({
    event_type: 'quote_approval_link',
    recipient_email: 'cliente@empresa.com',
    data: { quote_number: 'ORC-9', approval_url: 'https://x/a"b' },
  });
  assert(html.includes('&quot;'));
  assert(!html.includes('a"b'));
});

Deno.test('quote_sent: leva itens, total e validade, com texto escapado', () => {
  const { html } = buildEmailContent({
    event_type: 'quote_sent',
    recipient_email: 'cliente@empresa.com',
    recipient_name: 'Maria <b>',
    data: {
      quote_number: '10/26',
      total: '1.500,50',
      valid_until: '05/01/2027',
      seller_name: 'Ana',
      items: [{ name: 'Caneca "azul" <script>', quantity: 100, total: '1.500,50' }],
    },
  });
  assert(html.includes('Caneca &quot;azul&quot; &lt;script&gt;'));
  assert(html.includes('Maria &lt;b&gt;'));
  assert(html.includes('1.500,50') && html.includes('05/01/2027') && html.includes('Ana'));
});

Deno.test('quote_sent: chamada antiga, só com numero e total, continua valendo', () => {
  const { html } = buildEmailContent({
    event_type: 'quote_sent',
    recipient_email: 'cliente@empresa.com',
    data: { quote_number: '10/26', total: 99 },
  });
  assert(html.includes('R$ 99'));
  assert(!html.includes('<table') && !html.includes('Válida'));
});
