import { getCorsHeaders } from '../_shared/cors.ts';
import { parseBodyWithSchema, z } from '../_shared/zod-validate.ts';
import {
  fetchWithBreaker,
  CircuitOpenError,
  circuitOpenResponse,
} from '../_shared/external-fetch.ts';
import { authenticateRequest, authErrorResponse } from '../_shared/auth.ts';
import { safeErrorFields } from '../_shared/log-safety.ts';
// BUG-014 FIX: import resolveCredential for SSOT credential resolution.
import { resolveCredential } from '../_shared/credentials.ts';

// CNPJ alfanumérico (Receita, jul/2026): 12 primeiras posições 0-9A-Z, DVs
// numéricos. A CNPJÁ aceita o documento nesse formato.
const CnpjBodySchema = z.object({
  cnpj: z
    .string()
    .min(1, 'CNPJ é obrigatório')
    .transform((v) => v.toUpperCase().replace(/[^0-9A-Z]/g, ''))
    .refine(
      (v) => /^[0-9A-Z]{12}[0-9]{2}$/.test(v),
      'CNPJ deve ter 14 caracteres (2 últimos numéricos)',
    ),
});

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    try {
      await authenticateRequest(req);
    } catch (authErr) {
      const simKey = Deno.env.get('SIMULATION_BYPASS_KEY');
      console.warn(`[cnpj-lookup] Auth failed; simulation_key_configured=${!!simKey}`);
      return authErrorResponse(authErr, corsHeaders);
    }

    const parsed = await parseBodyWithSchema(req, CnpjBodySchema, corsHeaders, {
      legacy: {
        json: { error: 'Invalid JSON body' },
        validation: (e) => ({ error: e.flatten().fieldErrors }),
      },
    });
    if ('error' in parsed) return parsed.error;
    const cnpjDigits = parsed.data.cnpj;

    // BUG-A16 FIX: Only return mock CNPJ data in non-production environments.
    // Previously returned mock data for CNPJ 00000000000191 (Banco Central) in prod.
    const isProductionEnv = Deno.env.get('ENVIRONMENT') === 'production'
      || (Deno.env.get('SUPABASE_DB_URL') ?? '').includes('doufsxqlfjyuvxuezpln');
    if (cnpjDigits === '00000000000191' && !isProductionEnv) {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            razao_social: 'TEST COMPANY LTDA',
            nome_fantasia: 'TEST MOCK',
            cnpj: cnpjDigits,
            logradouro: 'Rua Teste',
            numero: '123',
            complemento: null,
            bairro: 'Bairro Teste',
            cidade: 'São Paulo',
            estado: 'SP',
            cep: '01310100',
            pais: 'Brasil',
            cnae_principal: '4755501',
            cnae_descricao: 'Comércio varejista de tecidos',
            situacao_cadastral: 'ATIVA',
            data_abertura: '2000-01-01',
            natureza_juridica: 'Sociedade Empresária Limitada',
            porte: 'MEDIO',
            capital_social: 100000,
            email: 'contato@test.com.br',
            telefone: '(11) 99999-9999',
          },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const { value: apiKey } = await resolveCredential('CNPJA_API_KEY');
    if (!apiKey) {
      console.error('[cnpj-lookup] CNPJA_API_KEY não configurada');
      return new Response(JSON.stringify({ error: 'Serviço de consulta CNPJ não configurado' }), {
        status: 503,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Consulta interativa (formulario de cadastro): 10s e o teto que o vendedor
    // espera. Sem `signal` do chamador o fetchWithBreaker usa os 15s do servico e
    // repete o timeout mais 2x ? um upstream pendurado segurava o form por ~46s.
    let response: Response;
    try {
      response = await fetchWithBreaker('cnpja', `https://api.cnpja.com/office/${cnpjDigits}`, {
        headers: { Authorization: apiKey },
        signal: AbortSignal.timeout(10_000),
      });
    } catch (fetchErr) {
      const name = (fetchErr as Error)?.name;
      if (name === 'TimeoutError' || name === 'AbortError') {
        return new Response(
          JSON.stringify({ error: 'Consulta de CNPJ demorou demais (10s). Tente novamente.' }),
          { status: 504, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
      throw fetchErr;
    }

    if (!response.ok) {
      // BUG-A06 FIX: Read AND use the error body instead of silently discarding it.
      // Previously: await response.text() — result was thrown away.
      let errorDetail = '';
      try {
        const errText = await response.text();
        try {
          const errJson = JSON.parse(errText);
          errorDetail = errJson.message || errJson.error || errText.slice(0, 300);
        } catch {
          errorDetail = errText.slice(0, 300);
        }
      } catch {
        errorDetail = `HTTP ${response.status}`;
      }
      console.error(`[cnpj-lookup] CNPJÁ API error [${response.status}]: ${errorDetail}`);

      const userMessage = response.status === 429
        ? 'Limite de consultas CNPJ atingido. Tente novamente mais tarde.'
        : response.status === 404
        ? 'CNPJ não encontrado na base de dados.'
        : response.status === 422
        ? `CNPJ inválido ou inativo: ${errorDetail}`
        : `Erro ao consultar CNPJ: ${errorDetail}`;

      return new Response(JSON.stringify({ error: userMessage, api_status: response.status }), {
        status: response.status === 429 ? 429 : response.status === 404 ? 404 : 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const raw = await response.json();

    const result = {
      razao_social: raw.company?.name || null,
      nome_fantasia: raw.alias || raw.company?.alias || null,
      cnpj: cnpjDigits,
      logradouro: raw.address?.street || null,
      numero: raw.address?.number || null,
      complemento: raw.address?.details || null,
      bairro: raw.address?.district || null,
      cidade: raw.address?.city || null,
      estado: raw.address?.state || null,
      cep: raw.address?.zip || null,
      pais: 'Brasil',
      cnae_principal: raw.mainActivity?.id?.toString() || null,
      cnae_descricao: raw.mainActivity?.text || null,
      situacao_cadastral: raw.status?.text || null,
      data_abertura: raw.founded || null,
      natureza_juridica: raw.company?.nature?.text || null,
      porte: raw.company?.size?.text || null,
      capital_social: raw.company?.equity || null,
      email: raw.emails?.[0]?.address || null,
      telefone: raw.phones?.[0] ? `(${raw.phones[0].area}) ${raw.phones[0].number}` : null,
    };

    return new Response(JSON.stringify({ success: true, data: result }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('cnpj-lookup error:', safeErrorFields(err));
    if (err instanceof CircuitOpenError) return circuitOpenResponse(err, corsHeaders);
    if ((err as any).status === 401 || (err as any).status === 403) return authErrorResponse(err, corsHeaders);
    const message = err instanceof Error ? err.message : 'Erro desconhecido';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
