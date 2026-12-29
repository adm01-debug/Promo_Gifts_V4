import { assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { alertStuckLoops } from './stuck-loop-alert.ts';

function fakeClient() {
  const inserted: { user_id: string; message: string }[] = [];
  const client = {
    from: (table: string) => ({
      select: () => ({
        in: () => Promise.resolve({ data: [{ user_id: 'a' }, { user_id: 'a' }], error: null }),
      }),
      insert: (rows: { user_id: string; message: string }[]) => {
        assertEquals(table, 'workspace_notifications');
        inserted.push(...rows);
        return Promise.resolve({ error: null });
      },
    }),
  };
  return { inserted, client: client as unknown as Parameters<typeof alertStuckLoops>[0] };
}

Deno.test('sem laço abortado não avisa ninguém', async () => {
  const { client, inserted } = fakeClient();
  await alertStuckLoops(client, []);
  assertEquals(inserted.length, 0);
});

Deno.test('laço abortado avisa cada responsável uma vez', async () => {
  const { client, inserted } = fakeClient();
  await alertStuckLoops(client, ['externo: is_new']);
  assertEquals(inserted.length, 1);
  assertStringIncludes(inserted[0]?.message ?? '', 'externo: is_new');
});
