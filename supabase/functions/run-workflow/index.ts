// run-workflow — executor dos workflows multiagente de /admin/workflows.
//
// Antes desta função, o botão "Ativar" de WorkflowCanvas.tsx só trocava um
// badge de status: nada rodava. Aqui a definição gravada em ai_workflows é
// executada etapa por etapa, na ordem do array `steps`:
//
//  - agent     → chamada de LLM via callAiWithTracking (router multi-provider,
//                com quota e log em ai_usage_log). O prompt da etapa recebe o
//                contexto anterior em {{contexto}}.
//  - condition → o LLM responde SIM/NÃO sobre o texto acumulado. NÃO encerra a
//                execução (o canvas não tem ramificação visual), mas marca a
//                etapa como reprovada e registra o motivo no histórico.
//  - tool      → sem executor genérico: a etapa apenas registra a passagem
//                (nunca finge ter executado uma ferramenta que não existe).
//  - output    → devolve o texto acumulado como resultado final e encerra.
//
// Cada execução vira uma linha em ai_workflow_runs (status running → succeeded/
// failed) com step_results por etapa. Acesso restrito a admin/supervisor/dev.
import { getCorsHeaders } from '../_shared/cors.ts';
import { parseBodyWithSchema, legacyDetails, z } from '../_shared/zod-validate.ts';
import { validationErrorResponse, zodErrorToFieldIssues } from '../_shared/contracts/errors.ts';
import { authorize } from '../_shared/authorize.ts';
import { extractAndParseAIJSON } from '../_shared/json-parser.ts';
import { resolveCredential } from '../_shared/credentials.ts';
import { safeErrorFields } from '../_shared/log-safety.ts';
import { applyRateLimit, rateLimiters } from '../_shared/rate-limiter.ts';
import { assertSwitchEnabled } from '../_shared/kill_switch.ts';
import { createStructuredLogger } from '../_shared/structured-logger.ts';
import { getOrCreateRequestId } from '../_shared/request-id.ts';
import { callAiWithTracking } from '../_shared/ai-usage.ts';

import { getOrCreateRequestId } from '../_shared/request-id.ts';
import { createStructuredLogger } from '../_shared/structured-logger.ts';
const DEFAULT_MODEL = 'google/gemini-2.5-flash';
const MAX_STEPS = 12;
const STEP_TIMEOUT_MS = 60_000;

const StepSchema = z.object({
  id: z.string(),
  name: z.string().default(''),
  type: z.enum(['agent', 'condition', 'output', 'tool']),
  description: z.string().optional().default(''),
  agentModel: z.string().optional().nullable(),
  prompt: z.string().optional().nullable(),
  config: z.record(z.unknown()).optional().default({}),
});

const RunRequestSchema = z.object({
  workflow_id: z.string().uuid(),
  input: z.string().max(4000).optional().default(''),
});

interface StepResult {
  step_id: string;
  name: string;
  type: string;
  status: 'ok' | 'skipped' | 'failed';
  model?: string;
  duration_ms: number;
  output?: string;
  detail?: string;
}

interface WorkflowRow {
  id: string;
  name: string;
  status: string;
  steps: unknown;
}

function json(body: unknown, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}

async function runStepWithTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Tempo limite da etapa excedido')), STEP_TIMEOUT_MS);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Extrai o texto de uma resposta chat/completions do router ou do fallback legado. */
async function extractAiText(response: Response): Promise<string> {
  const raw = await response.text();
  if (!response.ok) throw new Error(`Provedor de IA respondeu ${response.status}`);
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return raw.trim();
  }
  const choices = (payload as { choices?: Array<{ message?: { content?: string } }> }).choices;
  const content = choices?.[0]?.message?.content;
  if (typeof content === 'string' && content.trim()) return content.trim();
  const output = (payload as { output_text?: string }).output_text;
  if (typeof output === 'string' && output.trim()) return output.trim();
  return raw.trim();
}

function applyContext(prompt: string, context: string): string {
  const safeContext = context.trim() || '(sem resultado anterior)';
  if (prompt.includes('{{contexto}}')) return prompt.split('{{contexto}}').join(safeContext);
  return `${prompt}\n\n---\nResultado das etapas anteriores:\n${safeContext}`;
}

Deno.serve(async (req) => {
  const log = createStructuredLogger({ fn: 'run-workflow', requestId: getOrCreateRequestId(req), req });
  const corsHeaders = getCorsHeaders(req);
  const log = createStructuredLogger({ fn: 'run-workflow', requestId: getOrCreateRequestId(req), req });
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  const killResponse = await assertSwitchEnabled('edge_run_workflow', req, corsHeaders);
  if (killResponse) return killResponse;

  // SSOT de autorização (_shared/authorize.ts). requireRole 'supervisor' é
  // hierárquico e cobre supervisor/admin/dev — o mesmo conjunto que o
  // requireRole(auth, 'admin') anterior liberava.
  const auth = await authorize(req, { requireRole: 'supervisor', enforceServerSide: true });
  if (!auth.ok) return auth.response;

  const rl = await applyRateLimit(req, rateLimiters.ai, () => auth.user.id);
  if (rl) {
    const headers = new Headers(rl.headers);
    Object.entries(corsHeaders).forEach(([k, v]) => headers.set(k, v));
    return new Response(rl.body, { status: rl.status, headers });
  }

  const parsed = await parseBodyWithSchema(req, RunRequestSchema, corsHeaders, {
    legacy: legacyDetails('Validação falhou', 'Corpo da requisição inválido ou vazio'),
  });
  if ('error' in parsed) return parsed.error;
  const { workflow_id, input } = parsed.data;
  const db = auth.supabaseAdmin;

  const { data: workflow, error: wfError } = await db
    .from('ai_workflows')
    .select('id, name, status, steps')
    .eq('id', workflow_id)
    .maybeSingle<WorkflowRow>();

  if (wfError) {
<<<<<<< HEAD
    log.error('workflow_load_failed', { error: safeErrorFields(wfError) });
=======
    log.error('run_workflow_load_failed', safeErrorFields(wfError));
>>>>>>> origin/main
    return json({ error: 'Não foi possível carregar o workflow' }, 500, corsHeaders);
  }
  if (!workflow) return json({ error: 'Workflow não encontrado' }, 404, corsHeaders);
  if (workflow.status !== 'active') {
    return json(
      { error: 'Workflow precisa estar ativo para ser executado' },
      409,
      corsHeaders,
    );
  }

  const stepsRaw = Array.isArray(workflow.steps) ? workflow.steps : [];
  const parsedSteps = stepsRaw.map((s) => StepSchema.safeParse(s));
  const invalidIndex = parsedSteps.findIndex((s) => !s.success);
  const invalidError = parsedSteps[invalidIndex]?.error;
  if (invalidError) {
    const prefix = `steps[${invalidIndex}]`;
    return validationErrorResponse(
      zodErrorToFieldIssues(invalidError).map((f) => ({
        ...f,
        path: f.path === '$' ? prefix : `${prefix}.${f.path}`,
      })),
      {
        corsHeaders,
        legacy: {
          error: 'Definição de etapa inválida',
          details: invalidError.flatten().fieldErrors,
        },
      },
    );
  }
  const steps = parsedSteps
    .map((s) => (s.success ? s.data : null))
    .filter((s): s is z.infer<typeof StepSchema> => s !== null);

  if (steps.length === 0) {
    const semEtapas = 'Workflow sem etapas: adicione pelo menos uma antes de executar';
    return validationErrorResponse(
      [{ path: 'steps', message: semEtapas, code: 'too_small' }],
      { corsHeaders, legacy: { error: semEtapas } },
    );
  }
  if (steps.length > MAX_STEPS) {
    return json(
      { error: `Limite de ${MAX_STEPS} etapas por execução excedido` },
      422,
      corsHeaders,
    );
  }

  const startedAt = Date.now();
  const { data: run, error: runError } = await db
    .from('ai_workflow_runs')
    .insert({ workflow_id, status: 'running', input_text: input, triggered_by: auth.user.id })
    .select('id')
    .single<{ id: string }>();

  if (runError || !run) {
<<<<<<< HEAD
    log.error('run_insert_failed', { error: safeErrorFields(runError) });
=======
    log.error('run_workflow_insert_failed', safeErrorFields(runError));
>>>>>>> origin/main
    return json({ error: 'Não foi possível registrar a execução' }, 500, corsHeaders);
  }

  const { value: LOVABLE_API_KEY } = await resolveCredential('LOVABLE_API_KEY');
  const stepResults: StepResult[] = [];
  let context = input.trim();
  let finalOutput: string | null = null;
  let failure: string | null = null;

  for (const step of steps) {
    if (failure) break;
    const stepStart = Date.now();
    const model = step.agentModel || DEFAULT_MODEL;

    try {
      if (step.type === 'agent') {
        const prompt = (step.prompt || '').trim() ||
          `Execute a etapa "${step.name}" do workflow "${workflow.name}". ${step.description ?? ''}`.trim();
        const response = await runStepWithTimeout(callAiWithTracking({
          userId: auth.user.id,
          functionName: 'run-workflow',
          model,
          apiKey: LOVABLE_API_KEY ?? '',
          requestBody: {
            messages: [
              { role: 'system', content: 'Você é uma etapa de um workflow multiagente. Responda de forma objetiva e útil ao próximo passo.' },
              { role: 'user', content: applyContext(prompt, context) },
            ],
          },
        }));
        const text = await extractAiText(response);
        context = context ? `${context}\n\n[${step.name}]\n${text}` : text;
        stepResults.push({ step_id: step.id, name: step.name, type: step.type, status: 'ok', model, duration_ms: Date.now() - stepStart, output: text.slice(0, 4000) });
      } else if (step.type === 'condition') {
        const rule = (step.prompt || '').trim() || step.description || 'O resultado anterior atende ao objetivo do workflow?';
        const response = await runStepWithTimeout(callAiWithTracking({
          userId: auth.user.id,
          functionName: 'run-workflow',
          model,
          apiKey: LOVABLE_API_KEY ?? '',
          requestBody: {
            messages: [
              { role: 'system', content: 'Avalie a condição e responda EXATAMENTE em JSON: {"aprovado":true|false,"motivo":"texto curto"}' },
              { role: 'user', content: `Condição: ${rule}\n\nConteúdo a avaliar:\n${applyContext('{{contexto}}', context)}` },
            ],
          },
        }));
        const raw = await extractAiText(response);
        let aprovado = false;
        let motivo = raw.slice(0, 500);
        try {
          const parsedCond = extractAndParseAIJSON(raw) as { aprovado?: unknown; motivo?: unknown };
          aprovado = parsedCond?.aprovado === true;
          if (typeof parsedCond?.motivo === 'string') motivo = parsedCond.motivo;
        } catch {
          aprovado = /^\s*sim/i.test(raw);
        }
        stepResults.push({
          step_id: step.id, name: step.name, type: step.type,
          status: aprovado ? 'ok' : 'skipped', model, duration_ms: Date.now() - stepStart,
          output: motivo,
          detail: aprovado ? 'Condição aprovada' : 'Condição reprovada — execução segue para a próxima etapa',
        });
      } else if (step.type === 'tool') {
        stepResults.push({
          step_id: step.id, name: step.name, type: step.type, status: 'skipped',
          duration_ms: Date.now() - stepStart,
          detail: 'Etapa de ferramenta sem executor configurado — registrada sem ação externa',
        });
      } else {
        const output = context.trim();
        stepResults.push({
          step_id: step.id, name: step.name, type: step.type, status: 'ok',
          duration_ms: Date.now() - stepStart, output: output.slice(0, 4000),
        });
        finalOutput = output;
        break;
      }
    } catch (stepErr) {
      const message = stepErr instanceof Error ? stepErr.message : String(stepErr);
<<<<<<< HEAD
      log.error('step_failed', { step_id: step.id, type: step.type, error: safeErrorFields(stepErr) });
=======
      log.error('run_workflow_step_failed', safeErrorFields(stepErr));
>>>>>>> origin/main
      stepResults.push({
        step_id: step.id, name: step.name, type: step.type, status: 'failed',
        model: step.type === 'agent' || step.type === 'condition' ? model : undefined,
        duration_ms: Date.now() - stepStart, detail: message,
      });
      failure = `Etapa "${step.name}" falhou: ${message}`;
    }
  }

  if (!finalOutput) finalOutput = failure ? null : context.trim();

  const status = failure ? 'failed' : 'succeeded';
  const { error: updateError } = await db
    .from('ai_workflow_runs')
    .update({
      status,
      output_text: finalOutput,
      error_message: failure,
      step_results: stepResults,
      duration_ms: Date.now() - startedAt,
      finished_at: new Date().toISOString(),
    })
    .eq('id', run.id);

<<<<<<< HEAD
  if (updateError) log.error('run_update_failed', { error: safeErrorFields(updateError) });
=======
  if (updateError) log.error('run_workflow_update_failed', safeErrorFields(updateError));
>>>>>>> origin/main

  return json(
    {
      run_id: run.id,
      status,
      output: finalOutput,
      error: failure,
      steps: stepResults,
      duration_ms: Date.now() - startedAt,
    },
    failure ? 502 : 200,
    corsHeaders,
  );
});