/**
 * Trabalho "nomes": completa o nome repetido de um produto. Configuração, pedido ao
 * modelo e leitura da resposta. As regras do nome ficam em `nomes-regras.ts`.
 */
import { type Mensagem, MODEL } from './logic.ts';
import {
  capacidadeDe,
  chaveDoNome,
  type Grupo,
  limpar,
  materiaisDe,
  MAX_CARACTERES,
  MAX_PALAVRAS,
} from './nomes-regras.ts';

export const SETTINGS_KEY_NOMES = 'ai_nomes_produto';
export const STATE_KEY_NOMES = 'ai_nomes_produto_estado';
const MAX_TOKENS_NOMES = 1024;

// ─── Configuração ───────────────────────────────────────────────────────────

export interface ConfigNomes {
  /** Chave geral: nasce desligada. */
  ligado: boolean;
  /** Produtos do mesmo nome enviados em cada chamada. */
  lote: number;
  /** Chamadas por execução do agendador. */
  lotesPorExecucao: number;
}

const campo = (obj: unknown, nome: string): unknown =>
  typeof obj === 'object' && obj !== null ? Reflect.get(obj, nome) : undefined;

const inteiroEntre = (v: unknown, min: number, max: number, padrao: number): number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : padrao;

export function readConfigNomes(value: unknown): ConfigNomes {
  return {
    ligado: campo(value, 'ligado') === true,
    lote: inteiroEntre(campo(value, 'lote'), 1, 20, 10),
    lotesPorExecucao: inteiroEntre(campo(value, 'lotes_por_execucao'), 1, 20, 5),
  };
}

// ─── Pedido ─────────────────────────────────────────────────────────────────

const SISTEMA = `Você completa nomes repetidos de um catálogo de brindes, em português do Brasil.
Os produtos da lista têm o mesmo nome. Para cada um, escreva só o COMPLEMENTO que vem depois do nome, para o vendedor saber qual é qual.

Regras:
- No máximo ${MAX_PALAVRAS} palavras, sem contar "em", "de", "com" e "e". Seja curto: só o que diferencia.
- Use só o que está nos dados daquele produto (material, formato, detalhe, capacidade), com as mesmas palavras.
- Português correto. Comece com "com", "em", "de", "para" ou com a capacidade; todo material e toda parte do produto vem depois de preposição: "com capa dura", "em aço inox com tampa de bambu". Nunca "capa dura" nem "aço inox tampa bambu".
- Se o nome já diz o material, não acrescente outro material com "em".
- Capacidade no padrão "500 ml" ou "1,7 l".
- Proibido: cor, código, elogio, nome de fornecedor e palavra que já está no nome.
- Altura, largura e outras medidas em cm ou mm não diferenciam um produto.
- Cada complemento precisa separar aquele produto dos outros da lista e dos nomes já usados.
- Se os dados não mostram diferença clara, responda com complemento vazio.

Bons exemplos: "redondo em couro sintético com zíper", "em aço inox com tampa de bambu", "1,7 l".

Responda em JSON: {"itens":[{"id":1,"complemento":"..."}]}`;

export function montarMensagensNomes(grupo: Grupo): Mensagem[] {
  const itens = grupo.produtos.map((p, i) => {
    const curta = limpar(p.descricaoCurta);
    const longa = limpar(p.descricao);
    const descricao = longa.length >= curta.length ? longa : curta;
    return [
      `${i + 1})`,
      materiaisDe(p) && `materiais: ${materiaisDe(p)}`,
      capacidadeDe(p) && `capacidade: ${capacidadeDe(p)}`,
      descricao && `descrição: ${descricao.slice(0, 320)}`,
    ]
      .filter(Boolean)
      .join(' | ');
  });
  const usados = grupo.ocupados.filter((n) => chaveDoNome(n) !== chaveDoNome(grupo.nome));
  return [
    { role: 'system', content: SISTEMA },
    {
      role: 'user',
      content: [
        `Nome atual: ${grupo.nome}`,
        `O complemento pode ter no máximo ${MAX_CARACTERES - grupo.nome.length - 1} caracteres.`,
        ...(usados.length ? [`Nomes já usados: ${usados.slice(0, 40).join('; ')}`] : []),
        ...itens,
      ].join('\n'),
    },
  ];
}

export function corpoDoPedidoNomes(messages: Mensagem[]) {
  return {
    model: MODEL,
    max_tokens: MAX_TOKENS_NOMES,
    temperature: 0.2,
    thinking: { type: 'disabled' },
    response_format: { type: 'json_object' },
    messages,
  };
}

/** Complemento por posição na lista (0 = primeiro). `null` = resposta ilegível. */
export function lerRespostaNomes(body: unknown, total: number): Map<number, string> | null {
  const escolhas = campo(body, 'choices');
  const escolha: unknown = Array.isArray(escolhas) ? escolhas[0] : undefined;
  if (campo(escolha, 'finish_reason') === 'length') return null;
  const conteudo = campo(campo(escolha, 'message'), 'content');
  if (typeof conteudo !== 'string') return null;
  let json: unknown;
  try {
    json = JSON.parse(conteudo);
  } catch {
    return null;
  }
  const itens = campo(json, 'itens');
  if (!Array.isArray(itens)) return null;
  const saida = new Map<number, string>();
  for (const item of itens) {
    const id = Number(campo(item, 'id'));
    const complemento = campo(item, 'complemento');
    if (Number.isInteger(id) && id >= 1 && id <= total && typeof complemento === 'string') {
      saida.set(id - 1, complemento);
    }
  }
  return saida;
}
