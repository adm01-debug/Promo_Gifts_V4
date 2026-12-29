import { assert } from 'jsr:@std/assert@1';
import { SendTransactionalEmailSchemas } from '../_shared/contracts/schemas/send-transactional-email.ts';

Deno.test('orçamento não sai por link público: o evento antigo é recusado', () => {
  const recusado = Object.values(SendTransactionalEmailSchemas.versions).every(
    (schema) =>
      !schema.safeParse({
        event_type: 'quote_approval_link',
        recipient_email: 'cliente@exemplo.test',
        data: { approval_url: 'https://exemplo.test/aprovacao/abc' },
      }).success,
  );
  assert(recusado);
});
