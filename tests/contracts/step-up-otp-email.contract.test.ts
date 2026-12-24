import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseContract } from '../../supabase/functions/_shared/contracts/parse';
import { SendTransactionalEmailSchemas } from '../../supabase/functions/_shared/contracts/schemas/send-transactional-email';
import { makeRequest } from './_helpers';

/**
 * P1 (revalidação de 2026-12-02) — o OTP de step-up nunca chegava no e-mail, e o
 * sistema registrava que tinha enviado.
 *
 * `step-up-verify` mandava `{templateName:'step-up-otp', recipientEmail,
 * idempotencyKey, templateData}`. O contrato `send-transactional-email` não tem
 * NENHUM desses campos: ele espera `{event_type, recipient_email, data}`, com
 * `event_type` num enum que não tinha nada de step-up. Então `parseContract`
 * recusava com 400.
 *
 * E o erro não aparecia: `functions.invoke` resolve com `{ error }` em resposta
 * não-2xx, sem lançar, e o `catch` do chamador só pegava exceção. Resultado:
 * `email_dispatched: true` no audit para um e-mail que nunca existiu, e o
 * usuário na tela de "digite o código" esperando um código que ninguém mandou.
 *
 * Os dois primeiros casos abaixo são a prova do defeito; os outros travam a
 * correção.
 */
const CHALLENGE_ID = '11111111-1111-4111-8111-111111111111';

describe('contract: OTP de step-up por e-mail', () => {
  it('o payload ANTIGO é recusado pelo contrato — é o defeito, reproduzido', async () => {
    const req = makeRequest({
      body: {
        templateName: 'step-up-otp',
        recipientEmail: 'dono@example.com',
        idempotencyKey: `stepup-${CHALLENGE_ID}`,
        templateData: { otp: '123456', action: 'mcp.key.issue', expiresInMinutes: 5 },
      },
    });
    const r = await parseContract(req, SendTransactionalEmailSchemas);
    expect(r.ok).toBe(false);
  });

  it('`step_up_otp` não existia no enum, então nem o nome certo salvaria sozinho', () => {
    // Guarda de intenção: se alguém remover o evento do enum, o envio volta a
    // ser recusado com 400 e o OTP para de sair de novo.
    const schema = readFileSync(
      path.resolve(
        import.meta.dirname,
        '../../supabase/functions/_shared/contracts/schemas/send-transactional-email.ts',
      ),
      'utf8',
    );
    expect(schema).toContain('"step_up_otp"');
  });

  it('o payload NOVO passa na v2 estrita, com idempotency_key = challenge_id', async () => {
    const req = makeRequest({
      headers: { 'accept-version': '2' },
      body: {
        event_type: 'step_up_otp',
        recipient_email: 'dono@example.com',
        idempotency_key: CHALLENGE_ID,
        data: { otp: '123456', action: 'mcp.key.issue', expires_in_minutes: 5 },
      },
    });
    const r = await parseContract(req, SendTransactionalEmailSchemas);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.version).toBe('2');
      expect(r.data.event_type).toBe('step_up_otp');
      expect(r.data.recipient_email).toBe('dono@example.com');
    }
  });

  it('a v2 é estrita: campo a mais é recusado (não deixa voltar o shape antigo por engano)', async () => {
    const req = makeRequest({
      headers: { 'accept-version': '2' },
      body: {
        event_type: 'step_up_otp',
        recipient_email: 'dono@example.com',
        idempotency_key: CHALLENGE_ID,
        data: { otp: '123456' },
        templateName: 'step-up-otp',
      },
    });
    expect((await parseContract(req, SendTransactionalEmailSchemas)).ok).toBe(false);
  });

  it('idempotency_key tem de ser UUID — `stepup-<uuid>` não passa', async () => {
    const req = makeRequest({
      headers: { 'accept-version': '2' },
      body: {
        event_type: 'step_up_otp',
        recipient_email: 'dono@example.com',
        idempotency_key: `stepup-${CHALLENGE_ID}`,
        data: { otp: '123456' },
      },
    });
    expect((await parseContract(req, SendTransactionalEmailSchemas)).ok).toBe(false);
  });
});

describe('o assunto do e-mail de OTP não pode conter o código', () => {
  /**
   * `send-transactional-email` grava `workspace_notifications.title` com
   * `'📧 Email: ' + subject` e devolve `preview: { subject, ... }` no dry-run.
   * OTP no assunto viraria OTP em log e em resposta de API.
   */
  it('o caso step_up_otp usa assunto genérico e põe o código só no corpo', () => {
    const edge = readFileSync(
      path.resolve(
        import.meta.dirname,
        '../../supabase/functions/send-transactional-email/index.ts',
      ),
      'utf8',
    );
    const inicio = edge.indexOf("case 'step_up_otp'");
    expect(inicio, 'o caso step_up_otp não existe na edge').toBeGreaterThan(-1);
    const bloco = edge.slice(inicio, edge.indexOf('default:', inicio));

    const linhaSubject = bloco.split('\n').find((l) => l.includes('subject:'));
    expect(linhaSubject).toBeDefined();
    expect(linhaSubject).not.toContain('data.otp');
    // E o corpo tem de usar o código, senão o e-mail não serve para nada.
    expect(bloco).toContain('data.otp');
  });
});

describe('step-up-verify trata a falha de envio como falha', () => {
  const fonte = () =>
    readFileSync(
      path.resolve(import.meta.dirname, '../../supabase/functions/step-up-verify/index.ts'),
      'utf8',
    );

  it('confere o `{ error }` do invoke, que não lança sozinho', () => {
    const s = fonte();
    expect(s).toContain('const { error: emailError } = await admin.functions.invoke(');
    expect(s).toContain('if (emailError) throw emailError;');
  });

  it('manda o shape do contrato, não o antigo', () => {
    const s = fonte();
    expect(s).toContain('event_type: "step_up_otp"');
    expect(s).toContain('recipient_email: user.email');
    expect(s).toContain('idempotency_key: row.challenge_id');
    expect(s).not.toContain('templateName: "step-up-otp"');
    expect(s).not.toContain('recipientEmail: user.email');
  });

  it('pede a v2 explicitamente (a v1 venceu em 2026-10-31)', () => {
    expect(fonte()).toContain('"accept-version": "2"');
  });

  it('devolve 503 quando o e-mail não sai, em vez de 200 com desafio inútil', () => {
    expect(fonte()).toContain('otp_email_dispatch_failed');
    expect(fonte()).toContain('return json({ error: "otp_email_dispatch_failed" }, 503);');
  });

  it('o front traduz o código em vez de mostrar a string crua', () => {
    const hook = readFileSync(
      path.resolve(import.meta.dirname, '../../src/hooks/auth/useStepUpAuth.ts'),
      'utf8',
    );
    expect(hook).toContain('otp_email_dispatch_failed');
    expect(hook).toContain('ERRO_LEGIVEL');
  });
});
