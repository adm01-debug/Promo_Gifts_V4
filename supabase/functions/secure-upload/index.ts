import { authenticateRequest, authErrorResponse } from "../_shared/auth.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import { getOrCreateRequestId } from "../_shared/request-id.ts";
import { getCorsHeaders } from "../_shared/cors.ts";
import { safeErrorResponse } from "../_shared/error-response.ts";
import { getCredential } from "../_shared/credentials.ts";
import { z } from "../_shared/zod-validate.ts";
import { validationErrorResponse } from "../_shared/contracts/errors.ts";
import { checkContent } from "./content-check.ts";

interface ScanLog {
  user_id: string;
  bucket: string;
  path: string;
  hash: string;
  scan_result: Record<string, unknown>;
  status_code: number;
}

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

/** Extensão canônica por MIME: nome sem extensão ganha uma antes de ir ao Storage. */
const EXTENSAO_POR_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/svg+xml": "svg",
  "application/pdf": "pdf",
};
const extensaoMime = (mime: string) => EXTENSAO_POR_MIME[mime] ?? "bin";

const ALLOWED_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
  // SVG e PDF entram, mas só depois da conferência de conteúdo em
  // `content-check.ts`: XML ativo vira stored XSS quando servido como
  // documento, e PDF aceita /JavaScript, /Launch e /EmbeddedFile.
  "image/svg+xml",
  "application/pdf",
]);

/** MIME aceito pelo Storage — o bucket recusa tipos fora desta lista. */
const STORAGE_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/svg+xml",
  "application/pdf",
]);

// Campos do multipart validados por zod, preservando a regra legada:
// `folder` compõe o path no Storage e é controlado pelo cliente — até 4
// segmentos slug, o que barra path traversal ("../") mantendo hierarquias
// legítimas (products/<id>, groups/<id>). Um campo `folder` não-string
// (ex.: File) falha o schema em vez de explodir num TypeError no split.
// `file` precisa ser File; ambos caem em 422 com a mesma auditoria.
const folderSchema = z.string().refine((value) => {
  const segments = value.split("/");
  return (
    segments.length <= 4 &&
    segments.every((s) => /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(s))
  );
});
const fileFieldSchema = z.instanceof(File);

/** Sniffa magic bytes e devolve o MIME real ou null se desconhecido. */
function sniffMimeType(bytes: Uint8Array): string | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e &&
      bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a &&
      bytes[7] === 0x0a) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes.length >= 4 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 &&
      bytes[3] === 0x38) return "image/gif";
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 &&
      bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 &&
      bytes[11] === 0x50) return "image/webp";
  if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 &&
      bytes[7] === 0x70 && ((bytes[8] === 0x61 && bytes[9] === 0x76 && bytes[10] === 0x69 &&
      bytes[11] === 0x66) || (bytes[8] === 0x61 && bytes[9] === 0x76 && bytes[10] === 0x69 &&
      bytes[11] === 0x73))) return "image/avif";
  const head = new TextDecoder().decode(bytes.slice(0, 512)).trimStart().toLowerCase();
  // Detecta SVG mesmo sem estar em ALLOWED_MIME: quem declarar outro
  // tipo com conteúdo SVG cai no mismatch e é rejeitado do mesmo jeito.
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 &&
      bytes[3] === 0x46) return "application/pdf";
  // `<svg`, `<?xml` e `<!--`: a decisão final é da conferência de conteúdo,
  // que recusa XML sem raiz SVG e SVG com conteúdo ativo.
  if (head.startsWith("<svg") || head.startsWith("<?xml") || head.startsWith("<!--")) {
    return "image/svg+xml";
  }
  return null;
}

Deno.serve(async (req) => {
  const requestId = getOrCreateRequestId(req);
  const log = createStructuredLogger({ fn: "secure-upload", requestId, req });
  const corsHeaders = getCorsHeaders(req);

  if (req.method === "OPTIONS") {
    return log.respond(new Response("ok", { headers: corsHeaders }));
  }

  // 1. Autenticação obrigatória — rejeita anônimos antes de qualquer trabalho.
  let auth;
  try {
    auth = await authenticateRequest(req);
  } catch (err) {
    log.warn("auth_failed", { err });
    return log.respond(authErrorResponse(err, corsHeaders));
  }

  const supabaseAdmin = auth.localServiceClient;
  log.info("request_start", { user_id: auth.userId });

  // Variáveis para auditoria persistente mesmo em caso de erro
  let auditData: Partial<ScanLog> = {
    user_id: auth.userId,
    status_code: 500,
    scan_result: { message: "Iniciando processamento" },
  };
  const scanMeta: { file_name: string; file_size: number | null; mime_type: string | null } = {
    file_name: "n/a",
    file_size: null,
    mime_type: null,
  };
  // `error` continua no corpo para quem ainda lê o formato antigo.
  const campoInvalido = (path: string, message: string, code: string) =>
    validationErrorResponse([{ path, message, code }], { corsHeaders, requestId, legacy: { error: message } });
  const insertScanLog = async (entry: Partial<ScanLog>) => {
    const statusCode = entry.status_code ?? 500;
    const details = entry.scan_result ?? {};
    // Veredito legível para quem lê a auditoria: aprovado, recusado (o
    // arquivo não foi guardado) ou quarentena (guardado fora do alcance).
    const verdict = statusCode === 200
      ? "aprovado"
      : statusCode === 403
      ? "quarentena"
      : "recusado";
    const { error } = await supabaseAdmin.from("file_scan_logs").insert({
      user_id: entry.user_id ?? auth.userId,
      file_name: scanMeta.file_name,
      file_size: scanMeta.file_size,
      file_hash: entry.hash && entry.hash !== "not_computed" ? entry.hash : null,
      mime_type: scanMeta.mime_type,
      scan_provider: "conferencia-de-arquivo",
      scan_result: verdict,
      // `reason` na raiz: é o motivo que o cliente recebeu, para cruzar
      // reclamação de usuário com o que o sistema recusou.
      reason: (details.reason as string | undefined) ?? null,
      scan_response: { ...details, status_code: statusCode, bucket: entry.bucket ?? null },
      storage_path: entry.path ?? null,
    });
    if (error) log.error("scan_log_insert_failed", { err: error, user_id: auth.userId });
  };

  try {
    // formData() lança em body malformado/sem boundary — era 500 via
    // catch externo; requisição inválida é 400, não erro de servidor.
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return log.respond(
        new Response(JSON.stringify({ error: "Corpo inválido: esperado multipart/form-data", request_id: requestId }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }),
      );
    }
    const fileField = formData.get("file");
    const rawFolder = (formData.get("folder") as string) || "uploads";
    if (!folderSchema.safeParse(rawFolder).success) {
      log.warn("upload_blocked_bad_folder", { folder: rawFolder, user_id: auth.userId });
      await insertScanLog({
        user_id: auth.userId,
        bucket: "personalization-images",
        path: "rejected/invalid_folder",
        hash: "not_computed",
        status_code: 422,
        scan_result: { error: true, reason: "Pasta de destino inválida", folder: rawFolder },
      });
      return log.respond(campoInvalido("folder", "Pasta de destino inválida", "custom"));
    }
    const folder = rawFolder;

    // Campo ausente ou string (não-File) → 422 explícito em vez de
    // TypeError em file.name/file.size caindo no catch externo como 500.
    const parsedFile = fileFieldSchema.safeParse(fileField);
    if (!parsedFile.success) {
      await insertScanLog({
        user_id: auth.userId,
        bucket: "personalization-images",
        path: `rejected/${folder}/missing_file`,
        hash: "not_computed",
        status_code: 422,
        scan_result: { error: true, reason: "Arquivo obrigatório" },
      });
      return log.respond(campoInvalido("file", "Arquivo obrigatório", "invalid_type"));
    }
    const file = parsedFile.data;

    // Espaços e travessões viram "_" sem colar na extensão ("arte.html .png"
    // continua com extensão dupla visível); controle e path traversal idem.
    const safeName = file.name.replace(/[/\\\x00-\x1f\x7f]+/g, "_").replace(/\s+/g, "_");
    scanMeta.file_name = safeName;
    scanMeta.file_size = file.size;
    scanMeta.mime_type = file.type || null;

    // Rejeição por tamanho ANTES de materializar o buffer — file.size não
    // consome memória nem CPU de hashing do worker.
    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      const tooBig = file.size > MAX_UPLOAD_BYTES;
      const status = tooBig ? 413 : 422;
      const message = tooBig
        ? `Arquivo excede o limite de ${MAX_UPLOAD_BYTES / 1024 / 1024}MB`
        : "Arquivo vazio";
      await insertScanLog({
        user_id: auth.userId,
        bucket: "personalization-images",
        path: `rejected/${folder}/${safeName}`,
        hash: "not_computed",
        status_code: status,
        scan_result: { source: "conferencia-de-arquivo", error: true, reason: message },
      });
      if (!tooBig) return log.respond(campoInvalido("file", message, "too_small"));
      return log.respond(
        new Response(JSON.stringify({ error: message, request_id: requestId }), {
          status,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }),
      );
    }

    const fileBuffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest("SHA-256", fileBuffer);
    const hashHex = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    auditData = {
      user_id: auth.userId,
      bucket: "personalization-images",
      path: `rejected/${folder}/${safeName}`,
      hash: hashHex,
      status_code: 500,
      scan_result: { message: "Arquivo recebido para análise" },
    };

    const declaredMime = (file.type || "").toLowerCase().replace("image/jpg", "image/jpeg");
    const sniffedMime = sniffMimeType(new Uint8Array(fileBuffer.slice(0, 512)));
    let scanDetails: Record<string, unknown> = {
      source: "conferencia-de-arquivo",
      checked_at: new Date().toISOString(),
    };
    const recusaConteudo = async (motivo: string) => {
      await insertScanLog({
        ...auditData,
        status_code: 415,
        scan_result: { ...scanDetails, error: true, reason: motivo },
      });
      return log.respond(
        new Response(JSON.stringify({ error: motivo, request_id: requestId }), {
          status: 415,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }),
      );
    };

    // Conferência do conteúdo, toda local: nada do arquivo do cliente sai do
    // sistema. Nome ORIGINAL (não o sanitizado), porque é ele que revela
    // ".html" escondido em "arte.html .png".
    // Tipo primeiro: se o conteúdo nem é um dos formatos aceitos, o motivo
    // é o tipo, não a extensão do nome (mensagem errada esconde a causa).
    // Sniff inconclusivo não é divergência: o usuário não pode pagar por um
    // leitor de magic bytes incompleto quando o tipo declarado é aceito.
    const tipoAceito = ALLOWED_MIME.has(declaredMime) &&
      (sniffedMime === null || sniffedMime === declaredMime);
    const conferencia = tipoAceito
      ? await checkContent(new Uint8Array(fileBuffer), sniffedMime ?? declaredMime, file.name)
      : { ok: true as const };
    if (!conferencia.ok) {
      log.warn("upload_blocked_content", { reason: conferencia.reason, user_id: auth.userId });
      return await recusaConteudo(conferencia.reason);
    }

    if (!tipoAceito) {
      log.warn("upload_blocked_bad_type", {
        declared: file.type,
        sniffed: sniffedMime,
        user_id: auth.userId,
      });
      // O cliente precisa saber POR QUE e o que fazer: tipo fora da lista é
      // uma coisa; conteúdo que não bate com o nome é outra.
      const motivo = !ALLOWED_MIME.has(declaredMime)
        ? "Tipo de arquivo não permitido (apenas imagens PNG, JPEG, WebP, GIF, AVIF, SVG ou PDF)"
        : `Tipo de arquivo não permitido: o conteúdo é diferente do tipo declarado (${declaredMime}). ` +
          `Salve como .${extensaoMime(sniffedMime ?? declaredMime)} e envie de novo`;
      await insertScanLog({
        ...auditData,
        status_code: 415,
        scan_result: {
          source: "conferencia-de-arquivo",
          error: true,
          reason: motivo,
          declared_mime: file.type,
          sniffed_mime: sniffedMime,
        },
      });
      return log.respond(
        new Response(JSON.stringify({ error: motivo, request_id: requestId }), {
          status: 415,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }),
      );
    }
    auditData.path = `verified/${auth.userId}/${folder}/${safeName}`;
    auditData.status_code = 200;

    let isSuspicious = false;
    let targetBucket = "personalization-images";
    let targetPrefix = "verified";

    // VirusTotal continua disponível, mas OPCIONAL: quem decide é a
    // conferência local. Sem chave, o upload segue conferido; com chave, o
    // veredito da base soma-se à auditoria e hash desconhecido vai para
    // quarentena preventiva.
    const vtApiKey = await getCredential("VIRUSTOTAL_API_KEY");
    if (vtApiKey) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        const vtRes = await fetch(`https://www.virustotal.com/api/v3/files/${hashHex}`, {
          headers: { "x-apikey": vtApiKey },
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        if (vtRes.ok) {
          const vtData = await vtRes.json();
          const stats = vtData?.data?.attributes?.last_analysis_stats ?? {};
          const malicious = Number(stats.malicious ?? 0);
          const suspicious = Number(stats.suspicious ?? 0);
          scanDetails.virustotal = { ...stats, malicious, suspicious };
          if (malicious > 0 || suspicious > 0) {
            isSuspicious = true;
            scanDetails.reason = `Detectado: ${malicious} maliciosos, ${suspicious} suspeitos`;
          }
        } else if (vtRes.status === 404) {
          // Hash desconhecido no VT: malware novo nunca está na base na
          // primeira vez. Quarentena até veredito humano, nunca "permitido".
          isSuspicious = true;
          scanDetails.pending_review = true;
          scanDetails.reason = "Hash desconhecido no VirusTotal — quarentena preventiva até análise.";
          log.warn("upload_quarantined_unknown_hash", { user_id: auth.userId });
        } else {
          scanDetails.virustotal = { error: `HTTP ${vtRes.status}` };
        }
      } catch (err) {
        // Provedor externo fora do ar não derruba upload já conferido
        // localmente; o incidente fica registrado.
        log.warn("virustotal_unavailable", { err, user_id: auth.userId });
        scanDetails.virustotal = { error: "indisponível" };
      }
    }

    if (isSuspicious) {
      targetBucket = "quarantine";
      targetPrefix = "suspect";
    }

    // Nome sem extensão útil cai para a extensão canônica do MIME: um PNG
    // salvo como "print" precisa chegar ao Storage com nome que ele aceite.
    const ext = (safeName.split(".").pop() ?? "")
      .replace(/[^a-z0-9]/gi, "")
      .toLowerCase() || extensaoMime(declaredMime);
    // SEC: bucket privado, mas toda a leitura em `verified/` é por dono
    // (policies `personalization_images_*` em storage.objects, migration
    // 20261221140000). Por isso o primeiro segmento do path é o user_id; sem
    // ele o arte do cliente cairia na pasta de outro usuário e ficaria
    // ilegível/legível pelo dono errado. `suspect/` (quarantine) é só da
    // equipe de segurança e não recebe o prefixo.
    const ownerSegment = targetPrefix === "verified" ? `${auth.userId}/` : "";
    const fileName = `${targetPrefix}/${ownerSegment}${folder}/${Date.now()}-${
      Math.random().toString(36).substring(7)
    }.${ext}`;
    // E020: usa declaredMime (já validado contra ALLOWED_MIME) em vez de file.type raw.
    const { data: uploadData, error: uploadError } = await supabaseAdmin.storage
      .from(targetBucket)
      .upload(fileName, fileBuffer, { contentType: declaredMime, upsert: false });

    if (uploadError) {
      // O Storage recusa tipo que ele mesmo não aceita (invalid_mime_type):
      // é recusa de conteúdo, não falha interna — o usuário precisa ler o
      // motivo, com 415.
      const storageErr = uploadError as {
        statusCode?: string | number;
        error?: string;
        message?: string;
      };
      const recusaDeTipo = String(storageErr.statusCode ?? "") === "415" ||
        storageErr.error === "invalid_mime_type" ||
        /mime type .* is not supported/i.test(storageErr.message ?? "");
      if (!recusaDeTipo) throw uploadError;

      const motivo = `Tipo de arquivo aceito na conferência, mas ainda não pode ser guardado (${declaredMime})`;
      log.warn("upload_blocked_storage_mime", {
        bucket: targetBucket,
        declared: declaredMime,
        status: storageErr.statusCode ?? null,
        user_id: auth.userId,
      });
      await insertScanLog({
        ...auditData,
        status_code: 415,
        scan_result: { source: "conferencia-de-arquivo", error: true, reason: motivo },
      });
      return log.respond(
        new Response(
          JSON.stringify({ error: motivo, reason: storageErr.message ?? null, request_id: requestId }),
          { status: 415, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        ),
      );
    }

    auditData.path = uploadData.path;
    auditData.bucket = targetBucket;
    auditData.status_code = isSuspicious ? 403 : 200;
    auditData.scan_result = scanDetails;

    await insertScanLog(auditData);

    if (isSuspicious) {
      log.warn("upload_blocked_malware", {
        bucket: targetBucket,
        path: uploadData.path,
        user_id: auth.userId,
      });
      return log.respond(
        new Response(
          JSON.stringify({ error: "Arquivo bloqueado: Malware detectado", request_id: requestId }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        ),
      );
    }

    log.info("upload_ok", {
      bucket: targetBucket,
      path: uploadData.path,
      user_id: auth.userId,
    });

    // ACH-PERSONALIZATION-IMAGES-DEADLINK-001: "personalization-images" é
    // privado desde sempre — getPublicUrl() nunca funcionou aqui (o endpoint
    // /object/public/ só serve bucket public=true, 404 incondicional pra
    // qualquer chamador). `url` devolve o storage path puro; quem renderiza
    // assina sob demanda via useSignedPersonalizationImageUrl.
    return log.respond(
      new Response(
        JSON.stringify({ url: uploadData.path, path: uploadData.path, request_id: requestId }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      ),
    );
  } catch (error) {
    const errorObj = error as { message?: string };
    log.error("upload_failed", { err: error, user_id: auth.userId });
    if (auditData.hash) {
      await insertScanLog({
        ...auditData,
        status_code: 500,
        scan_result: { source: "conferencia-de-arquivo", error: true, reason: errorObj.message ?? "Erro desconhecido" },
      });
    }
    return log.respond(
      safeErrorResponse(error, { corsHeaders, publicMessage: "upload_failed", requestId, logLabel: "secure-upload error:" }),
    );
  }
});
