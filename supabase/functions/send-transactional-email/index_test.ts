import { assert, assertEquals } from 'jsr:@std/assert@1';
import { buildEmailContent } from './index.ts';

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
