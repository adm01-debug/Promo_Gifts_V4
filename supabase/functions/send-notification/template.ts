// supabase/functions/send-notification/template.ts
// Renderização pura de notification_templates ({{variavel}} em subject/body_template).
// Sem imports: testável sob Node (vitest) e Deno.

export type TemplateVariables = Record<string, string | number | boolean>;

export interface NotificationTemplateRow {
  subject: string | null;
  body_template: string;
}

export type RenderResult =
  { ok: true; title: string; message: string } | { ok: false; missing: string[] };

const PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

function placeholdersOf(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER)].map((m) => m[1]);
}

function fill(text: string, vars: TemplateVariables): string {
  return text.replace(PLACEHOLDER, (_, name: string) => String(vars[name]));
}

/**
 * Preenche subject (vira title) e body_template (vira message).
 * Variável usada no texto e ausente em `vars` => { ok: false, missing }.
 * Variáveis declaradas na tabela mas não usadas no texto são opcionais.
 * Sem subject, o title cai para o início do corpo (title é obrigatório em workspace_notifications).
 */
export function renderNotificationTemplate(
  template: NotificationTemplateRow,
  vars: TemplateVariables,
): RenderResult {
  const subject = template.subject ?? '';
  const needed = new Set([...placeholdersOf(subject), ...placeholdersOf(template.body_template)]);
  const missing = [...needed].filter((name) => !Object.hasOwn(vars, name));
  if (missing.length > 0) return { ok: false, missing };
  const message = fill(template.body_template, vars).trim();
  const title = (subject ? fill(subject, vars) : message).trim();
  return { ok: true, title: title.slice(0, 500), message: message.slice(0, 5000) };
}
