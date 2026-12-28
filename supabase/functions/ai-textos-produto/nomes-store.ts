/**
 * Acesso ao banco do trabalho "nomes" (service_role). Objetos propostos em
 * PROPOSTA-BANCO-nomes-repetidos; sem a linha de configuração nada disso é chamado.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';
import { readConfigNomes, SETTINGS_KEY_NOMES, STATE_KEY_NOMES } from './nomes.ts';
import type { Grupo, ProdutoNome } from './nomes-regras.ts';
import type { StoreNomes } from './nomes-run.ts';

const campo = (obj: unknown, nome: string): unknown =>
  typeof obj === 'object' && obj !== null ? Reflect.get(obj, nome) : undefined;
const txt = (v: unknown): string => (typeof v === 'string' ? v : '');
const txtOuNulo = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const textos = (v: unknown): string[] => lista(v).filter((x): x is string => typeof x === 'string');

function conferir<T>(resultado: { data: T; error: { message: string } | null }): T {
  if (resultado.error) throw new Error(resultado.error.message);
  return resultado.data;
}

export function lerGrupo(dado: unknown): Grupo | null {
  const produtos = lista(campo(dado, 'produtos')).map((p): ProdutoNome => {
    const capacidade = campo(p, 'capacidade_ml');
    return {
      id: txt(campo(p, 'id')),
      nome: txt(campo(p, 'nome')),
      descricao: txtOuNulo(campo(p, 'descricao')),
      descricaoCurta: txtOuNulo(campo(p, 'descricao_curta')),
      materiais: textos(campo(p, 'materiais')),
      capacidadeMl: typeof capacidade === 'number' ? capacidade : null,
      capacidade: txtOuNulo(campo(p, 'capacidade')),
      medidas: txtOuNulo(campo(p, 'medidas')),
      codigos: textos(campo(p, 'codigos')),
      criadoEm: txt(campo(p, 'criado_em')),
    };
  });
  const primeiro = produtos[0];
  if (!primeiro) return null;
  return {
    nome: txt(campo(dado, 'grupo')) || primeiro.nome,
    produtos,
    ocupados: textos(campo(dado, 'ocupados')),
  };
}

export function criarStoreNomes(db: SupabaseClient): StoreNomes {
  return {
    async config() {
      const linha = conferir(
        await db
          .from('system_settings')
          .select('value')
          .eq('key', SETTINGS_KEY_NOMES)
          .maybeSingle(),
      );
      return readConfigNomes(campo(linha, 'value'));
    },

    async fila(lote) {
      return lerGrupo(conferir(await db.rpc('fn_nomes_fila', { p_limite: lote })));
    },

    async aplicar(productId, nomeEsperado, nomeNovo) {
      const resultado = conferir(
        await db.rpc('fn_nomes_aplicar', {
          p_product_id: productId,
          p_nome_esperado: nomeEsperado,
          p_nome_novo: nomeNovo,
        }),
      );
      return { ok: campo(resultado, 'ok') === true, motivo: txt(campo(resultado, 'motivo')) };
    },

    async registrar(productId, motivo, falha) {
      conferir(
        await db.rpc('fn_nomes_registrar', {
          p_product_id: productId,
          p_motivo: motivo.slice(0, 300),
          p_falha: falha,
        }),
      );
    },

    async saveState(estado) {
      conferir(
        await db.from('system_settings').upsert(
          {
            key: STATE_KEY_NOMES,
            value: estado,
            description: 'Última execução do complemento de nomes repetidos',
            updated_at: estado.em,
          },
          { onConflict: 'key' },
        ),
      );
    },
  };
}
