import { authenticateRequest, authErrorResponse } from "../_shared/auth.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import { getOrCreateRequestId } from "../_shared/request-id.ts";
import { getCorsHeaders } from "../_shared/cors.ts";
import { safeErrorResponse } from "../_shared/error-response.ts";
import { getCredential } from "../_shared/credentials.ts";
import { checkContent } from "./content-check.ts";
import { z } from "../_shared/zod-validate.ts";
import { validationErrorResponse } from "../_shared/contracts/errors.ts";

interface ScanLog {
  user_id: string;
  bucket: string;
  path: string;
  hash: string;
  scan_result: Record<string, unknown>;
  status_code: number;
}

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

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

const ALLOWED_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
  // SVG e PDF entram, mas so depois da conferencia de conteudo em
  // `content-check.ts`: XML ativo vira stored XSS quando servido como
  // documento, e PDF aceita /JavaScript, /Launch e /EmbeddedFile.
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
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 &&
      bytes[3] === 0x46) return "application/pdf";
  const head = new TextDecoder().decode(bytes.slice(0, 512)).trimStart().toLowerCase();
  // `<svg` e `<?xml` declarados: a decisao final e da conferencia de
  // conteudo, que recusa XML sem raiz SVG e SVG com conteudo ativo.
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
    // Veredito legivel para quem le a auditoria: aprovado, recusado (o
    // arquivo nao foi guardado) ou quarentena (guardado fora do alcance).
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

    // Espaco/quebra de linha viram "_" preservando a extensao ("arte.html .png"
    // nao pode virar "arte_png" e escapar da conferencia de extensao dupla);
    // travessao, controle e path traversal viram "_".
    const safeName = file.name
      .replace(/[\x00-\x1f\x7f/\\]/g, "_")
      .replace(/\s+/g, "_")
      .replace(/_+/g, "_");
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
    // Arquivo que nenhuma assinatura conhecida reconhece e maior que o
    // limite continua sendo excesso de tamanho do ponto de vista do usuario.
    if (sniffedMime === null && file.size > MAX_UPLOAD_BYTES) {
      const message = `Arquivo excede o limite de ${MAX_UPLOAD_BYTES / 1024 / 1024}MB`;
      await insertScanLog({
        ...auditData,
        status_code: 413,
        scan_result: { source: "conferencia-de-arquivo", error: true, reason: message },
      });
      return log.respond(
        new Response(JSON.stringify({ error: message, request_id: requestId }), {
          status: 413,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }),
      );
    }
    if (!ALLOWED_MIME.has(declaredMime) || sniffedMime !== declaredMime) {
      log.warn("upload_blocked_bad_type", {
        declared: file.type,
        sniffed: sniffedMime,
        user_id: auth.userId,
      });
      // O cliente precisa saber POR QUE: tipo fora da lista é uma coisa,
      // conteúdo diferente do que o nome promete é outra.
      const motivo = ALLOWED_MIME.has(declaredMime)
        ? `Tipo de arquivo não permitido: o conteúdo é diferente do tipo declarado (${declaredMime})`
        : "Tipo de arquivo não permitido (apenas imagens PNG, JPEG, WebP, GIF, AVIF, SVG ou PDF)";
      // Arquivo sem extensão precisa de nome que o Storage aceite — sem
      // isso a recusa vira erro interno de bucket.
      if (!/\.[a-z0-9]+$/i.test(safeName)) scanMeta.file_name = `${safeName}.${extensaoMime(declaredMime)}`;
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
    let scanDetails: Record<string, unknown> = {
      source: "conferencia-de-arquivo",
      checked_at: new Date().toISOString(),
    };
    // Conferência do conteúdo, toda local: nada do arquivo do cliente sai do
    // sistema. Extensão x conteúdo, extensão dupla, XML ativo em SVG e ação,
    // anexo ou senha em PDF.
    const conferencia = await checkContent(new Uint8Array(fileBuffer), declaredMime, file.name);
    if (!conferencia.ok) {
      log.warn("upload_blocked_content", { reason: conferencia.reason, user_id: auth.userId });
      await insertScanLog({
        ...auditData,
        status_code: 415,
        scan_result: { ...scanDetails, error: true, reason: conferencia.reason },
      });
      return log.respond(
        new Response(JSON.stringify({ error: conferencia.reason, request_id: requestId }), {
          status: 415,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }),
      );
    }

    const virustotal = await getCredential("VIRUSTOTAL_API_KEY");
    if (virustotal) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        const vtRes = await fetch(`https://www.virustotal.com/api/v3/files/${hashHex}`, {
          headers: { "x-apikey": virustotal },
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        if (vtRes.ok) {
          const vtData = await vtRes.json();
          scanDetails = { ...scanDetails, ...vtData.data.attributes.last_analysis_stats };
          const malicious = (scanDetails.malicious as number | undefined) ?? 0;
          const suspicious = (scanDetails.suspicious as number | undefined) ?? 0;
          if (malicious > 0 || suspicious > 0) {
            isSuspicious = true;
            scanDetails.reason = `Detectado: ${malicious} maliciosos, ${suspicious} suspeitos`;
          } else {
            scanDetails.reason = "Arquivo limpo (base VirusTotal)";
          }
        } else if (vtRes.status !== 404) {
          // 404 = hash novo: a conferência local já cobriu o caso.
          scanDetails.virustotal = `indisponível (${vtRes.status})`;
        }
      } catch (err) {
        // Varredura externa fora do ar não bloqueia quem já passou pela
        // conferência local; fica registrado no log de auditoria.
        scanDetails.virustotal = `indisponível (${(err as Error).name})`;
      }
    }

    let targetBucket = "personalization-images";
    let targetPrefix = "verified";
    if (isSuspicious) {
      targetBucket = "quarantine";
      targetPrefix = "suspect";
    }
    const ext = (file.name.split(".").pop() ?? "")
      .replace(/[^a-z0-9]/gi, "")
      .toLowerCase() || declaredMime.split("/")[1].replace("+xml", "") || "bin";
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
      // O Storage recusa tipo que ele mesmo nao aceita (invalid_mime_type).
      // Isso e recusa de conteudo, nao falha interna: o usuario precisa ler
      // o motivo, com 415.
      const storageErr = uploadError as { statusCode?: string | number; error?: string; message?: string };
      const recusaDeTipo =
        String(storageErr.statusCode ?? "") === "415" ||
        storageErr.error === "invalid_mime_type" ||
        /mime type .* is not supported/i.test(storageErr.message ?? "");
      if (recusaDeTipo) {
        const motivo =
          `Tipo de arquivo aceito na conferência, mas ainda não pode ser guardado (${declaredMime})`;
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
      throw uploadError;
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
        scan_result: { error: true, message: errorObj.message ?? "Erro desconhecido" },
      });
    }
    return log.respond(
      safeErrorResponse(error, { corsHeaders, publicMessage: "upload_failed", requestId, logLabel: "secure-upload error:" }),
    );
  }
});
