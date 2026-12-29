/** Peças comuns das duas edges: resposta JSON e leitura do POST assinado. */
import {
  CABECALHO_ASSINATURA,
  CABECALHO_TIMESTAMP,
  conferirAssinaturaCompativel,
  type ModoAssinatura,
} from './assinatura.ts';

export function json(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Lê o corpo cru, confere a assinatura e devolve o JSON — ou a Response de recusa.
 * Sem segredo configurado a edge recusa tudo (falha fechada).
 */
export async function lerPostAssinado(
  req: Request,
  segredos: string[],
  agoraMs?: number,
  modo?: ModoAssinatura,
): Promise<{ corpo: Record<string, unknown> } | { resposta: Response }> {
  if (req.method !== 'POST') return { resposta: json({ erro: 'metodo_nao_permitido' }, 405) };
  const texto = await req.text();
  const conferida = await conferirAssinaturaCompativel({
    segredos,
    modo,
    assinatura: req.headers.get(CABECALHO_ASSINATURA),
    timestamp: req.headers.get(CABECALHO_TIMESTAMP),
    corpo: texto,
    agoraMs,
  });
  if (!conferida.ok) {
    // sem segredo é erro de configuração do sistema, não do remetente
    const status = conferida.motivo === 'sem_segredo' ? 500 : 401;
    return { resposta: json({ erro: conferida.motivo }, status) };
  }
  try {
    const corpo = JSON.parse(texto);
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) throw new Error('objeto');
    return { corpo };
  } catch {
    return { resposta: json({ erro: 'json_invalido' }, 400) };
  }
}

export type LogErro = (...args: unknown[]) => void;

/**
 * O registrador injetado, ou o `console.error` do momento da chamada (não o do
 * momento em que o módulo carregou): assim um sistema que troca o log antes de
 * chamar a edge ainda é respeitado, e os testes conseguem espionar.
 */
export function registradorDe(injetado?: LogErro): LogErro {
  return injetado ?? console.error;
}

// SQLSTATE (23505, 42P01 — sempre 5 caracteres) e PostgREST (PGRST116). Só
// maiúsculas/dígitos: um CPF solto (12345678909) não passa como se fosse código.
const CODIGO_DE_BANCO = /^[A-Za-z0-9]{5,8}$/;
const MOTIVO = /^[a-z][a-z0-9_]{2,39}$/;

/**
 * O que pode ir para o log de um erro: o nome/código do erro ou o primeiro
 * motivo em snake_case. O texto livre fica de fora porque carrega valor de
 * linha ("duplicate key ... (maria@...)"), CPF, e-mail e até o segredo do
 * próprio pedido — o `details` do Postgres é a linha inteira.
 */
export function motivoDoErro(erro: unknown): string {
  if (erro && typeof erro === 'object') {
    const code = (erro as { code?: unknown }).code;
    if (typeof code === 'string' && CODIGO_DE_BANCO.test(code)) return code;

    const message = (erro as { message?: unknown }).message;
    if (typeof message === 'string') {
      // Só quando a mensagem INTEIRA é o motivo ("coluna_cheia"). Um `new
      // TypeError('fetch falhou para maria@...')` devolve só o nome, senão o
      // e-mail iria para o log.
      if (MOTIVO.test(message)) {
        // `new Error('coluna_cheia')` → "Error coluna_cheia"; `new TypeError(...)`
        // com texto livre → só o tipo, porque o texto pode ter dado pessoal.
        return erro instanceof Error && erro.name !== 'TypeError' ? `${erro.name} ${message}` : message;
      }
    }
  }
  if (typeof erro === 'string' && MOTIVO.test(erro)) return erro;
  if (erro instanceof Error && erro.name && erro.name !== 'Error') return erro.name;
  return 'erro_sem_codigo';
}
