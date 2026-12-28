/**
 * Acesso ao banco da geração automática (service_role).
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';
import {
  FUNCTION_NAME,
  type GastoRow,
  MODEL,
  readConfig,
  SETTINGS_KEY,
  STATE_KEY,
} from './logic.ts';
import type { ItemFila, Lancamento, Produto, Store } from './run.ts';

const PAGINA = 1000;

function conferir<T>(resultado: { data: T; error: { message: string } | null }): T {
  if (resultado.error) throw new Error(resultado.error.message);
  return resultado.data;
}

const campo = (obj: unknown, nome: string): unknown =>
  typeof obj === 'object' && obj !== null ? Reflect.get(obj, nome) : undefined;
const txt = (v: unknown): string => (typeof v === 'string' ? v : '');
const txtOuNulo = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const objeto = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v)) : {};
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

const linhaDoLancamento = (l: Lancamento) => ({
  function_name: FUNCTION_NAME,
  model: MODEL,
  status: l.status,
  estimated_cost_usd: l.custo,
  input_tokens: l.entrada,
  output_tokens: l.saida,
  total_tokens: l.entrada + l.saida,
  duration_ms: l.duracaoMs,
  error_message: l.erro,
  metadata: l.metadata,
});

export function criarStore(db: SupabaseClient): Store {
  const atualizarFila = async (id: string, valores: Record<string, unknown>) => {
    const agora = new Date().toISOString();
    conferir(
      await db
        .from('ai_enrichment_queue')
        .update({ ...valores, locked_at: null, locked_by: null, updated_at: agora })
        .eq('id', id),
    );
  };

  return {
    async loadConfig() {
      const linha = conferir(
        await db.from('system_settings').select('value').eq('key', SETTINGS_KEY).maybeSingle(),
      );
      return readConfig(campo(linha, 'value'));
    },

    async saveState(estado) {
      conferir(
        await db.from('system_settings').upsert(
          {
            key: STATE_KEY,
            value: estado,
            description: 'Última execução da geração automática de texto de produto',
            updated_at: estado.em,
          },
          { onConflict: 'key' },
        ),
      );
    },

    async gastos() {
      const linhas: GastoRow[] = [];
      for (let de = 0; ; de += PAGINA) {
        const pagina = lista(
          conferir(
            await db
              .from('ai_usage_logs')
              .select('estimated_cost_usd, created_at, metadata')
              .eq('function_name', FUNCTION_NAME)
              .order('created_at', { ascending: true })
              .order('id', { ascending: true })
              .range(de, de + PAGINA - 1),
          ),
        );
        for (const row of pagina) {
          linhas.push({
            custo: Number(campo(row, 'estimated_cost_usd')) || 0,
            criadoEm: txt(campo(row, 'created_at')),
            carga: campo(campo(row, 'metadata'), 'carga') === 'inicial' ? 'inicial' : 'diaria',
          });
        }
        if (pagina.length < PAGINA) return linhas;
      }
    },

    async dequeue(lote) {
      const retirados = lista(
        conferir(
          await db.rpc('fn_dequeue_ai_enrichment', {
            p_batch_size: lote,
            p_locked_by: FUNCTION_NAME,
            p_enrichment_type: 'all',
          }),
        ),
      );
      const ids = retirados.map((r) => txt(campo(r, 'queue_id'))).filter(Boolean);
      if (ids.length === 0) return [];
      const linhas = lista(
        conferir(
          await db
            .from('ai_enrichment_queue')
            .select(
              'id, product_id, enrichment_type, attempts, max_attempts, created_at, last_error',
            )
            .in('id', ids)
            .order('created_at', { ascending: true }),
        ),
      );
      return linhas.map((r): ItemFila => ({
        id: txt(campo(r, 'id')),
        productId: txt(campo(r, 'product_id')),
        tipo: txt(campo(r, 'enrichment_type')),
        tentativas: Number(campo(r, 'attempts')) || 0,
        maxTentativas: Number(campo(r, 'max_attempts')) || 3,
        criadoEm: txt(campo(r, 'created_at')),
        ultimoErro: txtOuNulo(campo(r, 'last_error')),
      }));
    },

    async produtos(ids) {
      if (ids.length === 0) return [];
      const linhas = lista(
        conferir(
          await db
            .from('products')
            .select(
              'id, name, ai_title, ai_description, ai_summary, locked_fields, sku, supplier_reference',
            )
            .in('id', ids)
            .eq('is_active', true)
            .eq('is_deleted', false),
        ),
      );
      return linhas.map((r): Produto => ({
        id: txt(campo(r, 'id')),
        nome: txt(campo(r, 'name')),
        titulo: txtOuNulo(campo(r, 'ai_title')),
        descricao: txtOuNulo(campo(r, 'ai_description')),
        resumo: txtOuNulo(campo(r, 'ai_summary')),
        travados: lista(campo(r, 'locked_fields')).map(txt),
        sku: txtOuNulo(campo(r, 'sku')),
        referencia: txtOuNulo(campo(r, 'supplier_reference')),
      }));
    },

    async contexto(productId) {
      const ctx = objeto(
        conferir(await db.rpc('fn_get_product_ai_context', { p_product_id: productId })),
      );
      if (ctx.error || !ctx.name) {
        throw new Error(`contexto do produto indisponível: ${txt(ctx.error) || 'vazio'}`);
      }
      const categoria = txt(ctx.category_id);
      const config = categoria
        ? objeto(conferir(await db.rpc('get_copywriting_config', { p_category_id: categoria })))
        : {};
      return { ctx, config };
    },

    async devolver(item) {
      await atualizarFila(item.id, {
        status: 'pending',
        attempts: Math.max(0, item.tentativas - 1),
      });
    },

    async marcar(item, status, motivo) {
      await atualizarFila(item.id, { status, last_error: motivo.slice(0, 500) });
    },

    async registrar(lancamento) {
      const linha = conferir(
        await db.from('ai_usage_logs').insert(linhaDoLancamento(lancamento)).select('id').single(),
      );
      const id = txt(campo(linha, 'id'));
      if (!id) throw new Error('registro de custo sem id');
      return id;
    },

    async atualizar(id, lancamento) {
      conferir(await db.from('ai_usage_logs').update(linhaDoLancamento(lancamento)).eq('id', id));
    },

    async gravar(item, gravacao) {
      const resultado = conferir(
        await db.rpc('fn_save_ai_enrichment_results', {
          p_queue_id: item.id,
          p_product_id: item.productId,
          p_ai_title: gravacao.titulo,
          p_ai_description: gravacao.descricao,
          p_ai_summary: gravacao.resumo,
          p_ai_model: MODEL,
          p_success: true,
          p_prompt_tokens: gravacao.entrada,
          p_completion_tokens: gravacao.saida,
          p_generation_ms: gravacao.duracaoMs,
          p_context_snapshot: { model: MODEL, origem: FUNCTION_NAME },
        }),
      );
      // A função do banco não lança: devolve o erro no próprio resultado.
      if (campo(resultado, 'success') !== true) {
        throw new Error(txt(campo(resultado, 'error')) || 'gravação recusada');
      }
    },
  };
}
