import { getCorsHeaders } from "../_shared/cors.ts";
import { safeErrorResponse } from "../_shared/error-response.ts";
// ============================================================
// EDGE FUNCTION: kit-identity-suggest
// Recebe nome + lista de itens do kit e sugere identidade visual
// (tag curta + cor hex + ícone lucide). Usa Lovable AI Gateway
// com tool-calling para JSON estrito. Modelo barato e rápido.
// Hardening: JWT (agente+) + Zod validation + bot protection (rate limit).
// ============================================================
import { parseBodyWithSchema, legacyDetails, z } from '../_shared/zod-validate.ts';
import { validationErrorResponse } from '../_shared/contracts/errors.ts';
import { authenticateRequest, requireRole, authErrorResponse } from '../_shared/auth.ts';
import { runBotProtection } from '../_shared/bot-protection.ts';
import { resolveAiApiKey, aiNotConfiguredResponse } from '../_shared/ai-credentials.ts';
import { fetchWithBreaker, CircuitOpenError, circuitOpenResponse } from '../_shared/external-fetch.ts';

const PALETTE = [
  '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6',
  '#EC4899', '#14B8A6', '#F97316', '#6366F1', '#0EA5E9',
];

const ICONS = [
  'Package', 'Gift', 'Briefcase', 'Coffee', 'Heart',
  'Sparkles', 'Trophy', 'Leaf', 'Star', 'Rocket',
  'Sun', 'Moon', 'Zap', 'Flame', 'Award',
];

const BodySchema = z.object({
  name: z.string().max(200).optional(),
  description: z.string().max(500).nullable().optional(),
  items: z
    .array(
      z.object({
        name: z.string().max(200).optional(),
        sku: z.string().max(100).optional(),
      }),
    )
    .max(50)
    .optional(),
});

Deno.serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === 'OPTIONS') return new Response(null, { headers: getCorsHeaders(req) });

  // Auth: exige vendedor autenticado (agente ou acima) — consome crédito de IA
  try {
    const authCtx = await authenticateRequest(req);
    requireRole(authCtx, 'agente');
  } catch (authErr) {
    return authErrorResponse(authErr, corsHeaders);
  }

  try {
    // Bot protection + rate limit (10 req / 60s, block 1h)
    const protection = await runBotProtection(req, {
      endpoint: 'kit-identity-suggest',
      maxRequests: 10,
      windowSeconds: 60,
      blockSeconds: 3600,
      allowSearchBots: false,
    }, getCorsHeaders(req));
    if (!protection.allowed) return protection.blockResponse!;

    const parsed = await parseBodyWithSchema(req, BodySchema, corsHeaders, {
      emptyBody: {},
      legacy: legacyDetails('Parâmetros inválidos'),
    });
    if ('error' in parsed) return parsed.error;

    const name = (parsed.data.name ?? '').trim();
    const items = parsed.data.items ?? [];
    if (!name && items.length === 0) {
      return validationErrorResponse(
        [
          { path: 'name', message: 'Forneça name ou items', code: 'custom' },
          { path: 'items', message: 'Forneça name ou items', code: 'custom' },
        ],
        { corsHeaders, legacy: { error: 'Forneça name ou items' } },
      );
    }

    // Chave opcional: o router multi-provider (v_ai_function_routing_effective)
    // é o caminho primário; LOVABLE_API_KEY só alimenta o fallback legado.
    const { apiKey: LOVABLE_API_KEY } = await resolveAiApiKey('kit-identity-suggest');
    // Usa function calling (tool_choice), que o router ainda não propaga:
    // sem chave do gateway a chamada retornaria 401 → 502. Falha clara em 503.
    if (!LOVABLE_API_KEY) {
      return aiNotConfiguredResponse(corsHeaders, 'kit-identity-suggest', 'Sugestão de identidade por IA indisponível no momento.');
    }

    const itemList = items.map((i) => i?.name).filter(Boolean).join(', ').slice(0, 800);

    const systemPrompt = `Você nomeia identidades visuais de kits corporativos brasileiros.
Devolva: tag curta (1-2 palavras CAPSLOCK), cor (HEX da paleta) e ícone (lucide).
Paleta cores: ${PALETTE.join(', ')}.
Ícones disponíveis: ${ICONS.join(', ')}.
Escolha o que melhor combina com o tema. Tag deve ser MARKETING, ex.: ONBOARDING, NATAL, VIP.`;

    const userPrompt = `Kit: "${name || 'sem nome'}"\nItens: ${itemList || 'nenhum'}\n${parsed.data.description ? `Descrição: ${parsed.data.description}` : ''}`;

    const aiRes = await fetchWithBreaker('lovable-ai', 'https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash-lite',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        tools: [{
          type: 'function',
          function: {
            name: 'suggest_identity',
            description: 'Devolve a identidade sugerida',
            parameters: {
              type: 'object',
              properties: {
                tag: { type: 'string', maxLength: 20 },
                color: { type: 'string', enum: PALETTE },
                icon: { type: 'string', enum: ICONS },
                rationale: { type: 'string', maxLength: 120 },
              },
              required: ['tag', 'color', 'icon'],
            },
          },
        }],
        tool_choice: { type: 'function', function: { name: 'suggest_identity' } },
      }),
    });

    if (!aiRes.ok) {
      const text = await aiRes.text();
      return new Response(JSON.stringify({ error: `AI ${aiRes.status}`, details: text.slice(0, 200) }), {
        status: aiRes.status === 429 ? 429 : 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const json = await aiRes.json();
    const call = json?.choices?.[0]?.message?.tool_calls?.[0];
    if (!call?.function?.arguments) {
      return new Response(JSON.stringify({ error: 'Resposta IA inválida' }), {
        status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const out = JSON.parse(call.function.arguments);
    return new Response(JSON.stringify({ suggestion: out }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return safeErrorResponse(err, { corsHeaders, req, publicMessage: 'internal_error', logLabel: 'kit-identity-suggest error:' });
  }
});
