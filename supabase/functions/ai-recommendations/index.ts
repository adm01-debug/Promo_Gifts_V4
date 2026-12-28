import { getCorsHeaders } from '../_shared/cors.ts';
import { parseBodyWithSchema, legacyDetails, z } from '../_shared/zod-validate.ts';
import { CircuitOpenError, circuitOpenResponse } from '../_shared/external-fetch.ts';
import { authenticateRequest, authErrorResponse } from '../_shared/auth.ts';
import { resolveCredential } from '../_shared/credentials.ts';
import { safeErrorFields } from '../_shared/log-safety.ts';
import { applyRateLimit, rateLimiters } from '../_shared/rate-limiter.ts';
import { assertSwitchEnabled } from '../_shared/kill_switch.ts';
import { callAiWithTracking, QuotaExceededError } from '../_shared/ai-usage.ts';

const AI_MODEL = 'google/gemini-2.5-flash';

const RecommendationRequestSchema = z.object({
  client: z.object({
    name: z.string(),
    company: z.string().optional(),
    industry: z.string().optional(),
    preferences: z.array(z.string()).optional(),
    purchaseHistory: z.array(z.string()).optional(),
    budget: z.string().optional(),
  }),
  products: z.array(z.object({
    id: z.string(),
    name: z.string(),
    category: z.string(),
    tags: z.array(z.string()).optional(),
  })),
});

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  const killResponse = await assertSwitchEnabled('edge_ai_recommendations', req, corsHeaders);
  if (killResponse) return killResponse;

  try {
    let user: { id: string };
    try {
      const authResult = await authenticateRequest(req);
      user = { id: authResult.userId };
    } catch (authErr) {
      return authErrorResponse(authErr, corsHeaders);
    }

    const rl = await applyRateLimit(req, rateLimiters.ai, () => user.id);
    if (rl) {
      const headers = new Headers(rl.headers);
      Object.entries(corsHeaders).forEach(([k, v]) => headers.set(k, v));
      return new Response(rl.body, { status: rl.status, headers });
    }

    // Router multi-provider (v_ai_function_routing_effective) é o caminho primário;
    // LOVABLE_API_KEY só alimenta o fallback legado e pode estar ausente.
    const { value: LOVABLE_API_KEY } = await resolveCredential('LOVABLE_API_KEY');

    const parsed = await parseBodyWithSchema(req, RecommendationRequestSchema, corsHeaders, {
      legacy: legacyDetails('Validation failed', 'Invalid or empty request body'),
    });
    if ('error' in parsed) return parsed.error;
    const { client, products } = parsed.data;

    const systemPrompt = `Você é um especialista em brindes promocionais e marketing corporativo.
Retorne EXATAMENTE em formato JSON (sem markdown):
{"recommendations":[{"productId":"id","score":0.95,"reason":"Motivo"}],"insights":"Análise"}`;

    const userPrompt = `Cliente: ${client.name}${client.industry ? ` | Segmento: ${client.industry}` : ''}\nProdutos: ${products.map(p => `${p.id}|${p.name}|${p.category}`).join(', ')}`;

    let aiResponse: Response;
    try {
      aiResponse = await callAiWithTracking({
        userId: user.id,
        functionName: 'ai-recommendations',
        model: AI_MODEL,
        apiKey: LOVABLE_API_KEY ?? '',
        requestBody: {
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        },
      });
    } catch (aiErr) {
      // Limite do colaborador não é indisponibilidade: a tela mostra a frase e não insiste.
      if (aiErr instanceof QuotaExceededError) {
        return new Response(JSON.stringify({ error: aiErr.message, code: 'ai_limit' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      console.error('[ai-recommendations] AI request failed:', safeErrorFields(aiErr));
      return new Response(
        JSON.stringify({ recommendations: [], insights: 'Serviço de IA temporariamente indisponível.' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (!aiResponse.ok) {
      await aiResponse.text();
      console.error('[ai-recommendations] AI error:', aiResponse.status);
      return new Response(
        JSON.stringify({ recommendations: [], insights: 'Serviço de IA temporariamente indisponível.' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const aiData = await aiResponse.json();
    const content = aiData?.choices?.[0]?.message?.content || '{}';

    let result: { recommendations: unknown[]; insights: string };
    try {
      const cleaned = content.replace(/```json\n?|```/g, '').trim();
      result = JSON.parse(cleaned);
    } catch {
      result = { recommendations: [], insights: content };
    }

    return new Response(JSON.stringify(result),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  } catch (err) {
    console.error('[ai-recommendations] error:', safeErrorFields(err));
    if (err instanceof CircuitOpenError) return circuitOpenResponse(err, corsHeaders);
    const message = err instanceof Error ? err.message : 'Erro desconhecido';
    return new Response(JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
