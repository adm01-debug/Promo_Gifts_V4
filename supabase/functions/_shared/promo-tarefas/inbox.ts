/**
 * tarefas-inbox — recebe os eventos da malha e cria/conclui tarefas pelas regras.
 *
 * Envelope (o mesmo do kit de eventos, RB-004):
 *   { "evento_id": uuid, "tipo": "pagamento.solicitado", "origem": "supply",
 *     "ids": { "supply_pedido_compra_id": ... }, "dados": { ... } }
 * Os `ids` entram nas regras como campos de `dados` (os de `dados` vencem).
 *
 * Três travas contra duplicata (anexo de tarefas §2.3), todas na função SQL:
 *   1. `tarefa_inbox.evento_id` único → o mesmo evento reenviado responde 200 e não faz nada;
 *   2. `tarefas.chave_idempotencia` única (`regra:chave_de_negocio`) → dois eventos do mesmo fato, uma tarefa;
 *   3. conclusão por evento só mexe em tarefa aberta → o segundo "efetuado" não reabre nem duplica.
 */
import type { BancoTarefas } from './banco.ts';
import type { ModoAssinatura } from './assinatura.ts';
import { json, type LogErro, lerPostAssinado, motivoDoErro, registradorDe } from './http.ts';
import { avisarDescontinuacao, avisoDoEnvelopeSeTransicao, comAvisos } from './versionamento.ts';
import { conferirContratoDoEnvelope, lerEnvelope, type ModoContrato } from './eventos.ts';
import { conferirEnvelopeV2, correlacaoDe } from './envelope.ts';
import { camposDaFaltaV2 } from './envelope.ts';
import type { Registro } from './contrato.ts';
import { idsParaAsRegras, normalizarIds } from './envelope.ts';
import { erroDeValidacao, STATUS_VALIDACAO } from './validacao.ts';

export function criarHandlerInbox(opts: {
  segredos: string[];
  /** 'transicao' aceita também o dialeto sem carimbo (ver assinatura.ts); padrão 'estrito'. */
  modoAssinatura?: ModoAssinatura;
  banco: BancoTarefas;
  agoraMs?: () => number;
  logErro?: LogErro;
  /** Quanto se exige do contrato registrado; `off` (padrão) aceita qualquer tipo. */
  modoContrato?: ModoContrato;
  /** PROMO_EVENTOS_ENVELOPE: 'transicao' aceita o v1 com aviso; 'v2' o recusa. */
  modoEnvelope?: 'v1' | 'v2' | 'transicao';
  /** PROMO_EVENTOS_SUNSET_V1: data prometida para o envelope v1 sair (aviso `Sunset`). */
  sunsetEnvelopeV1?: string;
  /** Registro de contratos; padrão o gerado (`contratos.gerado.ts`). */
  registro?: Registro;
}): (req: Request) => Promise<Response> {
  return async (req) => {
    const lido = await lerPostAssinado(req, opts.segredos, opts.agoraMs?.(), opts.modoAssinatura);
    if ('resposta' in lido) return lido.resposta;
    const lidoEnvelope = lerEnvelope(lido.corpo);
    if ('recusa' in lidoEnvelope) return json(lidoEnvelope.recusa as unknown as Record<string, unknown>, STATUS_VALIDACAO);
    // Os apelidos (`pedido_id` -> `champions_pedido_id`) existem porque o
    // contrato registrado usa o nome universal: sem isto, quem publica pelo nome
    // antigo seria recusado por um id que ele até mandou. `dados` fica como veio,
    // para a regra continuar recebendo o campo com o nome que o emissor usou.
    const envelope = { ...lidoEnvelope.envelope, ids: normalizarIds(lidoEnvelope.envelope.ids_originais ?? lidoEnvelope.envelope.ids) };
    const { evento_id, tipo, origem, ids } = envelope;
    const correlacao = correlacaoDe(envelope);
    if ((opts.modoEnvelope ?? 'v1') === 'v2') {
      const falta = conferirEnvelopeV2({ corpo: lido.corpo, ids: envelope.ids, correlacao_id: correlacao });
      if (falta) {
        return json(
          erroDeValidacao(falta, camposDaFaltaV2(falta, lido.corpo, correlacao)) as unknown as Record<string, unknown>,
          STATUS_VALIDACAO,
        );
      }
    }
    // O envelope lido traz o `dados` cru do corpo: a regra o recebe como veio.
    const dados = typeof lido.corpo.dados === 'object' && lido.corpo.dados ? lido.corpo.dados : {};
    const conferido = conferirContratoDoEnvelope({
      envelope,
      edge: 'tarefas-inbox',
      modo: opts.modoContrato ?? 'off',
      registro: opts.registro,
      logErro: opts.logErro,
    });
    if (conferido) return conferido;
    const avisoEnvelope = avisoDoEnvelopeSeTransicao(opts, correlacaoDe(envelope));
    if (avisoEnvelope) registradorDe(opts.logErro)('tarefas-inbox: descontinuado envelope@1', tipo, envelope.versao ?? 1);
    try {
      const resultado = await opts.banco.processarEvento({
        evento_id,
        tipo,
        origem,
        // ids universais (Parte 2.5) ficam disponíveis às regras como campos de `dados`
        dados: { ...idsParaAsRegras(lidoEnvelope.envelope.ids_originais ?? ids), ...dados },
      });
      return avisarDescontinuacao({
        res: json({ ok: true, ...resultado }),
        tipo,
        versao: envelope.versao ?? 1,
        registro: opts.registro,
        logErro: opts.logErro,
        edge: 'tarefas-inbox',
        // Aviso de contrato e de envelope na MESMA resposta: dois `comAvisos`
        // seguidos fariam o segundo apagar o cabeçalho do primeiro.
        avisosExtras: avisoEnvelope ? [avisoEnvelope] : [],
      });
    } catch (erro) {
      // 500 = o remetente tenta de novo; a trava 1 garante que a nova tentativa não duplica.
      registradorDe(opts.logErro)('tarefas-inbox: falha ao processar', tipo, evento_id, motivoDoErro(erro));
      return json({ erro: 'falha_ao_processar' }, 500);
    }
  };
}
