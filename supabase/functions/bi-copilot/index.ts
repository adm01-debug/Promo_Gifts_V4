import { getCorsHeaders } from '../_shared/cors.ts';
import { safeErrorResponse } from '../_shared/error-response.ts';
import { authenticateRequest, requireRole, authErrorResponse } from '../_shared/auth.ts';
import { parseContract } from '../_shared/contracts/index.ts';
import { BiCopilotSchemas } from '../_shared/contracts/schemas/bi-copilot.ts';
import { safeErrorFields } from '../_shared/log-safety.ts';
import { assertSwitchEnabled } from '../_shared/kill_switch.ts';
import { createStructuredLogger } from '../_shared/structured-logger.ts';
import { getOrCreateRequestId } from '../_shared/request-id.ts';
import { CircuitOpenError, circuitOpenResponse } from '../_shared/external-fetch.ts';
import { callAiWithTracking, QuotaExceededError } from '../_shared/ai-usage.ts';
import { aiRateLimit } from '../_shared/ai-rate-limit.ts';
// BUG-009 FIX: import resolveCredential for SSOT credential resolution (DB-first -> env fallback).
// LOVABLE_API_KEY was previously read at module scope (Deno.env.get at cold-start), which means
// key rotations via /admin/conexoes had no effect until the isolate was recycled.
import { resolveCredential } from '../_shared/credentials.ts';
/**
 * Edge function `bi-copilot` - responde perguntas do vendedor sobre um cliente
 * com base no contexto BI (score, sazonalidade, afinidade, tendencias, benchmarks).
 *
 * Chama Lovable AI Gateway (gemini-2.5-flash).
 */
// deno-lint-ignore-file no-explicit-any

// BUG-009 FIX: REMOVED module-level Deno.env.get('LOVABLE_API_KEY').
// Previously: const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY'); (cold-start frozen)
// Fix: resolved inside handler via resolveCredential() to support live key rotation.
const MODEL = 'google/gemini-2.5-flash';

interface RequestBody {
  question: string;
  context: Record<string, any>;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: getCorsHeaders(req) });
  }

  const corsHeaders = getCorsHeaders(req);
  const requestId = getOrCreateRequestId(req);
  const log = createStructuredLogger({ fn: 'bi-copilot', requestId, req });

  const killResponse = await assertSwitchEnabled('edge_bi_copilot', req, corsHeaders);
  if (killResponse) return killResponse;

  let userId: string;
  try {
    const authCtx = await authenticateRequest(req);
    requireRole(authCtx, 'agente');
    userId = authCtx.userId;
  } catch (authErr) {
    return authErrorResponse(authErr, corsHeaders);
  }

  try {
    // Validação do payload ANTES de tocar credencial/dependência: body malformado
    // deve devolver 400/422 mesmo quando a IA não está configurada (503). Só um
    // payload válido chega ao 503 "ai_not_configured".
    const contractResult = await parseContract(req, BiCopilotSchemas, { corsHeaders });
    if (!contractResult.ok) return contractResult.response;
    const { data: body, responseHeaders } = contractResult;

    const limited = await aiRateLimit(userId, 'bi-copilot', corsHeaders);
    if (limited) return limited;

    // BUG-009 FIX: resolve LOVABLE_API_KEY inside handler (not at module scope).
    // Supports key rotation without isolate restart via DB-first SSOT.
    // Router multi-provider é o caminho primário; a chave só alimenta o fallback legado.
    const { value: LOVABLE_API_KEY } = await resolveCredential('LOVABLE_API_KEY');

    const systemPrompt = `Voce e um copiloto de Business Intelligence comercial para vendedores B2B de brindes corporativos.
Voce analisa dados reais de UM cliente especifico e responde perguntas estrategicas com clareza, brevidade e acao.

REGRAS:
- Responda em portugues brasileiro, tom consultivo direto.
- Maximo 4 frases curtas.
- Sempre baseie a resposta nos dados do CONTEXTO. Se faltar dado, diga "nao tenho esse dado, mas posso dizer que...".
- Termine com uma SUGESTAO DE ACAO acionavel (ligar, enviar amostra, agendar, etc.).
- Use numeros reais do contexto. Nao invente.

CONTEXTO DO CLIENTE:
${JSON.stringify(body.context, null, 2)}`;

    const messages = [
      { role: 'system' as const, content: systemPrompt },
      ...(body.history ?? []).map((m) => ({ role: m.role, content: m.content })),
      { role: 'user' as const, content: body.question },
    ];

    log.info('ai_request', { model: MODEL });
    let aiResponse: Response;
    try {
      aiResponse = await callAiWithTracking({
        userId,
        functionName: 'bi-copilot',
        model: MODEL,
        apiKey: LOVABLE_API_KEY ?? '',
        requestBody: { messages, temperature: 0.4, max_tokens: 400 },
      });
    } catch (aiErr) {
      if (aiErr instanceof QuotaExceededError) {
        return new Response(JSON.stringify({ error: 'Limite de uso de IA atingido. Tente mais tarde.' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      log.error('ai_request_failed', safeErrorFields(aiErr));
      return new Response(JSON.stringify({ error: 'Erro no provedor de IA.' }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (!aiResponse.ok) {
      await aiResponse.text();
      log.error('ai_gateway_error', { status: aiResponse.status });
      if (aiResponse.status === 429) {
        return new Response(JSON.stringify({ error: 'Muitas requisicoes. Tente em instantes.' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      if (aiResponse.status === 402) {
        return new Response(JSON.stringify({ error: 'Creditos esgotados - adicione fundos no Lovable AI.' }),
          { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ error: 'Erro no provedor de IA.' }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const data = await aiResponse.json();
    const answer = data?.choices?.[0]?.message?.content?.trim() ?? 'Nao consegui formular resposta.';

    log.info('ai_response_ok', { answer_len: answer.length });
    return log.respond(new Response(JSON.stringify({ answer }), {
      status: 200,
      headers: { ...corsHeaders, ...responseHeaders, 'Content-Type': 'application/json' },
    }));
  } catch (e) {
    if (e instanceof CircuitOpenError) return circuitOpenResponse(e, corsHeaders);
    log.error('unhandled_error', safeErrorFields(e));
    return safeErrorResponse(e, { corsHeaders: corsHeaders, req, publicMessage: 'Não foi possível responder agora. Tente novamente.', logLabel: '[bi-copilot]' });
  }
});
