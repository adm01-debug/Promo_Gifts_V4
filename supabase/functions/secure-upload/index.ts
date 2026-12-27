import { authenticateRequest, authErrorResponse } from "../_shared/auth.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import { getOrCreateRequestId } from "../_shared/request-id.ts";
import { getCorsHeaders } from "../_shared/cors.ts";
import { safeErrorResponse } from "../_shared/error-response.ts";
import { getCredential } from "../_shared/credentials.ts";
import { z } from "../_shared/zod-validate.ts";
import { checkLocally } from "./local-check.ts";

interface ScanLog {
  user_id: string;
  bucket: string;
  path: string;
  hash: string;
  scan_result: Record<string, unknown>;
  status_code: number;
}

// Mesmo teto dos buckets de destino (`personalization-images` e `quarantine`).
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** Aceitos só com a conferência local (sem antivírus configurado). */
const LOCAL_ONLY_MIME = new Set(["application/pdf", "image/svg+xml"]);

/** Tipos que seguem quando o arquivo não consta na base de verificação. */
const RELEASABLE_UNKNOWN_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);

const ALLOWED_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
  // SVG propositalmente fora: XML ativo pode carregar <script>/event
  // handlers e vira stored XSS quando servido como documento.
]);

// Campos do multipart validados por zod, preservando a regra legada:
// `folder` compõe o path no Storage e é controlado pelo cliente — até 4
// segmentos slug, o que barra path traversal ("../") mantendo hierarquias
// legítimas (products/<id>, groups/<id>). Um campo `folder` não-string
// (ex.: File) falha o schema em vez de explodir num TypeError no split.
// `file` precisa ser File; ambos caem nos mesmos 400/audit de sempre.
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
  if (bytes.length >= 5 && new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-") {
    return "application/pdf";
  }
  const head = new TextDecoder().decode(bytes.slice(0, 512)).trimStart().toLowerCase();
  // Detecta SVG mesmo sem estar em ALLOWED_MIME: quem declarar outro
  // tipo com conteúdo SVG cai no mismatch e é rejeitado do mesmo jeito.
  if (head.startsWith("<svg") || head.startsWith("<?xml")) return "image/svg+xml";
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
  let scanProvider = "virustotal";
  const insertScanLog = async (entry: Partial<ScanLog>) => {
    const statusCode = entry.status_code ?? 500;
    const details = entry.scan_result ?? {};
    const verdict = statusCode === 200
      ? (details.antivirus ?? (details.not_in_database ? "not_in_database" : "clean"))
      : details.pending_review
      ? "pending_review"
      : details.error
      ? (statusCode >= 500 ? "error" : "rejected")
      : "suspicious";
    const { error } = await supabaseAdmin.from("file_scan_logs").insert({
      user_id: entry.user_id ?? auth.userId,
      file_name: scanMeta.file_name,
      file_size: scanMeta.file_size,
      file_hash: entry.hash && entry.hash !== "not_computed" ? entry.hash : null,
      mime_type: scanMeta.mime_type,
      scan_provider: scanProvider,
      scan_result: verdict,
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
        status_code: 400,
        scan_result: { error: true, reason: "Pasta de destino inválida", folder: rawFolder },
      });
      return log.respond(
        new Response(JSON.stringify({ error: "Pasta de destino inválida", request_id: requestId }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }),
      );
    }
    const folder = rawFolder;

    // Campo ausente ou string (não-File) → 400 explícito em vez de
    // TypeError em file.name/file.size caindo no catch externo como 500.
    const parsedFile = fileFieldSchema.safeParse(fileField);
    if (!parsedFile.success) {
      await insertScanLog({
        user_id: auth.userId,
        bucket: "personalization-images",
        path: `rejected/${folder}/missing_file`,
        hash: "not_computed",
        status_code: 400,
        scan_result: { error: true, reason: "Arquivo obrigatório" },
      });
      return log.respond(
        new Response(JSON.stringify({ error: "Arquivo obrigatório", request_id: requestId }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }),
      );
    }
    const file = parsedFile.data;

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    scanMeta.file_name = safeName;
    scanMeta.file_size = file.size;
    scanMeta.mime_type = file.type || null;

    // Rejeição por tamanho ANTES de materializar o buffer — file.size não
    // consome memória nem CPU de hashing do worker.
    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      const tooBig = file.size > MAX_UPLOAD_BYTES;
      const status = tooBig ? 413 : 400;
      const message = tooBig
        ? `Arquivo excede o limite de ${MAX_UPLOAD_BYTES / 1024 / 1024}MB`
        : "Arquivo vazio";
      await insertScanLog({
        user_id: auth.userId,
        bucket: "personalization-images",
        path: `rejected/${folder}/${safeName}`,
        hash: "not_computed",
        status_code: status,
        scan_result: { error: true, reason: message },
      });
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
    // fix: ssot-bypass — credential vault
    const vtApiKey = await getCredential("VIRUSTOTAL_API_KEY");
    if (!vtApiKey) {
      scanProvider = "sem antivírus";
      log.error("vt_key_missing", { user_id: auth.userId });
    }
    const allowedType = ALLOWED_MIME.has(declaredMime) || (!vtApiKey && LOCAL_ONLY_MIME.has(declaredMime));
    if (!allowedType || sniffedMime !== declaredMime) {
      log.warn("upload_blocked_bad_type", {
        declared: file.type,
        sniffed: sniffedMime,
        user_id: auth.userId,
      });
      await insertScanLog({
        ...auditData,
        status_code: 415,
        scan_result: {
          error: true,
          reason: "Tipo de arquivo não permitido ou conteúdo divergente do tipo declarado",
          declared_mime: file.type,
          sniffed_mime: sniffedMime,
        },
      });
      return log.respond(
        new Response(
          JSON.stringify({
            error: "Tipo de arquivo não permitido (apenas imagens PNG, JPEG, WebP, GIF ou AVIF)",
            request_id: requestId,
          }),
          { status: 415, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        ),
      );
    }
    auditData.path = `verified/${auth.userId}/${folder}/${safeName}`;
    auditData.status_code = 200;

    let isSuspicious = false;
    let scanDetails: Record<string, unknown> = {
      source: "VirusTotal",
      checked_at: new Date().toISOString(),
    };
    let targetBucket = "personalization-images";
    let targetPrefix = "verified";

    // Só a impressão digital (SHA-256) sai daqui: o arquivo nunca é enviado a
    // serviço externo. Sem veredito, a regra por tipo abaixo decide.
    let notInDatabase = false;

    if (!vtApiKey) {
      const local = await checkLocally(new Uint8Array(fileBuffer), declaredMime, file.name);
      scanDetails = { source: "local", checked_at: scanDetails.checked_at, antivirus: "sem antivírus" };
      if (!local.ok) {
        await insertScanLog({
          ...auditData,
          path: `rejected/${folder}/${safeName}`,
          status_code: 415,
          scan_result: { ...scanDetails, error: true, reason: local.reason },
        });
        return log.respond(
          new Response(JSON.stringify({ error: local.reason, request_id: requestId }), {
            status: 415,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }),
        );
      }
      scanDetails.reason = "Conferência local, sem antivírus";
    }
    if (vtApiKey) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        const vtRes = await fetch(
          `https://www.virustotal.com/api/v3/files/${hashHex}`,
          {
            headers: { "x-apikey": vtApiKey },
            signal: controller.signal,
          },
        );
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
        } else if (vtRes.status === 404) {
          notInDatabase = true;
        } else {
          throw new Error(`Falha na API de segurança (Status: ${vtRes.status})`);
        }
      } catch (err) {
        const errorObj = err as { name?: string; message?: string };
        const reason = errorObj.name === "AbortError"
          ? "Timeout na verificação (10s)"
          : (errorObj.message ?? "Erro desconhecido");
        log.error("security_check_failed", { err, reason, user_id: auth.userId });

        await insertScanLog({
          ...auditData,
          status_code: 403,
          scan_result: { ...scanDetails, error: true, reason: `Bloqueio preventivo: ${reason}` },
        });

        return log.respond(
          new Response(JSON.stringify({ error: `Segurança: ${reason}`, request_id: requestId }), {
            status: 403,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }),
        );
      }
    }

    const pendingReview = notInDatabase && !RELEASABLE_UNKNOWN_MIME.has(declaredMime);
    if (notInDatabase) {
      scanDetails.not_in_database = true;
      scanDetails.pending_review = pendingReview;
      scanDetails.reason = pendingReview ? "Não consta na base: aguardando verificação" : "Não consta na base";
    }
    const quarantined = isSuspicious || pendingReview;

    if (quarantined) {
      targetBucket = "quarantine";
      targetPrefix = "suspect";
    }

    const ext = (file.name.split(".").pop() ?? "")
      .replace(/[^a-z0-9]/gi, "")
      .toLowerCase() || "bin";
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

    // O bucket tem a própria lista de tipos (hoje sem PDF nem AVIF).
    if (uploadError && /mime type/i.test(uploadError.message)) {
      const reason = "Este tipo de arquivo ainda não pode ser guardado. Envie a imagem em PNG, JPG ou WebP.";
      await insertScanLog({
        ...auditData,
        path: `rejected/${folder}/${safeName}`,
        status_code: 415,
        scan_result: { ...scanDetails, error: true, reason },
      });
      return log.respond(
        new Response(JSON.stringify({ error: reason, request_id: requestId }), {
          status: 415,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }),
      );
    }
    if (uploadError) throw uploadError;

    auditData.path = uploadData.path;
    auditData.bucket = targetBucket;
    auditData.status_code = quarantined ? 403 : 200;
    auditData.scan_result = scanDetails;

    await insertScanLog(auditData);

    if (quarantined) {
      log.warn(isSuspicious ? "upload_blocked_malware" : "upload_pending_review", {
        bucket: targetBucket,
        path: uploadData.path,
        user_id: auth.userId,
      });
      const message = isSuspicious
        ? "Arquivo bloqueado: Malware detectado"
        : "Arquivo aguardando verificação: ainda não pode ser usado. Envie a imagem em PNG, JPG ou WebP.";
      return log.respond(
        new Response(
          JSON.stringify({ error: message, request_id: requestId }),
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
